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
