alter table public.weekly_plans add column if not exists high_impact_events text not null default '';
alter table public.weekly_plans add column if not exists earnings_to_watch text not null default '';
alter table public.weekly_plans add column if not exists market_themes text not null default '';
alter table public.weekly_plans add column if not exists bullish_catalysts text not null default '';
alter table public.weekly_plans add column if not exists bearish_catalysts text not null default '';
alter table public.weekly_plans add column if not exists weekly_bias text not null default 'Neutral';
alter table public.weekly_plans add column if not exists weekly_notes text not null default '';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'weekly_plans_weekly_bias_check'
  ) then
    alter table public.weekly_plans
      add constraint weekly_plans_weekly_bias_check
      check (weekly_bias in ('Bullish', 'Bearish', 'Neutral', 'Range'));
  end if;
end $$;
