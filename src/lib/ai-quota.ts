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

  const day = todayKey();
  const { data, error } = await supabase
    .from("ai_usage_daily")
    .select("count")
    .eq("user_id", userId)
    .eq("day", day)
    .maybeSingle();
  // 表未迁移时不阻断正常功能
  if (error) return { allowed: true, used: 0, limit };

  const used = data?.count ?? 0;
  if (used >= limit) return { allowed: false, used, limit };

  const { error: writeError } = await supabase
    .from("ai_usage_daily")
    .upsert(
      { user_id: userId, day, count: used + 1 },
      { onConflict: "user_id,day" },
    );
  if (writeError) return { allowed: true, used, limit };
  return { allowed: true, used: used + 1, limit };
}
