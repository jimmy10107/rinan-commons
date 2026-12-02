export function parseContactPreferences(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !['lineReminder', 'phone', 'email'].includes(key)) ||
      typeof input.lineReminder !== 'boolean' || typeof input.phone !== 'string' || typeof input.email !== 'string') {
    return { error: '請確認提醒設定、手機及電子郵件欄位。' };
  }
  const phone = input.phone.trim();
  const email = input.email.trim();
  const digits = phone.replace(/[^\d]/g, '');
  if (phone && (phone.length > 32 || !/^\+?[\d ()-]+$/.test(phone) || digits.length < 7 || digits.length > 15)) {
    return { error: '請輸入有效的聯絡電話，或將手機欄位留白。' };
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\x00-\x1f\x7f]/.test(email))) {
    return { error: '請輸入有效的電子郵件，或將電子郵件欄位留白。' };
  }
  return { lineReminder: input.lineReminder, phone, email };
}

export async function readContactPreferences(db, memberId) {
  const row = await db.prepare(
    'SELECT line_reminder, phone, email FROM member_contacts WHERE member_id = ?'
  ).bind(memberId).first();
  return { lineReminder: row?.line_reminder === 1, phone: row?.phone ?? '', email: row?.email ?? '' };
}

export async function saveContactPreferences(db, memberId, { lineReminder, phone, email }) {
  if (!lineReminder && !phone && !email) {
    await db.prepare('DELETE FROM member_contacts WHERE member_id = ?').bind(memberId).run();
    return;
  }
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO members(id) VALUES (?)').bind(memberId),
    db.prepare(`
      INSERT INTO member_contacts(member_id, line_reminder, phone, email) VALUES (?, ?, ?, ?)
      ON CONFLICT(member_id) DO UPDATE SET line_reminder=excluded.line_reminder,
        phone=excluded.phone, email=excluded.email
    `).bind(memberId, Number(lineReminder), phone || null, email || null),
  ]);
}
