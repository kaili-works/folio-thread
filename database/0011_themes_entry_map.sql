-- ================================================================
-- 每日研读 · 数据库迁移 0011
-- themes.entry_map：阅读地图快照（先出路线骨架，再按路线补书）
--   1. entry_map 存单语言 JSON，结构见 src/lib/reading-map/map.ts 的 GeneratedEntryMap
--   2. map_lang 记录快照的生成语言；界面切语言后需要重新生成地图
--   3. entry_route_ids 记录已经选完书的路线 key，便于页面恢复进度
-- 目标环境：Supabase（PostgreSQL 15+）
-- 执行顺序：0001 → … → 0010 → 0011
-- ================================================================

alter table public.themes
  add column if not exists entry_map jsonb,
  add column if not exists entry_route_ids text[],
  add column if not exists map_lang text;

alter table public.themes
  drop constraint if exists themes_map_lang_check;

alter table public.themes
  add constraint themes_map_lang_check
  check (map_lang is null or map_lang in ('zh', 'en'));

comment on column public.themes.entry_map is
  '阅读地图快照（单语言）：kind / kicker / overview / hotQuestions / routes[].books';
comment on column public.themes.entry_route_ids is
  '已选完书的路线 key，用于页面恢复进度';
comment on column public.themes.map_lang is
  '阅读地图的生成语言：zh / en';
