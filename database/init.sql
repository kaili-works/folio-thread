-- 由 scripts/build-init-sql.mjs 自动生成，请勿手动编辑。
-- 用法：在 Supabase Dashboard -> SQL Editor 中整段执行。
-- 源文件：0001_schema.sql, 0002_images.sql, 0003_semantic.sql, 0004_toc_depth.sql, 0005_reading_speed.sql, 0006_private_library.sql, 0007_theme_status.sql, 0008_theme_domain.sql, 0009_list_item_lang.sql, 0010_reading_daily.sql, 0011_themes_entry_map.sql, 0012_themes_entry_mode.sql, 0013_theme_domain_keys.sql, 0014_ai_usage_daily.sql, 0015_ai_usage_quota_rpc.sql
-- 重新生成：npm run db:init

-- ============================================================
-- 0001_schema.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0001
-- 建表 + RLS 策略 + 单活跃会话支持
-- 目标环境：Supabase（PostgreSQL 15+）
-- 权限规则依据《项目需求说明》第 5 节
-- ================================================================

create extension if not exists "pgcrypto";

-- ================================================================
-- 通用辅助函数
-- ================================================================

-- 自动更新时间戳
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ================================================================
-- profiles：用户资料 + 单活跃会话
-- ================================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'member' check (role in ('admin', 'member')),
  active_session_token text,
  created_at timestamptz not null default now()
);

-- 判断当前登录用户是否为管理员（security definer，避免 RLS 递归查询 profiles 自身）
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- 新用户注册后自动创建 profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "profiles_read_self" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_read_admin" on public.profiles
  for select using (public.is_admin());
create policy "profiles_update_self" on public.profiles
  for update using (auth.uid() = id);
create policy "profiles_update_admin" on public.profiles
  for update using (public.is_admin());
create policy "profiles_insert_admin" on public.profiles
  for insert with check (public.is_admin() or auth.uid() = id);

-- ================================================================
-- documents：书籍（共享书库，仅管理员可写）
-- ================================================================
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  description text,
  cover_url text,
  category text,
  language text,
  file_path text,
  file_hash text,
  parse_version int,
  total_words_original bigint,
  total_words_translated_estimate bigint,
  created_at timestamptz not null default now()
);

alter table public.documents enable row level security;

create policy "documents_read_all" on public.documents
  for select using (true);
create policy "documents_insert_admin" on public.documents
  for insert with check (public.is_admin());
create policy "documents_update_admin" on public.documents
  for update using (public.is_admin());
create policy "documents_delete_admin" on public.documents
  for delete using (public.is_admin());

-- ================================================================
-- chapters：章节
-- ================================================================
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  order_index int not null,
  title text,
  word_count_original bigint,
  word_count_translated_estimate bigint,
  unique (document_id, order_index)
);

alter table public.chapters enable row level security;

create policy "chapters_read_all" on public.chapters
  for select using (true);
create policy "chapters_insert_admin" on public.chapters
  for insert with check (public.is_admin());
create policy "chapters_update_admin" on public.chapters
  for update using (public.is_admin());
create policy "chapters_delete_admin" on public.chapters
  for delete using (public.is_admin());

-- ================================================================
-- paragraphs：段落
-- ================================================================
create table public.paragraphs (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  order_index int not null,
  text_original text,
  word_count_original bigint,
  cfi text,
  unique (chapter_id, order_index)
);

alter table public.paragraphs enable row level security;

create policy "paragraphs_read_all" on public.paragraphs
  for select using (true);
create policy "paragraphs_insert_admin" on public.paragraphs
  for insert with check (public.is_admin());
create policy "paragraphs_update_admin" on public.paragraphs
  for update using (public.is_admin());
create policy "paragraphs_delete_admin" on public.paragraphs
  for delete using (public.is_admin());

-- ================================================================
-- translations：段落翻译缓存（全局共享，仅管理员/服务端可写）
-- ================================================================
create table public.translations (
  id uuid primary key default gen_random_uuid(),
  paragraph_id uuid not null references public.paragraphs(id) on delete cascade,
  content_hash text not null,
  model_version text not null,
  text_translated text,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  created_at timestamptz not null default now(),
  unique (paragraph_id, content_hash, model_version)
);

alter table public.translations enable row level security;

create policy "translations_read_all" on public.translations
  for select using (true);
create policy "translations_insert_admin" on public.translations
  for insert with check (public.is_admin());
create policy "translations_update_admin" on public.translations
  for update using (public.is_admin());
create policy "translations_delete_admin" on public.translations
  for delete using (public.is_admin());

-- ================================================================
-- themes：研究主题
-- ================================================================
create table public.themes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  daily_budget_minutes int not null default 30,
  daily_budget_weight numeric not null default 1.0,
  created_at timestamptz not null default now()
);

alter table public.themes enable row level security;

create policy "themes_select_own" on public.themes
  for select using (auth.uid() = user_id);
create policy "themes_insert_own" on public.themes
  for insert with check (auth.uid() = user_id);
create policy "themes_update_own" on public.themes
  for update using (auth.uid() = user_id);
create policy "themes_delete_own" on public.themes
  for delete using (auth.uid() = user_id);

-- ================================================================
-- reading_lists：阅读清单
-- ================================================================
create table public.reading_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  theme_id uuid not null references public.themes(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now()
);

alter table public.reading_lists enable row level security;

create policy "reading_lists_select_own" on public.reading_lists
  for select using (auth.uid() = user_id);
create policy "reading_lists_insert_own" on public.reading_lists
  for insert with check (auth.uid() = user_id);
create policy "reading_lists_update_own" on public.reading_lists
  for update using (auth.uid() = user_id);
create policy "reading_lists_delete_own" on public.reading_lists
  for delete using (auth.uid() = user_id);

-- ================================================================
-- list_items：清单项（= 一整本书）
-- ================================================================
create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  reading_list_id uuid not null references public.reading_lists(id) on delete cascade,
  order_index int not null,
  document_id uuid references public.documents(id) on delete set null,
  reason text,
  estimated_minutes int,
  availability text not null default 'readable' check (availability in ('readable', 'pending_supplement', 'stale')),
  source text not null default 'library' check (source in ('library', 'ai_web', 'manual')),
  candidate_metadata jsonb not null default '{}'::jsonb,
  matched_document_id uuid references public.documents(id) on delete set null,
  supplement_requested boolean not null default false,
  last_checked_at timestamptz,
  status text not null default 'unread' check (status in ('unread', 'in_progress', 'completed', 'skipped', 'shelved')),
  locked boolean not null default false,
  deleted_at timestamptz
);

alter table public.list_items enable row level security;

create policy "list_items_select_own" on public.list_items
  for select using (
    auth.uid() = (select user_id from public.reading_lists rl where rl.id = reading_list_id)
  );
create policy "list_items_insert_own" on public.list_items
  for insert with check (
    auth.uid() = (select user_id from public.reading_lists rl where rl.id = reading_list_id)
  );
create policy "list_items_update_own" on public.list_items
  for update using (
    auth.uid() = (select user_id from public.reading_lists rl where rl.id = reading_list_id)
  );
create policy "list_items_delete_own" on public.list_items
  for delete using (
    auth.uid() = (select user_id from public.reading_lists rl where rl.id = reading_list_id)
  );

-- ================================================================
-- reading_progress：阅读进度（书内进度，chapter 级 + paragraph 级）
-- ================================================================
create table public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  paragraph_id uuid references public.paragraphs(id) on delete set null,
  status text not null default 'unread' check (status in ('unread', 'in_progress', 'completed')),
  completed_at timestamptz,
  unique (user_id, chapter_id)
);

alter table public.reading_progress enable row level security;

create policy "reading_progress_select_own" on public.reading_progress
  for select using (auth.uid() = user_id);
create policy "reading_progress_insert_own" on public.reading_progress
  for insert with check (auth.uid() = user_id);
create policy "reading_progress_update_own" on public.reading_progress
  for update using (auth.uid() = user_id);
create policy "reading_progress_delete_own" on public.reading_progress
  for delete using (auth.uid() = user_id);

-- ================================================================
-- annotations：私有笔记（整段标记 + 评论）
-- ================================================================
create table public.annotations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  paragraph_id uuid not null references public.paragraphs(id) on delete cascade,
  comment text,
  color text check (color is null or color in ('yellow', 'blue', 'green')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.annotations enable row level security;

create policy "annotations_select_own" on public.annotations
  for select using (auth.uid() = user_id);
create policy "annotations_insert_own" on public.annotations
  for insert with check (auth.uid() = user_id);
create policy "annotations_update_own" on public.annotations
  for update using (auth.uid() = user_id);
create policy "annotations_delete_own" on public.annotations
  for delete using (auth.uid() = user_id);

create trigger annotations_set_updated_at
  before update on public.annotations
  for each row execute function public.set_updated_at();

-- ================================================================
-- book_note_status：全书笔记状态（可选）
-- ================================================================
create table public.book_note_status (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  notes_completed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, document_id)
);

alter table public.book_note_status enable row level security;

create policy "book_note_status_select_own" on public.book_note_status
  for select using (auth.uid() = user_id);
create policy "book_note_status_insert_own" on public.book_note_status
  for insert with check (auth.uid() = user_id);
create policy "book_note_status_update_own" on public.book_note_status
  for update using (auth.uid() = user_id);
create policy "book_note_status_delete_own" on public.book_note_status
  for delete using (auth.uid() = user_id);

create trigger book_note_status_set_updated_at
  before update on public.book_note_status
  for each row execute function public.set_updated_at();

-- ================================================================
-- daily_packs：每日包
-- ================================================================
create table public.daily_packs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  status text not null default 'draft' check (status in ('draft', 'confirmed')),
  items jsonb not null default '[]'::jsonb,
  generated_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.daily_packs enable row level security;

create policy "daily_packs_select_own" on public.daily_packs
  for select using (auth.uid() = user_id);
create policy "daily_packs_insert_own" on public.daily_packs
  for insert with check (auth.uid() = user_id);
create policy "daily_packs_update_own" on public.daily_packs
  for update using (auth.uid() = user_id);
create policy "daily_packs_delete_own" on public.daily_packs
  for delete using (auth.uid() = user_id);

-- ================================================================
-- reading_stats：统计
-- ================================================================
create table public.reading_stats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  completed_chapters int not null default 0,
  completed_units int not null default 0,
  completed_books int not null default 0,
  words_original bigint not null default 0,
  words_translated_estimate bigint not null default 0,
  unique (user_id, date)
);

alter table public.reading_stats enable row level security;

create policy "reading_stats_select_own" on public.reading_stats
  for select using (auth.uid() = user_id);
create policy "reading_stats_insert_own" on public.reading_stats
  for insert with check (auth.uid() = user_id);
create policy "reading_stats_update_own" on public.reading_stats
  for update using (auth.uid() = user_id);
create policy "reading_stats_delete_own" on public.reading_stats
  for delete using (auth.uid() = user_id);

-- ================================================================
-- 单活跃会话辅助（由服务端 API 调用，绕过 RLS）
-- ================================================================

-- 登录时轮换会话 token：生成新 token 覆盖旧值，旧会话立即失效
-- 注意：Supabase 的 pgcrypto 通常装在 extensions schema，函数里 set search_path=public
-- 会找不到 gen_random_bytes；这里改用 PostgreSQL 内置的 gen_random_uuid()（无需扩展）。
create or replace function public.rotate_session_token(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text;
begin
  v_token := replace(gen_random_uuid()::text, '-', '') ||
             replace(gen_random_uuid()::text, '-', '');
  update public.profiles
     set active_session_token = v_token
   where id = p_user_id;
  return v_token;
end;
$$;

-- 校验会话 token 是否仍与存储一致（不一致 = 已被其他设备挤下线）
create or replace function public.session_is_valid(p_user_id uuid, p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id
      and p.active_session_token is not null
      and p.active_session_token = p_token
  );
$$;

-- ================================================================
-- 常用索引
-- ================================================================
create index if not exists idx_chapters_document on public.chapters(document_id);
create index if not exists idx_paragraphs_chapter on public.paragraphs(chapter_id);
create index if not exists idx_translations_paragraph on public.translations(paragraph_id);
create index if not exists idx_list_items_reading_list on public.list_items(reading_list_id, order_index);
create index if not exists idx_list_items_document on public.list_items(document_id);
create index if not exists idx_reading_progress_user on public.reading_progress(user_id, document_id);
create index if not exists idx_annotations_user_doc on public.annotations(user_id, document_id);
create index if not exists idx_themes_user on public.themes(user_id);
create index if not exists idx_reading_lists_user_theme on public.reading_lists(user_id, theme_id);
create index if not exists idx_daily_packs_user_date on public.daily_packs(user_id, date);
create index if not exists idx_reading_stats_user_date on public.reading_stats(user_id, date);

-- ================================================================
-- 说明：
-- 1. Storage 私有 bucket（shared/{document_id}）的访问控制需在 Supabase
--    Storage 层单独配置（私有 bucket + 短时签名 URL），不在此迁移中。
-- 2. DeepSeek 翻译由服务端（Edge Function / 后端 API）调用，翻译结果以
--    service_role 或管理员身份写入 translations（service_role 绕过 RLS）。
-- 3. 单会话完整流程在应用层实现：
--    登录成功 → 调用 rotate_session_token() 拿新 token → 客户端随请求携带；
--    每次受保护请求 → 服务端调用 session_is_valid() 校验，不一致则 401。
-- ================================================================

-- ============================================================
-- 0002_images.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0002
-- 段落图片支持：paragraphs.image_path 标记图片段
-- ================================================================

alter table public.paragraphs
  add column if not exists image_path text;

-- image_path 非空表示这是一个图片段（正文中的插图），阅读器据此渲染 <img>

-- ============================================================
-- 0003_semantic.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0003
-- HTML 语义渲染：paragraphs 增加 block_type / text_html
-- ================================================================

-- block_type：p / h1 / h2 / h3 / h4 / li / blockquote / pre / hr / image
--   image 由 image_path 非空标识，block_type 默认 'p' 或 'image'
alter table public.paragraphs
  add column if not exists block_type text not null default 'p';

-- text_html：经过白名单清洗的内联 HTML，仅供展示（原文模式）
alter table public.paragraphs
  add column if not exists text_html text;

-- 已有图片段（image_path 非空）统一标为 image
update public.paragraphs
   set block_type = 'image'
 where image_path is not null
   and (block_type is null or block_type = 'p');

-- ============================================================
-- 0004_toc_depth.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0004
-- 多级目录：chapters 增加 depth（目录层级，用于侧栏缩进）
-- ================================================================

alter table public.chapters
  add column if not exists depth int not null default 0;

-- ============================================================
-- 0005_reading_speed.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0005
-- 阅读速度可配置：profiles 增加 reading_speed（字/分钟，默认 300）
-- ================================================================

alter table public.profiles
  add column if not exists reading_speed int not null default 300;

-- ============================================================
-- 0006_private_library.sql
-- ============================================================

-- ================================================================
-- 每日研读 demo · 数据库迁移 0006
-- v2 权限模型：每用户私有书库（所有者隔离）
--   1. documents 增加 owner_id，去重约束改为 (owner_id, file_hash)
--   2. documents / chapters / paragraphs / translations 的 RLS
--      从「全员可读」改为「经 document_id 递推到 owner_id」
--   3. 删除角色概念：profiles.role / is_admin() / 管理员策略
--   4. 删除 supplement_requested（v2 已无跨用户待补充视图）
-- 目标环境：Supabase（PostgreSQL 15+）
-- 执行顺序：0001 → 0002 → 0003 → 0004 → 0005 → 0006
-- ================================================================

-- ================================================================
-- 1. documents.owner_id
-- ================================================================
alter table public.documents
  add column if not exists owner_id uuid references auth.users(id) on delete cascade;

-- 历史数据回填：v1 是共享书库，没有归属信息。
-- 策略：把历史书籍归给实例中最早创建的账号（通常是第一个注册者）；
--       若实例中已无任何账号，则清理这些无法归属的历史书籍。
do $$
declare
  v_owner uuid;
begin
  if exists (select 1 from public.documents where owner_id is null) then
    select id into v_owner from public.profiles order by created_at asc limit 1;

    if v_owner is not null then
      update public.documents set owner_id = v_owner where owner_id is null;
      raise notice '历史书籍已归属到账号 %（如需改归属请手动更新 owner_id）', v_owner;
    else
      delete from public.documents where owner_id is null;
      raise notice '实例中没有任何账号，已清理无法归属的历史书籍';
    end if;
  end if;
end;
$$;

alter table public.documents
  alter column owner_id set not null;

create index if not exists idx_documents_owner on public.documents(owner_id);

-- 去重按「所有者 + file_hash」：不同用户上传同一文件互不影响
create unique index if not exists idx_documents_owner_file_hash
  on public.documents(owner_id, file_hash)
  where file_hash is not null;

-- ================================================================
-- 2. 删除角色概念（先删策略，再删函数与字段）
-- ================================================================

-- 2.1 profiles：删除管理员策略，仅保留本人策略
drop policy if exists "profiles_read_admin" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;
drop policy if exists "profiles_insert_admin" on public.profiles;
drop policy if exists "profiles_insert_self" on public.profiles;

create policy "profiles_insert_self" on public.profiles
  for insert with check (auth.uid() = id);

-- 2.2 documents / chapters / paragraphs / translations：删除旧策略（含 is_admin()）
drop policy if exists "documents_read_all" on public.documents;
drop policy if exists "documents_insert_admin" on public.documents;
drop policy if exists "documents_update_admin" on public.documents;
drop policy if exists "documents_delete_admin" on public.documents;

drop policy if exists "chapters_read_all" on public.chapters;
drop policy if exists "chapters_insert_admin" on public.chapters;
drop policy if exists "chapters_update_admin" on public.chapters;
drop policy if exists "chapters_delete_admin" on public.chapters;

drop policy if exists "paragraphs_read_all" on public.paragraphs;
drop policy if exists "paragraphs_insert_admin" on public.paragraphs;
drop policy if exists "paragraphs_update_admin" on public.paragraphs;
drop policy if exists "paragraphs_delete_admin" on public.paragraphs;

drop policy if exists "translations_read_all" on public.translations;
drop policy if exists "translations_insert_admin" on public.translations;
drop policy if exists "translations_update_admin" on public.translations;
drop policy if exists "translations_delete_admin" on public.translations;

-- 2.3 删除角色函数与字段
drop function if exists public.is_admin();
alter table public.profiles drop column if exists role;

-- ================================================================
-- 3. 所有者判定辅助函数（security definer，避免策略里的嵌套 RLS）
-- ================================================================
create or replace function public.auth_owns_document(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.documents d
    where d.id = p_document_id
      and d.owner_id = auth.uid()
  );
$$;

create or replace function public.auth_owns_chapter(p_chapter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chapters c
    join public.documents d on d.id = c.document_id
    where c.id = p_chapter_id
      and d.owner_id = auth.uid()
  );
$$;

create or replace function public.auth_owns_paragraph(p_paragraph_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.paragraphs p
    join public.chapters c on c.id = p.chapter_id
    join public.documents d on d.id = c.document_id
    where p.id = p_paragraph_id
      and d.owner_id = auth.uid()
  );
$$;

-- ================================================================
-- 4. 新的所有者隔离策略
-- ================================================================

-- 4.1 documents：仅所有者可读写
create policy "documents_select_own" on public.documents
  for select using (owner_id = auth.uid());
create policy "documents_insert_own" on public.documents
  for insert with check (owner_id = auth.uid());
create policy "documents_update_own" on public.documents
  for update using (owner_id = auth.uid());
create policy "documents_delete_own" on public.documents
  for delete using (owner_id = auth.uid());

-- 4.2 chapters：经 document_id 递推到所有者
create policy "chapters_select_own" on public.chapters
  for select using (public.auth_owns_document(document_id));
create policy "chapters_insert_own" on public.chapters
  for insert with check (public.auth_owns_document(document_id));
create policy "chapters_update_own" on public.chapters
  for update using (public.auth_owns_document(document_id));
create policy "chapters_delete_own" on public.chapters
  for delete using (public.auth_owns_document(document_id));

-- 4.3 paragraphs：经 chapter_id 递推到所有者
create policy "paragraphs_select_own" on public.paragraphs
  for select using (public.auth_owns_chapter(chapter_id));
create policy "paragraphs_insert_own" on public.paragraphs
  for insert with check (public.auth_owns_chapter(chapter_id));
create policy "paragraphs_update_own" on public.paragraphs
  for update using (public.auth_owns_chapter(chapter_id));
create policy "paragraphs_delete_own" on public.paragraphs
  for delete using (public.auth_owns_chapter(chapter_id));

-- 4.4 translations：经 paragraph_id 递推到所有者；写入由服务端 service_role 完成
create policy "translations_select_own" on public.translations
  for select using (public.auth_owns_paragraph(paragraph_id));
create policy "translations_insert_own" on public.translations
  for insert with check (public.auth_owns_paragraph(paragraph_id));
create policy "translations_update_own" on public.translations
  for update using (public.auth_owns_paragraph(paragraph_id));
create policy "translations_delete_own" on public.translations
  for delete using (public.auth_owns_paragraph(paragraph_id));

-- ================================================================
-- 5. 删除 supplement_requested（v2 无跨用户待补充视图）
-- ================================================================
alter table public.list_items drop column if exists supplement_requested;

-- ================================================================
-- 说明：
-- 1. Storage 仍用私有 bucket，但路径改为 users/{user_id}/{document_id}/...；
--    服务端签名 URL 前校验文档归属。
-- 2. 账号运维（关闭注册、清理异常账号）走 Supabase 控制台或服务端脚本，
--    产品内不存在管理员角色与管理员界面。
-- 3. 历史书籍的 Storage 路径仍是 {document_id}/...，签名接口兼容两种路径，
--    但新上传一律写 users/{user_id}/...。
-- ================================================================

-- ============================================================
-- 0007_theme_status.sql
-- ============================================================

-- ================================================================
-- 0007 主题状态（优先 / 正常 / 搁置）
-- 在 Supabase SQL Editor 执行本文件
-- ================================================================

-- status: priority=优先排入每日包, active=正常, shelved=搁置（不排入每日包）
alter table public.themes
  add column if not exists status text not null default 'active';

alter table public.themes
  drop constraint if exists themes_status_check;

alter table public.themes
  add constraint themes_status_check
  check (status in ('active', 'priority', 'shelved'));

-- ============================================================
-- 0008_theme_domain.sql
-- ============================================================

-- 主题领域：统计页按领域分篮子（在统计页点「AI 归类」后写入，可手动修改）
-- 注意：0013 会把约束放宽为同时接受英文 key 和这里的中文标签。
alter table public.themes
  add column if not exists domain text;

alter table public.themes
  drop constraint if exists themes_domain_check;

alter table public.themes
  add constraint themes_domain_check
  check (
    domain is null
    or domain in (
      '心理与成长',
      '社会与历史',
      '经济与管理',
      '哲学与思想',
      '文学与写作',
      '科学与技术',
      '健康与生活',
      '艺术与文化',
      '传记与人物',
      '其他'
    )
  );

-- ============================================================
-- 0009_list_item_lang.sql
-- ============================================================

-- 推荐理由的语言：记录生成时的界面语言，便于界面语言不一致时提示重写。
-- 历史理由全部由中文提示词生成，回填 zh；之后写入时按请求语言打标。
alter table public.list_items
  add column if not exists lang text;

update public.list_items
  set lang = 'zh'
  where lang is null and reason is not null;

-- ============================================================
-- 0010_reading_daily.sql
-- ============================================================

-- ================================================================
-- 每日研读 · 数据库迁移 0010
-- reading_daily：每日阅读时长的日聚合表（统计页「实际时长 vs 预算」）
--   1. 粒度：用户 × 日期 × 来源 × 书籍
--   2. source 区分 'read' / 'audio'：听书单独成行，不与阅读合并，
--      预算缺口只按 source='read' 计算
--   3. 增量写入统一走 add_reading_seconds()，单行上限 24 小时
--   4. 日期由调用方按本地时区取当天（与 daily_packs 的 today() 一致）
-- 目标环境：Supabase（PostgreSQL 15+）
-- 执行顺序：0001 → … → 0009 → 0010
-- ================================================================

create table if not exists public.reading_daily (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  date date not null,
  source text not null default 'read' check (source in ('read', 'audio')),
  seconds int not null default 0 check (seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  unique (user_id, date, source, document_id)
);

alter table public.reading_daily enable row level security;

drop policy if exists "reading_daily_select_own" on public.reading_daily;
create policy "reading_daily_select_own" on public.reading_daily
  for select using (auth.uid() = user_id);
drop policy if exists "reading_daily_insert_own" on public.reading_daily;
create policy "reading_daily_insert_own" on public.reading_daily
  for insert with check (auth.uid() = user_id);
drop policy if exists "reading_daily_update_own" on public.reading_daily;
create policy "reading_daily_update_own" on public.reading_daily
  for update using (auth.uid() = user_id);
drop policy if exists "reading_daily_delete_own" on public.reading_daily;
create policy "reading_daily_delete_own" on public.reading_daily
  for delete using (auth.uid() = user_id);

create index if not exists idx_reading_daily_user_date
  on public.reading_daily(user_id, date);

-- 原子累加：多标签页 / 多设备同时上报时不会互相覆盖。
-- 调用方只报增量（秒），由数据库负责累加与封顶。
create or replace function public.add_reading_seconds(
  p_document_id uuid,
  p_date date,
  p_source text,
  p_seconds int
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_document_id is null or p_date is null or p_seconds is null or p_seconds <= 0 then
    return;
  end if;

  insert into public.reading_daily (user_id, document_id, date, source, seconds)
  values (
    auth.uid(),
    p_document_id,
    p_date,
    coalesce(p_source, 'read'),
    least(86400, p_seconds)
  )
  on conflict (user_id, date, source, document_id) do update
    set seconds = least(86400, public.reading_daily.seconds + excluded.seconds),
        updated_at = now();
end;
$$;

-- ================================================================
-- 说明：
-- 1. 若建库时未勾选 Supabase「Grant API access to new tables automatically」，
--    需手动补授权：
--      grant select, insert, update, delete on public.reading_daily to authenticated;
--      grant execute on function public.add_reading_seconds(uuid, date, text, int) to authenticated;
-- 2. 删除书籍会级联删除该书的时长记录；账号删除同样级联清理。
-- 3. 不建阅读事件表（逐条会话明细），日聚合够统计页使用。
-- ================================================================

-- ============================================================
-- 0011_themes_entry_map.sql
-- ============================================================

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

-- ============================================================
-- 0012_themes_entry_mode.sql
-- ============================================================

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

-- ============================================================
-- 0013_theme_domain_keys.sql
-- ============================================================

-- 领域标签：AI 归类与前端统一使用英文 key（science_tech 等），
-- 0008 的约束只允许历史中文标签，会导致新库归类写入失败。
-- 这里放宽为同时接受英文 key 和迁移前的中文标签。
alter table public.themes
  drop constraint if exists themes_domain_check;

alter table public.themes
  add constraint themes_domain_check
  check (
    domain is null
    or domain in (
      -- 英文 key（当前写入格式）
      'mind_growth',
      'society_history',
      'business_economics',
      'philosophy_ideas',
      'literature_writing',
      'science_tech',
      'health_living',
      'arts_culture',
      'biography_people',
      'other',
      -- 迁移前的中文标签（兼容历史数据）
      '心理与成长',
      '社会与历史',
      '经济与管理',
      '哲学与思想',
      '文学与写作',
      '科学与技术',
      '健康与生活',
      '艺术与文化',
      '传记与人物',
      '其他'
    )
  );

-- ============================================================
-- 0014_ai_usage_daily.sql
-- ============================================================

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

-- ============================================================
-- 0015_ai_usage_quota_rpc.sql
-- ============================================================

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
