-- Dedicated analytics database only. Never run against the library or stamp database.
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, session TEXT NOT NULL, event TEXT NOT NULL,
  site TEXT NOT NULL, page TEXT NOT NULL, properties TEXT NOT NULL,
  received_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_time ON events(received_at);
CREATE INDEX IF NOT EXISTS idx_events_site_event_time ON events(site,event,received_at);
CREATE INDEX IF NOT EXISTS idx_events_site_time ON events(site,received_at);
CREATE TABLE IF NOT EXISTS daily_rollups (
  day TEXT NOT NULL, site TEXT NOT NULL, section TEXT NOT NULL,
  dimensions TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (site,section,day,dimensions)
);
CREATE TABLE IF NOT EXISTS rollup_days (
  day TEXT NOT NULL, site TEXT NOT NULL, first_at TEXT NOT NULL,
  last_at TEXT NOT NULL, event_count INTEGER NOT NULL, rolled_at TEXT NOT NULL,
  PRIMARY KEY(site,day)
);
CREATE TABLE IF NOT EXISTS analytics_state (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE VIEW IF NOT EXISTS daily_events AS
  SELECT date(received_at,'+8 hours') AS taipei_date,site,event,
  count(*) AS event_count,count(DISTINCT session) AS same_day_sessions
  FROM events GROUP BY 1,2,3;
