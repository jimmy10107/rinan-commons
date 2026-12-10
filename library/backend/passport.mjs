const kinds = new Set(['borrow', 'return']);
const designs = new Set(['rice', 'river', 'rail']);

// A versioned, bounded recipe is sufficient to reproduce every botanical print.
// User text, arbitrary SVG, URLs and rendering instructions are never accepted.
export function parseStampRecipe(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join(',') !== 'layout,palette,pattern,plant,version' || value.version !== 1 ||
      !['plant', 'palette', 'layout', 'pattern'].every(key => Number.isInteger(value[key]) && value[key] >= 0 && value[key] < 6)) return null;
  return { version: 1, plant: value.plant, palette: value.palette, layout: value.layout, pattern: value.pattern };
}

export function parseStampInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['loanId', 'kind', 'design', 'recipe'].includes(key)) ||
      typeof body.loanId !== 'string' || !body.loanId.trim() || body.loanId.length > 128 || /[\x00-\x1f\x7f]/.test(body.loanId) ||
      !kinds.has(body.kind) || !designs.has(body.design) ||
      ('recipe' in body && (body.design !== 'rice' || !parseStampRecipe(body.recipe)))) {
    return { error: '請選擇自己的借閱紀錄、章的種類與圖案。' };
  }
  return { loanId: body.loanId, kind: body.kind, design: body.design,
    ...('recipe' in body ? { recipe: parseStampRecipe(body.recipe) } : {}) };
}

function stamp(row) {
  const recipe = row.recipe_json == null ? null : parseStampRecipe(JSON.parse(row.recipe_json));
  if (row.recipe_json != null && !recipe) throw Error('Stored stamp recipe is not supported');
  return { id: row.loan_id + ':' + row.kind, loanId: row.loan_id, kind: row.kind,
    design: row.design, eventAt: row.event_at, stampedAt: row.stamped_at, ...(recipe ? { recipe } : {}) };
}

export async function readingPassport(db, member, now = Date.now()) {
  const { results } = await db.prepare(`
    SELECT l.id,l.book_id,b.title,b.author,b.cover,
      strftime('%Y-%m-%dT%H:%M:%fZ',l.borrowed_at) AS borrowed_at,
      strftime('%Y-%m-%dT%H:%M:%fZ',l.due_at) AS due_at,
      strftime('%Y-%m-%dT%H:%M:%fZ',l.due_at,CASE WHEN f.renewed=0 THEN '+18 days' ELSE '+0 days' END) AS effective_due_at,
      strftime('%Y-%m-%dT%H:%M:%fZ',l.returned_at) AS returned_at,
      strftime('%Y-%m-%dT%H:%M:%fZ',r.received_at) AS received_at,
      CASE WHEN f.loan_id IS NULL THEN 'none' WHEN f.renewed=0 THEN 'pending' ELSE 'completed' END AS renewal,
      (l.returned_at IS NULL AND date(l.due_at,CASE WHEN f.renewed=0 THEN '+18 days' ELSE '+0 days' END,'+8 hours') < date(?,'+8 hours')) AS overdue,
      bs.design AS borrow_design,bs.event_at AS borrow_event_at,bs.stamped_at AS borrow_stamped_at,bs.recipe_json AS borrow_recipe_json,
      rs.design AS return_design,rs.event_at AS return_event_at,rs.stamped_at AS return_stamped_at,rs.recipe_json AS return_recipe_json
    FROM loans l JOIN books b ON b.id=l.book_id
      LEFT JOIN library_friend_loans f ON f.loan_id=l.id
      LEFT JOIN library_desk_receipts r ON r.loan_id=l.id
      LEFT JOIN library_passport_stamps bs ON bs.loan_id=l.id AND bs.kind='borrow'
      LEFT JOIN library_passport_stamps rs ON rs.loan_id=l.id AND rs.kind='return'
    WHERE l.member_id=? ORDER BY l.borrowed_at DESC,l.id DESC
  `).bind(new Date(now).toISOString(), member).all();
  const loans = results.map(row => {
    const stamps = { borrow: null, return: null };
    for (const kind of kinds) if (row[kind + '_stamped_at']) stamps[kind] = stamp({
      loan_id: row.id, kind, design: row[kind + '_design'],
      event_at: row[kind + '_event_at'], stamped_at: row[kind + '_stamped_at'],
      recipe_json: row[kind + '_recipe_json'],
    });
    const eligibleKinds = [];
    if (!stamps.borrow) eligibleKinds.push('borrow');
    if (row.returned_at && row.received_at && !stamps.return) eligibleKinds.push('return');
    return {
      id: row.id, bookId: row.book_id, title: row.title, author: row.author ?? '', cover: row.cover ?? '',
      contactCode: row.id.slice(0, 8).toUpperCase(), borrowedAt: row.borrowed_at, dueAt: row.due_at,
      effectiveDueAt: row.effective_due_at, returnedAt: row.returned_at, receivedAt: row.received_at,
      renewal: row.renewal, overdue: Boolean(row.overdue), eligibleKinds, stamps,
    };
  });
  const stamps = loans.flatMap(loan => Object.values(loan.stamps).filter(Boolean))
    .sort((a, b) => b.stampedAt.localeCompare(a.stampedAt) || b.id.localeCompare(a.id));
  const summary = {
    borrowedBooks: new Set(loans.map(loan => loan.bookId)).size,
    borrowCount: loans.length, openLoans: loans.filter(loan => !loan.returnedAt).length,
    returnedLoans: loans.filter(loan => loan.returnedAt).length,
    receivedReturns: loans.filter(loan => loan.returnedAt && loan.receivedAt).length,
    stampCount: stamps.length, borrowStamps: stamps.filter(item => item.kind === 'borrow').length,
    returnStamps: stamps.filter(item => item.kind === 'return').length,
    claimableStamps: loans.reduce((count, loan) => count + loan.eligibleKinds.length, 0),
  };
  return { schemaVersion: 1, generatedAt: new Date(now).toISOString(), summary, loans, stamps };
}

export async function claimPassportStamp(db, member, input, now = Date.now()) {
  const { loanId, kind, design, recipe } = input;
  // Eligibility, ownership and insertion are checked in the same D1 statement.
  // The composite primary key keeps repeated/concurrent presses idempotent.
  // Neither this statement nor the following read modifies any loan or receipt.
  const results = await db.batch([
    db.prepare(`
      INSERT INTO library_passport_stamps(loan_id,kind,design,event_at,stamped_at,recipe_json)
      SELECT l.id,?1,?2,strftime('%Y-%m-%dT%H:%M:%fZ',CASE WHEN ?1='borrow' THEN l.borrowed_at ELSE r.received_at END),?3,?6
      FROM loans l LEFT JOIN library_desk_receipts r ON r.loan_id=l.id
      WHERE l.id=?4 AND l.member_id=?5 AND (?1='borrow' OR (l.returned_at IS NOT NULL AND r.loan_id IS NOT NULL))
      ON CONFLICT(loan_id,kind) DO NOTHING RETURNING loan_id,kind,design,event_at,stamped_at,recipe_json
    `).bind(kind, design, new Date(now).toISOString(), loanId, member, recipe ? JSON.stringify(recipe) : null),
    db.prepare(`
      SELECT l.id,s.loan_id,s.kind,s.design,s.event_at,s.stamped_at,s.recipe_json
      FROM loans l LEFT JOIN library_passport_stamps s ON s.loan_id=l.id AND s.kind=?
      WHERE l.id=? AND l.member_id=?
    `).bind(kind, loanId, member),
  ]);
  const created = results[0].results[0];
  if (created) return { status: 200, body: { schemaVersion: 1, stamp: stamp(created), alreadyStamped: false } };
  const ownLoan = results[1].results[0];
  if (!ownLoan) return { status: 404, body: { error: '找不到這筆借閱紀錄。' } };
  if (ownLoan.loan_id) return { status: 200, body: { schemaVersion: 1, stamp: stamp(ownLoan), alreadyStamped: true } };
  return { status: 409, body: { error: '還書章要等工作人員收到書、完成點收後才能蓋。' } };
}
