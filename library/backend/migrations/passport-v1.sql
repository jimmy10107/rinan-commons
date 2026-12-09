CREATE TABLE IF NOT EXISTS library_passport_stamps (
  loan_id TEXT NOT NULL REFERENCES loans(id),
  kind TEXT NOT NULL CHECK(kind IN ('borrow','return')),
  design TEXT NOT NULL CHECK(design IN ('rice','river','rail')),
  event_at TEXT NOT NULL,
  stamped_at TEXT NOT NULL,
  PRIMARY KEY(loan_id,kind)
);
