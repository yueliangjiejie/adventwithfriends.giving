-- Counts for the past seven days. A page view or a click is not a unique visitor.
-- Do not emit link keys, order references, calendar IDs or user-entered content.
SELECT CASE WHEN path LIKE '/calendar/%' THEN '/calendar' ELSE path END AS page,
       name AS event,
       CASE WHEN json_valid(props) THEN CASE coalesce(json_extract(props,'$.offer_id'),json_extract(props,'$.plan_id'),json_extract(props,'$.plan'))
         WHEN 'wrap_gold' THEN 'Gold foil'
         WHEN 'wrap_frosted' THEN 'Frosted'
         WHEN 'calendar_gold' THEN 'Velvet & Gold'
         ELSE 'all / other' END END AS offer, count(*) AS events
FROM shipsite_events
WHERE occurred_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
  AND (path IN ('/','/pricing','/gift','/countdown','/calendar','/wallet') OR path LIKE '/calendar/%')
  AND name IN ('page_view','gift_shown','gift_selected','task_start','task_complete','paywall_shown',
    'cta_click','checkout_started','checkout_completed','purchase','first_paid_use','gift_link_copied',
    'countdown_created','countdown_upgrade','calendar_created','note_created','link_copied','refund')
  AND (NOT json_valid(props) OR coalesce(json_extract(props,'$.probe'),0)=0)
GROUP BY 1,2,3 ORDER BY 1,2,3;

SELECT CASE WHEN checkout_source='gift' THEN 'Single gift'
            WHEN sku='calendar_gold' THEN 'Calendar including countdown'
            ELSE 'Wrap or wallet' END AS channel,
       sku, status, count(*) AS attempts,
       sum(CASE WHEN status='paid' THEN amount_cents-refunded_cents ELSE 0 END)/100.0 AS confirmed_usd
FROM shop_orders WHERE environment='prod'
  AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
GROUP BY 1,2,3 ORDER BY 1,2,3;
