import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getWeReadKey } from "@/lib/config";
import { errorResponse } from "@/lib/api-response";

// 前端据此判断是否显示「微信读书链接需要配置 key」的常驻提示
async function handleGET() {
  try {
    await requireUser();
    return NextResponse.json({ configured: Boolean(await getWeReadKey()) });
  } catch (e) {
    return errorResponse(e);
  }
}

export const GET = withRequestLog("weread/status", handleGET);
