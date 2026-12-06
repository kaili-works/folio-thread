import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

type LogStore = {
  requestId: string;
  userId?: string;
  errorLogged?: boolean;
};

// 同一次请求内的日志共享 requestId 与已登录用户，避免每个函数都要显式传参
const store = new AsyncLocalStorage<LogStore>();

export type RequestLogFields = {
  requestId?: string;
  method?: string;
  route?: string;
  status?: number;
  durationMs?: number;
  feature?: string;
  errorCode?: string | null;
  message?: string;
};

export function hashUserId(userId: string): string {
  return `sha256:${createHash("sha256").update(userId).digest("hex").slice(0, 16)}`;
}

export function setLogUser(userId: string) {
  const current = store.getStore();
  if (current) current.userId = userId;
}

// 错误已由 errorResponse 记录时，包装层不再重复打一条
export function markErrorLogged() {
  const current = store.getStore();
  if (current) current.errorLogged = true;
}

// 单行 JSON 日志：不记录请求体、正文、key 与完整用户 id
export function logRequest(fields: RequestLogFields) {
  const current = store.getStore();
  const line: Record<string, unknown> = {
    ts: new Date().toISOString(),
    ...fields,
  };
  if (!line.requestId && current?.requestId) line.requestId = current.requestId;
  if (current?.userId) line.userIdHash = hashUserId(current.userId);
  console.log(JSON.stringify(line));
}

export function scrubMessage(message: string): string {
  return message.replace(/\s+/g, " ").trim().slice(0, 200);
}

type Handler<Ctx> = (request: Request, ctx: Ctx) => Promise<Response> | Response;

// 包住会调用 AI / 有成本的接口，记录 method、route、status、耗时与功能名
export function withRequestLog<Ctx = unknown>(
  feature: string,
  handler: Handler<Ctx>,
) {
  return async (request: Request, ctx: Ctx): Promise<Response> => {
    const startedAt = Date.now();
    const requestId =
      request.headers.get("x-request-id") || crypto.randomUUID();
    const route =
      request.headers.get("x-pathname") || new URL(request.url).pathname;

    return store.run({ requestId }, async () => {
      try {
        const response = await handler(request, ctx);
        if (!store.getStore()?.errorLogged) {
          logRequest({
            requestId,
            method: request.method,
            route,
            status: response.status,
            durationMs: Date.now() - startedAt,
            feature,
            errorCode: response.status >= 400 ? `http_${response.status}` : null,
          });
        }
        if (!response.headers.has("x-request-id")) {
          response.headers.set("x-request-id", requestId);
        }
        return response;
      } catch (e) {
        logRequest({
          requestId,
          method: request.method,
          route,
          status: 500,
          durationMs: Date.now() - startedAt,
          feature,
          errorCode: e instanceof Error ? e.name : "unknown",
          message: scrubMessage(e instanceof Error ? e.message : String(e)),
        });
        throw e;
      }
    });
  };
}
