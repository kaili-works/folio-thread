import { getAiDailyLimit } from "@/lib/config";
import type { createServerSupabase } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createServerSupabase>>;

export type AiUsage = { used: number; limit: number };

function todayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// 读取今天的用量；未配置上限或表还没迁移时返回 used=0 且不阻断
export async function readAiUsage(
  supabase: Supabase,
  userId: string,
): Promise<AiUsage> {
  const limit = await getAiDailyLimit();
  if (!limit) return { used: 0, limit: 0 };
  const { data, error } = await supabase
    .from("ai_usage_daily")
    .select("count")
    .eq("user_id", userId)
    .eq("day", todayKey())
    .maybeSingle();
  if (error) return { used: 0, limit };
  return { used: data?.count ?? 0, limit };
}

// 消耗一次 AI 配额；达到上限时返回 allowed=false
export async function consumeAiQuota(
  supabase: Supabase,
  userId: string,
): Promise<AiUsage & { allowed: boolean }> {
  const limit = await getAiDailyLimit();
  if (!limit) return { allowed: true, used: 0, limit: 0 };

  const { data, error } = await supabase
    .rpc("consume_ai_quota", {
      p_user_id: userId,
      p_day: todayKey(),
      p_limit: limit,
    })
    .single<{ allowed: boolean; used: number; limit: number }>();

  // 0015 迁移未执行时函数不存在：与「表未迁移」一致放行，但不退回旧的读后写逻辑。
  if (error || !data) {
    const missingSchema =
      error?.code === "42883" ||
      error?.code === "PGRST202" ||
      /could not find the function|does not exist|schema cache/i.test(
        error?.message ?? "",
      );
    console.warn(
      missingSchema
        ? "[ai-quota] 缺少 consume_ai_quota 函数，本次未限制配额；请执行 database/0015_ai_usage_quota_rpc.sql"
        : `[ai-quota] 配额扣减失败，本次未限制配额：${error?.code ?? "no_data"}`,
    );
    return { allowed: true, used: 0, limit };
  }

  return { allowed: data.allowed, used: data.used, limit: data.limit };
}
