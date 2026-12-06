import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getWeReadKey } from "@/lib/config";
import { errorResponse } from "@/lib/api-response";

// 前端据此判断是否显示「微信读书链接需要配置 key」的常驻提示
export async function GET() {
  try {
    await requireUser();
    return NextResponse.json({ configured: Boolean(await getWeReadKey()) });
  } catch (e) {
    return errorResponse(e);
  }
}
