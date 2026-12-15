-- Weekly signup cohorts (UTC). No note contents or account identifiers in output.
-- Use a read-only connection. A NULL week-two count means the cohort is still young.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';
WITH signups AS (
  SELECT id, "createdAt" AS joined, date_trunc('week', "createdAt") AS week
  FROM "User"
  WHERE "createdAt" >= date_trunc('week', now() AT TIME ZONE 'UTC') - interval '12 weeks'
), activity AS (
  SELECT s.id, s.week,
    bool_or(e."createdAt" < s.joined + interval '24 hours') AS saved_day_one,
    bool_or(e.source = 'mcp' AND e."createdAt" < s.joined + interval '24 hours') AS saved_mcp_day_one,
    bool_or(e.source = 'app' AND e."createdAt" < s.joined + interval '24 hours') AS saved_app_day_one,
    bool_or(e."createdAt" >= s.joined + interval '7 days') AS returned_week_two
  FROM signups s
  LEFT JOIN "Event" e ON e."userId" = s.id AND e.kind = 'NOTE' AND e.source IN ('app', 'mcp')
    AND e."createdAt" >= s.joined AND e."createdAt" < s.joined + interval '14 days'
  GROUP BY s.id, s.week, s.joined
), connections AS (
  SELECT DISTINCT k."userId" FROM "ApiKey" k JOIN signups s ON s.id = k."userId"
  WHERE k."mcpClientId" IS NOT NULL AND k."createdAt" < s.joined + interval '24 hours'
)
SELECT a.week::date AS signup_week, count(*) AS accounts,
  count(c."userId") AS connected_day_one,
  count(*) FILTER (WHERE saved_day_one) AS saved_day_one,
  count(*) FILTER (WHERE saved_mcp_day_one) AS saved_mcp_day_one,
  count(*) FILTER (WHERE saved_app_day_one) AS saved_app_day_one,
  CASE WHEN a.week + interval '21 days' <= now() AT TIME ZONE 'UTC' THEN
    count(*) FILTER (WHERE saved_day_one AND returned_week_two)
  END AS activated_and_returned_week_two
FROM activity a LEFT JOIN connections c ON a.id = c."userId"
GROUP BY a.week ORDER BY a.week DESC;
COMMIT;
