-- Read-only analysis views. Apply after schema.sql.
-- Counts reflect received events, not verified humans. Taiwan calendar days.
CREATE VIEW IF NOT EXISTS analytics_page_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
sum(event='page_view') AS page_views,
sum(event='button_click') AS clicks,
sum(CASE WHEN event='engagement' THEN coalesce(json_extract(properties,'$.duration_ms'),0) ELSE 0 END) AS visible_ms
FROM events GROUP BY 1,2,3;

CREATE VIEW IF NOT EXISTS analytics_heat_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
json_extract(properties,'$.viewport') AS viewport,
json_extract(properties,'$.grid_x') AS grid_x,
json_extract(properties,'$.grid_y') AS grid_y,count(*) AS clicks
FROM events WHERE event='click_heat'
AND json_extract(properties,'$.grid_x') BETWEEN 0 AND 9
AND json_extract(properties,'$.grid_y') BETWEEN 0 AND 9
GROUP BY 1,2,3,4,5,6;

CREATE VIEW IF NOT EXISTS analytics_feature_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
json_extract(properties,'$.action') AS action,
json_extract(properties,'$.target') AS target,count(*) AS interactions
FROM events WHERE event='feature_interaction' GROUP BY 1,2,3,4,5;

CREATE VIEW IF NOT EXISTS analytics_performance_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
json_extract(properties,'$.load_band') AS load_band,count(*) AS observations
FROM events WHERE event='performance' GROUP BY 1,2,3,4;

CREATE VIEW IF NOT EXISTS analytics_viewport_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
json_extract(properties,'$.viewport') AS viewport,count(*) AS observations
FROM events WHERE event='device_class' GROUP BY 1,2,3,4;

CREATE VIEW IF NOT EXISTS analytics_scroll_daily AS
SELECT date(received_at,'+8 hours') AS day,site,page,
json_extract(properties,'$.depth') AS depth,count(*) AS observations
FROM events WHERE event='scroll_depth' GROUP BY 1,2,3,4;

-- Pseudonymous, document-local sessions; expose aggregate transitions only.
CREATE VIEW IF NOT EXISTS analytics_transition_daily AS
WITH ordered AS (
 SELECT site,session,page,received_at,
 lag(page) OVER (PARTITION BY site,session ORDER BY cast(json_extract(properties,'$.sequence') AS INTEGER),received_at,id) AS previous_page
 FROM events WHERE event='page_view' AND json_extract(properties,'$.sequence') IS NOT NULL
)
SELECT date(received_at,'+8 hours') AS day,site,previous_page,page,count(*) AS transitions
FROM ordered WHERE previous_page IS NOT NULL AND previous_page<>page GROUP BY 1,2,3,4;
