-- AI 每日用量：按用户 + 日期计数，配合 AI_DAILY_LIMIT_PER_USER 保护实例 key
create table if not exists public.ai_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.ai_usage_daily enable row level security;

drop policy if exists "ai_usage_daily own" on public.ai_usage_daily;
create policy "ai_usage_daily own" on public.ai_usage_daily
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

comment on table public.ai_usage_daily is
  '每日 AI 调用次数：user_id + day 一条，用于实例级上限保护';
