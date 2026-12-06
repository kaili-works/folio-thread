import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { ApiError } from "@/lib/auth";
import { tApi } from "@/lib/api-messages";
import { getRequestLocale } from "@/lib/request-locale";
import { logRequest, markErrorLogged, scrubMessage } from "@/lib/observability";

/**
 * 统一的接口异常出口：按当前界面语言返回报错文案。
 * 路由里的 catch 块直接 `return errorResponse(e)` 即可。
 * 同时记录一条脱敏后的结构化错误日志，便于用 requestId 对照。
 */
export async function errorResponse(e: unknown): Promise<NextResponse> {
  const locale = await getRequestLocale();
  const status = e instanceof ApiError ? e.status : 500;

  const h = await headers();
  const startedAt = Number(h.get("x-start-ts") ?? "");
  logRequest({
    requestId: h.get("x-request-id") ?? undefined,
    method: h.get("x-method") ?? undefined,
    route: h.get("x-pathname") ?? undefined,
    status,
    durationMs: startedAt > 0 ? Date.now() - startedAt : undefined,
    errorCode: `http_${status}`,
    message: scrubMessage(e instanceof Error ? e.message : String(e)),
  });
  markErrorLogged();

  if (e instanceof ApiError) {
    return NextResponse.json(
      { error: tApi(locale, e.message) },
      { status: e.status },
    );
  }
  return NextResponse.json(
    { error: tApi(locale, (e as Error).message) },
    { status: 500 },
  );
}
