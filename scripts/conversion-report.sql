-- Counts of actions, not unique people. No visitor or order joins.
SELECT CASE WHEN path LIKE '/calendar/%' THEN '/calendar' ELSE path END AS page,
       name AS event,
       CASE WHEN json_valid(props) AND json_extract(props,'$.entrance')=1 AND name='page_view' THEN 'entrance'
            WHEN json_valid(props) THEN CASE json_extract(props,'$.operation')
              WHEN 'shared_calendar' THEN 'shared calendar'
              WHEN 'calendar_note' THEN 'calendar note'
              WHEN 'direct_gift' THEN 'single gift'
              WHEN 'countdown' THEN 'private countdown'
              ELSE 'other' END END AS operation,
       CASE WHEN json_valid(props) THEN CASE coalesce(json_extract(props,'$.offer_id'),json_extract(props,'$.plan_id'),json_extract(props,'$.plan'))
         WHEN 'calendar_book' THEN 'Printable book'
         WHEN 'wrap_gold' THEN 'Gold foil'
         WHEN 'wrap_frosted' THEN 'Frosted'
         WHEN 'wrap_aurora' THEN 'Northern lights'
         WHEN 'wrap_deluxe' THEN 'Deluxe'
         WHEN 'snowflakes_20' THEN '20 snowflakes'
         WHEN 'snowflakes_45' THEN '45 snowflakes'
         WHEN 'snowflakes_100' THEN '100 snowflakes'
         WHEN 'calendar_gold' THEN 'Velvet & Gold'
         ELSE 'all / other' END END AS offer, count(*) AS events
FROM shipsite_events
WHERE occurred_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
  AND (path IN ('/','/pricing','/gift','/countdown','/calendar','/wallet') OR path LIKE '/calendar/%')
  AND name IN ('page_view','free_calendar_selected','gift_shown','gift_selected','task_start','task_complete','paywall_shown',
    'cta_click','checkout_started','checkout_completed','purchase','first_paid_use','gift_link_copied',
    'reciprocal_consent','reciprocal_click','reciprocal_sent','reciprocal_read',
    'reminder_google','reminder_ics','second_open_day','song_editor_opened','song_attached','sent_note_wrapped','booklet_preview','booklet_print_requested',
    'countdown_created','countdown_upgrade','calendar_created','note_created','link_copied','calendar_shared','gift_shared','door_opened','refund')
  AND CASE WHEN json_valid(props) THEN coalesce(json_extract(props,'$.probe'),0)=0
       AND (name NOT IN ('checkout_started','checkout_completed','purchase','refund')
            OR (substr(id,1,4)='evs_' AND json_extract(props,'$.environment')='prod')) END
GROUP BY 1,2,3,4 ORDER BY 1,2,3,4;

-- Order creation cohort. Keep unresolved orders separate from captured sales.
SELECT CASE WHEN checkout_source='gift' THEN 'Single gift'
            WHEN sku='calendar_book' THEN 'Keepsake'
            WHEN sku='calendar_gold' THEN 'Calendar including countdown'
            ELSE 'Wrap or wallet' END AS channel,
       sku, status, count(*) AS attempts,
       count(session_id) AS sessions_created,
       sum(refunded_cents)/100.0 AS refunds_usd,
       sum(CASE WHEN status='paid' THEN amount_cents-refunded_cents ELSE 0 END)/100.0 AS confirmed_usd
FROM shop_orders WHERE environment='prod'
  AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
GROUP BY 1,2,3 ORDER BY 1,2,3;

-- Only public landing paths and coarse source types. Never export raw campaign
-- parameters, referrers, recipient URLs, calendar IDs or session identifiers.
WITH entrances AS (
  SELECT rtrim(path,'/') AS landing,
         CASE WHEN json_extract(props,'$.utm_source') IS NOT NULL THEN 'tagged'
              WHEN json_extract(props,'$.referrer') IS NOT NULL THEN 'referrer'
              ELSE 'unattributed' END AS source
  FROM shipsite_events
  WHERE name='page_view' AND occurred_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
    AND CASE WHEN json_valid(props) THEN json_extract(props,'$.entrance')=1
             AND coalesce(json_extract(props,'$.probe'),0)=0 END
)
SELECT CASE WHEN landing='' THEN '/'
            WHEN landing IN ('/pricing','/gift','/countdown','/faq','/how-it-works','/why-play','/demo',
              '/advent-calendar-note-ideas','/advent-with-friends','/adventwithfriends','/12-day-advent-calendar',
              '/long-distance-advent-calendar','/family-advent-calendar','/best-friend-advent-calendar',
              '/advent-calendar-for-couples','/coworker-advent-calendar','/group-advent-calendar') THEN landing
            ELSE 'other' END AS page, source, count(*) AS entrances
FROM entrances GROUP BY 1,2 ORDER BY 3 DESC;
