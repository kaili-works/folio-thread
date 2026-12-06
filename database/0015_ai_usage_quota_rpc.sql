-- 原子扣减每日 AI 配额：并发下不会少扣，也不会超发。
-- 旧的「select 读 count → upsert 写 count + 1」在并发时会读到同一个旧值。
create or replace function public.consume_ai_quota(
  p_user_id uuid,
  p_day date,
  p_limit int
)
returns table (allowed boolean, used int, "limit" int)
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_count int;
begin
  -- 未配置上限：直接放行，不写库（与原有行为一致）
  if p_limit is null or p_limit <= 0 then
    return query select true, 0, 0;
    return;
  end if;

  -- 插入与自增在同一条语句完成，行锁由数据库保证
  insert into public.ai_usage_daily as t (user_id, day, count)
  values (p_user_id, p_day, 1)
  on conflict (user_id, day) do update
    set count = t.count + 1
    where t.count < p_limit
  returning t.count into new_count;

  if new_count is null then
    -- WHERE 不满足说明已到上限，回读当前计数
    select t.count into new_count
    from public.ai_usage_daily t
    where t.user_id = p_user_id and t.day = p_day;
    return query select false, coalesce(new_count, p_limit), p_limit;
  end if;

  return query select true, new_count, p_limit;
end;
$$;

-- 只允许已登录用户与服务端角色调用；函数为 invoker，RLS 仍按 auth.uid() 生效。
revoke all on function public.consume_ai_quota(uuid, date, int) from public;
grant execute on function public.consume_ai_quota(uuid, date, int)
  to authenticated, service_role;

comment on function public.consume_ai_quota(uuid, date, int) is
  '原子扣减每日 AI 用量；返回 allowed / used / limit';

-- 让 PostgREST 立即感知新函数，避免重启或等待 schema cache 刷新
notify pgrst, 'reload schema';
