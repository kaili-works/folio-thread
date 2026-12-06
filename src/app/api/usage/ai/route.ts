import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { readAiUsage } from "@/lib/ai-quota";
import { errorResponse } from "@/lib/api-response";

// 账号页展示：今日 AI 已用次数与实例配置的每日上限
async function handleGET() {
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    const usage = await readAiUsage(supabase, user.id);
    return NextResponse.json(usage);
  } catch (e) {
    return errorResponse(e);
  }
}

export const GET = withRequestLog("usage/ai", handleGET);
