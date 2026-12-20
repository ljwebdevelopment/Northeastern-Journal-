-- =============================================================================
-- 0029: Newsletter issue numbers are given out when an issue is sent
-- -----------------------------------------------------------------------------
-- Until now a number was taken the moment a draft was created (0010), so a
-- draft that was later deleted left a visible gap in the public archive
-- (Nos. 1, 2, 4, 6, 9, 10). From here on:
--
--   * A draft has no number (issue_number is null).
--   * The number is taken inside the transaction that flips the issue from
--     'draft' to 'sent', so two sends can still never collide.
--   * If a send is rolled back to 'draft' (nothing went out), the number is
--     released again, so the next issue reuses it.
--
-- Issues already sent keep the numbers readers received them with. The next
-- issue sent will be No. 11 and numbering is gapless from then on.
-- =============================================================================

alter table public.newsletter_issues
  alter column issue_number drop not null;

comment on column public.newsletter_issues.issue_number is
  'Shown to readers as "Issue No. N". Null while a draft; assigned when the issue is sent.';

-- Drafts give their number back. (None existed when this was written.)
update public.newsletter_issues
   set issue_number = null
 where status = 'draft';

create or replace function public.assign_issue_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'sent'
     and (tg_op = 'INSERT' or old.status is distinct from 'sent')
     and (new.issue_number is null or new.issue_number = 0) then
    -- Serialises concurrent sends; issues go out a few times a month.
    lock table public.newsletter_issues in share row exclusive mode;
    select coalesce(max(issue_number), 0) + 1
      into new.issue_number
      from public.newsletter_issues
     where status = 'sent';
  elsif new.status = 'draft' then
    -- A draft (new, or a send rolled back because nothing went out) holds
    -- no number.
    new.issue_number := null;
  end if;
  return new;
end;
$$;

-- Trigger helper only: nobody needs to call it directly.
revoke execute on function public.assign_issue_number() from public, anon, authenticated;

drop trigger if exists newsletter_issues_number on public.newsletter_issues;
create trigger newsletter_issues_number
  before insert or update of status, issue_number on public.newsletter_issues
  for each row execute function public.assign_issue_number();

-- ---------------------------------------------------------------------------
-- Verify
-- ---------------------------------------------------------------------------
--   select issue_number, status from public.newsletter_issues order by sent_at;
