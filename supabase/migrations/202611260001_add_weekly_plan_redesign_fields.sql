alter table public.weekly_plans
  add column if not exists trading_rules_and_setups text not null default '';

alter table public.weekly_plans
  add column if not exists market_outlook text not null default '';
