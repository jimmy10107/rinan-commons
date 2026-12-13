CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, session TEXT NOT NULL,event TEXT NOT NULL,site TEXT NOT NULL,page TEXT NOT NULL,properties TEXT NOT NULL,received_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_events_time ON events(received_at);
CREATE INDEX IF NOT EXISTS idx_events_site_event_time ON events(site,event,received_at);
CREATE VIEW IF NOT EXISTS daily_events AS SELECT date(received_at,'+8 hours') AS taipei_date,site,event,count(*) AS event_count,count(DISTINCT session) AS page_scoped_sessions FROM events GROUP BY 1,2,3;