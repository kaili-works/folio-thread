import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { generateDailyPack } from "@/lib/daily-pack";
import { errorResponse } from "@/lib/api-response";

function today() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// 获取今天的每日包；当天还没有时按清单与预算直接生成并生效，
// 这样跨过零点后打开页面就是新一天的包，不需要手动点「生成」
async function handleGET() {
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    const date = today();
    const { data, error } = await supabase
      .from("daily_packs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", date)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (data) return NextResponse.json({ pack: data });

    const result = await generateDailyPack(user.id, date, { confirm: true });
    return NextResponse.json({ pack: result.pack });
  } catch (e) {
    return errorResponse(e);
  }
}

// 手动重新生成今天的每日包（直接生效）
async function handlePOST() {
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    const result = await generateDailyPack(user.id, today(), {
      confirm: true,
    });
    return NextResponse.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}

// 确认每日包（draft -> confirmed）
async function handlePATCH() {
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    const { data, error } = await supabase
      .from("daily_packs")
      .update({ status: "confirmed" })
      .eq("user_id", user.id)
      .eq("date", today())
      .select()
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ pack: data });
  } catch (e) {
    return errorResponse(e);
  }
}

export const GET = withRequestLog("daily-pack", handleGET);
export const POST = withRequestLog("daily-pack", handlePOST);
export const PATCH = withRequestLog("daily-pack", handlePATCH);
