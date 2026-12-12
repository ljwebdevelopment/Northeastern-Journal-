-- =============================================================================
-- 0028 — Scheduled publishing runs every minute, inside the database
-- -----------------------------------------------------------------------------
-- Until now the only thing that published scheduled articles was the Vercel
-- cron in vercel.json. The Hobby plan allows that cron to run once a day
-- (11:00 UTC), so an article scheduled for 2pm sat unpublished until the next
-- morning, which looked like scheduling didn't work at all.
--
-- pg_cron is included with every Supabase project, free, and can run every
-- minute. It calls the same publish_due_articles() function the Vercel route
-- uses, so a scheduled article goes live in the database within a minute of
-- its time. Public pages refresh their cache every five minutes at most, so
-- readers see it within about five minutes.
--
-- Subscriber emails for those articles are still sent by
-- /api/cron/publish-scheduled, which now also picks up articles this job
-- published but hasn't announced yet.
--
-- Safe to run more than once.
-- =============================================================================

create extension if not exists pg_cron;

-- Replace any earlier copy of the job rather than adding a second one.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'publish-due-articles') then
    perform cron.unschedule('publish-due-articles');
  end if;
end;
$$;

select cron.schedule(
  'publish-due-articles',
  '* * * * *',
  $$select count(*) from public.publish_due_articles()$$
);

-- Verify
--   select jobname, schedule, active from cron.job;
--   select status, return_message, start_time
--     from cron.job_run_details order by start_time desc limit 5;
