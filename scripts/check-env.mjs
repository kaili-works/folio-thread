#!/usr/bin/env node
/**
 * 启动自检：缺环境变量时明确报错，而不是等到页面报 500。
 *
 *   node scripts/check-env.mjs        只检查环境变量（predev / prestart 自动执行）
 *   node scripts/check-env.mjs --db   额外检查核心表是否已建（npm run doctor）
 */
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;

const withDb = process.argv.includes("--db");
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const REQUIRED = [
  ["NEXT_PUBLIC_SUPABASE_URL", "Supabase 项目地址"],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "Supabase anon key"],
  ["SUPABASE_SERVICE_ROLE_KEY", "Supabase service_role key"],
];

const OPTIONAL = [
  [
    "AI_API_KEY / DEEPSEEK_API_KEY",
    "缺失时清单生成返回 503；翻译 / 归类 / 知识点不可用",
  ],
  ["WEREAD_API_KEY", "缺失时隐藏微信读书入口"],
  ["AI_DAILY_LIMIT_PER_USER", "缺失时不限制每个账号的每日 AI 调用次数"],
  ["EDGE_TTS_PYTHON", "缺失时跳过 Edge TTS"],
  ["AZURE_SPEECH_KEY", "缺失时跳过 Azure 语音"],
];

const TABLES = [
  "profiles",
  "documents",
  "chapters",
  "paragraphs",
  "translations",
  "themes",
  "reading_lists",
  "list_items",
  "reading_progress",
  "annotations",
  "book_note_status",
  "daily_packs",
  "reading_stats",
  "reading_daily",
  "ai_usage_daily",
];

// 表存在不代表结构完整：缺列时前端查询会整体失败（例如清单页读 list_items.lang），
// 表现成「清单/数据为空」，所以这里单独校验关键列。
const COLUMNS = [
  ["list_items", "lang", "0009_list_item_lang.sql"],
  ["reading_daily", "source", "0010_reading_daily.sql"],
  ["themes", "entry_map", "0011_themes_entry_map.sql"],
  ["themes", "entry_route_ids", "0011_themes_entry_map.sql"],
  ["themes", "map_lang", "0011_themes_entry_map.sql"],
  ["themes", "entry_mode", "0012_themes_entry_mode.sql"],
];

const missing = REQUIRED.filter(([key]) => !process.env[key]?.trim());
if (missing.length > 0) {
  console.error("\n[check-env] 缺少必需的环境变量：");
  for (const [key, hint] of missing) console.error(`  - ${key}（${hint}）`);
  console.error("\n请复制 .env.example 为 .env.local 并填写后重试。\n");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
try {
  const parsed = new URL(url);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("protocol");
} catch {
  console.error(`\n[check-env] NEXT_PUBLIC_SUPABASE_URL 不是合法 URL：${url}\n`);
  process.exit(1);
}

const missingOptional = OPTIONAL.filter(([key]) => {
  if (key === "AI_API_KEY / DEEPSEEK_API_KEY") {
    return !(process.env.AI_API_KEY?.trim() || process.env.DEEPSEEK_API_KEY?.trim());
  }
  return !process.env[key]?.trim();
});
if (missingOptional.length > 0) {
  console.warn("[check-env] 可选变量未配置（应用仍可启动）：");
  for (const [key, hint] of missingOptional) console.warn(`  - ${key}：${hint}`);
}

if (!withDb) {
  console.log("[check-env] 环境变量检查通过。");
  process.exit(0);
}

const supabase = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const results = await Promise.all(
  TABLES.map(async (table) => {
    const { error } = await supabase.from(table).select("*", { count: "exact", head: true });
    return { table, error: error?.message ?? null };
  }),
);

const missingTables = results.filter((row) => row.error && /does not exist|schema cache/i.test(row.error));
const unreachable = results.filter((row) => row.error && !missingTables.includes(row));

if (missingTables.length > 0) {
  console.error("\n[check-env] 数据库缺少表：");
  for (const row of missingTables) console.error(`  - ${row.table}`);
  console.error("\n请在 Supabase SQL Editor 中执行 database/init.sql（或按编号顺序执行全部迁移）。\n");
  process.exit(1);
}
if (unreachable.length > 0) {
  console.error("\n[check-env] 无法访问数据库，请检查 URL 与 service_role key：");
  console.error(`  - ${unreachable[0].error}\n`);
  process.exit(1);
}

const colResults = await Promise.all(
  COLUMNS.map(async ([table, column]) => {
    const { error } = await supabase.from(table).select(column).limit(1);
    return { table, column, error: error?.message ?? null };
  }),
);
const missingColumns = colResults.filter(
  (row) => row.error && /does not exist|schema cache/i.test(row.error),
);
if (missingColumns.length > 0) {
  console.error("\n[check-env] 数据库缺少关键列：");
  for (const row of missingColumns) {
    const migration = COLUMNS.find(
      ([table, column]) => table === row.table && column === row.column,
    )?.[2];
    console.error(
      `  - ${row.table}.${row.column}（执行 database/${migration ?? "对应迁移"}）`,
    );
  }
  console.error("\n缺列会让相关页面的查询整体失败，表现为数据为空。\n");
  process.exit(1);
}

// 每日 AI 配额依赖 0015 的函数。p_limit=0 时函数在写库前直接返回，不会产生数据。
const dailyLimit = Number(process.env.AI_DAILY_LIMIT_PER_USER ?? "0");
const quotaEnabled = Number.isFinite(dailyLimit) && dailyLimit > 0;
const { error: quotaError } = await supabase.rpc("consume_ai_quota", {
  p_user_id: "00000000-0000-0000-0000-000000000000",
  p_day: "1970-01-01",
  p_limit: 0,
});
const quotaMissing =
  quotaError &&
  /could not find the function|does not exist|schema cache/i.test(
    quotaError.message ?? "",
  );

if (quotaMissing) {
  if (quotaEnabled) {
    console.error("\n[check-env] 数据库缺少函数：");
    console.error("  - consume_ai_quota（执行 database/0015_ai_usage_quota_rpc.sql）");
    console.error(
      "\n已配置 AI_DAILY_LIMIT_PER_USER，但配额函数缺失，每日上限不会生效。\n",
    );
    process.exit(1);
  }
  console.warn(
    "[check-env] 数据库缺少函数 consume_ai_quota；当前未启用每日 AI 上限，可忽略。设置 AI_DAILY_LIMIT_PER_USER 前请执行 database/0015_ai_usage_quota_rpc.sql。",
  );
}

console.log(
  `[check-env] 环境变量、${TABLES.length} 张核心表、关键列与配额函数检查通过。`,
);
