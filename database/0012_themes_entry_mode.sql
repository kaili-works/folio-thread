-- ================================================================
-- 每日研读 · 数据库迁移 0012
-- themes.entry_mode：主题的生成方式
--   map     = 阅读地图模式：先生成路线与书目，再挑书落清单
--   minimal = 极简模式：跳过地图，直接推荐一份书单
-- 存量主题默认 minimal，保持原有界面；新建主题由前端显式传入。
-- 执行顺序：0001 → … → 0011 → 0012
-- ================================================================

alter table public.themes
  add column if not exists entry_mode text not null default 'minimal';

alter table public.themes
  drop constraint if exists themes_entry_mode_check;

alter table public.themes
  add constraint themes_entry_mode_check
  check (entry_mode in ('map', 'minimal'));

comment on column public.themes.entry_mode is
  '生成方式：map=阅读地图，minimal=极简书单';
