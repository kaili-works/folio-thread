import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import pkg from "../../../../package.json";
import { getAiConfig, getWeReadKey } from "@/lib/config";

export const dynamic = "force-dynamic";

const REQUIRED_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const CORE_TABLES = ["profiles", "documents", "daily_packs"];

// 缺这些列不改变 ok，只放进 warnings；对应迁移执行后自动消失。
const OPTIONAL_COLUMNS: Array<[string, string]> = [
  ["themes", "entry_map"],
  ["themes", "entry_route_ids"],
  ["themes", "map_lang"],
  ["ai_usage_daily", "count"],
  ["list_items", "lang"],
  ["reading_daily", "source"],
];

function versionInfo() {
  return {
    version: pkg.version,
    commit: process.env.BUILD_COMMIT || process.env.GIT_COMMIT || null,
  };
}

/**
 * 部署自检端点，供 Docker healthcheck 与手工排查使用。
 *   GET /api/health        只检查环境变量
 *   GET /api/health?db=1   额外检查核心表与关键列
 * 不返回任何密钥内容。
 */
export async function GET(request: Request) {
  const deep = new URL(request.url).searchParams.get("db") === "1";
  const info = {
    ...versionInfo(),
    // 只返回是否配置，不返回 key 本身
    integrations: {
      ai: getAiConfig().configured,
      weread: Boolean((await getWeReadKey()).trim()),
    },
  };

  const missing = REQUIRED_ENV.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    return NextResponse.json(
      { ok: false, stage: "env", missing, ...info },
      { status: 503 },
    );
  }
  if (!deep) {
    return NextResponse.json({
      ok: true,
      stage: "env",
      hint: "加 ?db=1 检查核心表",
      ...info,
    });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const checks = await Promise.all(
    CORE_TABLES.map(async (table) => {
      const { error } = await supabase.from(table).select("*", { count: "exact", head: true });
      return { table, error: error?.message ?? null };
    }),
  );
  const failed = checks.filter((row) => row.error);
  if (failed.length > 0) {
    return NextResponse.json(
      { ok: false, stage: "database", failed, ...info },
      { status: 503 },
    );
  }

  // 关键列只做提示：未迁移的旧库不该因此让容器反复重启
  const columnChecks = await Promise.all(
    OPTIONAL_COLUMNS.map(async ([table, column]) => {
      const { error } = await supabase.from(table).select(column).limit(1);
      return { name: `${table}.${column}`, error: error?.message ?? null };
    }),
  );
  const warnings = columnChecks
    .filter(
      (row) => row.error && /does not exist|schema cache/i.test(row.error),
    )
    .map((row) => row.name);

  return NextResponse.json({
    ok: true,
    stage: "database",
    checked: CORE_TABLES,
    warnings,
    ...info,
  });
}
