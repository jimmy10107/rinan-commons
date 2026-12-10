-- D1 enables foreign key enforcement for every statement.
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT DEFAULT '',isbn TEXT DEFAULT '',cover TEXT DEFAULT '',copies INTEGER NOT NULL CHECK(copies>=0),active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS loans(id TEXT PRIMARY KEY,member_id TEXT NOT NULL REFERENCES members(id),book_id TEXT NOT NULL REFERENCES books(id),borrowed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,due_at TEXT NOT NULL,returned_at TEXT);
CREATE INDEX IF NOT EXISTS loans_book ON loans(book_id,returned_at);
CREATE INDEX IF NOT EXISTS loans_member ON loans(member_id,returned_at);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_loan_per_book ON loans(member_id,book_id) WHERE returned_at IS NULL;
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,loan_id TEXT NOT NULL REFERENCES loans(id),actor TEXT NOT NULL,action TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER IF NOT EXISTS stock_guard BEFORE INSERT ON loans BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM books WHERE id=NEW.book_id AND active=1 AND copies>(SELECT count(*) FROM loans WHERE book_id=NEW.book_id AND returned_at IS NULL)) THEN RAISE(ABORT,'unavailable') END;
END;
CREATE TRIGGER IF NOT EXISTS borrow_event AFTER INSERT ON loans BEGIN INSERT INTO events(loan_id,actor,action) VALUES(NEW.id,NEW.member_id,'borrow'); END;
CREATE TRIGGER IF NOT EXISTS return_event AFTER UPDATE OF returned_at ON loans WHEN OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL BEGIN INSERT INTO events(loan_id,actor,action) VALUES(NEW.id,NEW.member_id,'return'); END;
CREATE TABLE IF NOT EXISTS member_contacts (
  member_id TEXT PRIMARY KEY REFERENCES members(id),
  line_reminder INTEGER NOT NULL DEFAULT 0 CHECK(line_reminder IN (0,1)),
  phone TEXT,
  email TEXT
);
CREATE TABLE IF NOT EXISTS loan_reminders (
  loan_id TEXT PRIMARY KEY REFERENCES loans(id),
  retry_key TEXT NOT NULL UNIQUE,
  first_attempt_at INTEGER NOT NULL,
  next_attempt_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','accepted','failed'))
);
CREATE INDEX IF NOT EXISTS loans_open_due ON loans(due_at) WHERE returned_at IS NULL;
CREATE TABLE IF NOT EXISTS library_profiles (
 member_id TEXT PRIMARY KEY REFERENCES members(id),
 phone TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS library_line_links (
 line_id TEXT PRIMARY KEY, member_id TEXT NOT NULL UNIQUE REFERENCES library_profiles(member_id)
);
CREATE TABLE IF NOT EXISTS library_email_codes (
 id TEXT PRIMARY KEY, phone TEXT NOT NULL, name TEXT, email TEXT NOT NULL,
 digest TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS library_rate_limits (
 bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS library_sessions (
 digest TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES library_profiles(member_id), expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS library_friend_loans (
 loan_id TEXT PRIMARY KEY REFERENCES loans(id), original_due TEXT NOT NULL, renewed INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS library_renew_friend AFTER UPDATE OF renewed ON library_friend_loans
WHEN OLD.renewed=0 AND NEW.renewed=1 BEGIN
 UPDATE loans SET due_at=strftime('%Y-%m-%dT%H:%M:%fZ',NEW.original_due,'+18 days') WHERE id=NEW.loan_id AND returned_at IS NULL;
 INSERT INTO events(loan_id,actor,action) SELECT id,member_id,'renew' FROM loans WHERE id=NEW.loan_id AND returned_at IS NULL;
END;

CREATE TABLE IF NOT EXISTS library_chat_links (
  member_id TEXT PRIMARY KEY REFERENCES library_profiles(member_id),
  recipient TEXT NOT NULL UNIQUE,
  linked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS library_chat_requests (
  ticket TEXT PRIMARY KEY,
  recipient TEXT NOT NULL,
  nonce TEXT UNIQUE,
  member_id TEXT REFERENCES library_profiles(member_id),
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS library_desk_receipts (
 loan_id TEXT PRIMARY KEY REFERENCES loans(id), staff_id TEXT NOT NULL, received_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS library_desk_checkin AFTER INSERT ON library_desk_receipts BEGIN
 UPDATE library_friend_loans SET renewed=1 WHERE loan_id=NEW.loan_id AND renewed=0 AND original_due<NEW.received_at;
 UPDATE loans SET returned_at=NEW.received_at WHERE id=NEW.loan_id AND returned_at IS NULL;
 UPDATE events SET actor=NEW.staff_id WHERE loan_id=NEW.loan_id AND action='return';
END;
CREATE TRIGGER IF NOT EXISTS library_overdue_guard BEFORE INSERT ON loans BEGIN
 SELECT CASE WHEN EXISTS (
   SELECT 1 FROM loans l LEFT JOIN library_friend_loans f ON f.loan_id=l.id
   WHERE l.member_id=NEW.member_id AND l.returned_at IS NULL
   AND date(l.due_at,CASE WHEN f.renewed=0 THEN '+18 days' ELSE '+0 days' END,'+8 hours') < date(NEW.borrowed_at,'+8 hours')
 ) THEN RAISE(ABORT,'overdue_member') END;
END;
CREATE TABLE IF NOT EXISTS library_policy_log (
 id INTEGER PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id), room_only INTEGER NOT NULL CHECK(room_only IN(0,1)), staff TEXT NOT NULL, changed TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS policy_latest ON library_policy_log(book_id,id DESC);
CREATE TRIGGER IF NOT EXISTS library_policy_guard BEFORE INSERT ON loans BEGIN
 SELECT CASE WHEN COALESCE((SELECT room_only FROM library_policy_log WHERE book_id=NEW.book_id ORDER BY id DESC LIMIT 1),
 NEW.book_id IN ('book-117','book-118','book-119','book-120','book-121','book-122','book-123','book-124','book-125','book-132')) THEN RAISE(ABORT,'room_only') END;
END;
CREATE TABLE IF NOT EXISTS library_followups (
 id INTEGER PRIMARY KEY, loan_id TEXT NOT NULL REFERENCES loans(id), staff TEXT NOT NULL, note TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS followup_by_loan ON library_followups(loan_id,id DESC);
CREATE TABLE IF NOT EXISTS library_late_notices (
 loan_id TEXT PRIMARY KEY REFERENCES loans(id), retry_key TEXT NOT NULL UNIQUE, first_attempt_at INTEGER NOT NULL, next_attempt_at INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS library_passport_stamps (
  loan_id TEXT NOT NULL REFERENCES loans(id),
  kind TEXT NOT NULL CHECK(kind IN ('borrow','return')),
  design TEXT NOT NULL CHECK(design IN ('rice','river','rail')),
  event_at TEXT NOT NULL,
  stamped_at TEXT NOT NULL,
  recipe_json TEXT CHECK(recipe_json IS NULL OR (length(recipe_json)<=128 AND json_valid(recipe_json))),
  PRIMARY KEY(loan_id,kind)
);
