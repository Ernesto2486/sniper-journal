alter table public.daily_journal
  add column if not exists preparation_checklist jsonb not null default '{"directionalBias": false, "keyLevelsIdentified": false, "setupKnown": false, "riskAndLimitsDefined": false, "emotionallyReady": false}'::jsonb,
  add column if not exists end_of_day_reflection jsonb not null default '{"whatWentWell": "", "whatCouldImprove": "", "lessonForTomorrow": ""}'::jsonb,
  add column if not exists daily_discipline_score integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'daily_journal_daily_discipline_score_check'
      and conrelid = 'public.daily_journal'::regclass
  ) then
    alter table public.daily_journal
      add constraint daily_journal_daily_discipline_score_check
      check (daily_discipline_score between 1 and 10);
  end if;
end $$;
