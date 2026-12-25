CREATE TABLE IF NOT EXISTS career_achievements (
 discord_id TEXT NOT NULL REFERENCES career_profiles(discord_id) ON DELETE CASCADE,
 achievement TEXT NOT NULL CHECK(achievement IN ('first-ride','100-km','1000-km','first-duty','signal-master','guardian','universal','master','legend')),
 unlocked INTEGER NOT NULL,
 run_id TEXT NOT NULL,
 PRIMARY KEY(discord_id,achievement)
);
WITH cumulative AS (
 SELECT discord_id,id,ended,
 SUM(xp) OVER w AS xp,
 SUM(CASE WHEN kind='ride' THEN 1 ELSE 0 END) OVER w AS rides,
 SUM(CASE WHEN kind='duty' THEN 1 ELSE 0 END) OVER w AS duties,
 SUM(CASE WHEN kind='ride' THEN metres ELSE 0 END) OVER w AS metres,
 SUM(CASE WHEN kind='duty' THEN seconds ELSE 0 END) OVER w AS duty_seconds
 FROM career_runs WHERE state='ended' AND xp>0 AND ended IS NOT NULL
 WINDOW w AS (PARTITION BY discord_id ORDER BY ended,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
), goals(achievement) AS (VALUES ('first-ride'),('100-km'),('1000-km'),('first-duty'),('signal-master'),('guardian'),('universal'),('master'),('legend')), eligible AS (
 SELECT cumulative.discord_id,cumulative.id AS run_id,cumulative.ended,goals.achievement
 FROM cumulative CROSS JOIN goals WHERE CASE goals.achievement
 WHEN 'first-ride' THEN rides>=1
 WHEN '100-km' THEN metres>=100000
 WHEN '1000-km' THEN metres>=1000000
 WHEN 'first-duty' THEN duties>=1
 WHEN 'signal-master' THEN duty_seconds>=36000
 WHEN 'guardian' THEN duty_seconds>=360000
 WHEN 'universal' THEN rides>=1 AND duties>=1
 WHEN 'master' THEN xp>=4500
 WHEN 'legend' THEN xp>=24500
 ELSE 0 END
), ranked AS (
 SELECT *,ROW_NUMBER() OVER (PARTITION BY discord_id,achievement ORDER BY ended,run_id) AS n FROM eligible
)
INSERT OR IGNORE INTO career_achievements(discord_id,achievement,unlocked,run_id)
SELECT discord_id,achievement,ended,run_id FROM ranked WHERE n=1;
