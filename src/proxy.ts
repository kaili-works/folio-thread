import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// 给每个接口请求分配 requestId，并透传 route 与开始时间供服务端日志使用
export function proxy(request: NextRequest) {
  const requestId =
    request.headers.get("x-request-id") || crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);
  headers.set("x-pathname", request.nextUrl.pathname);
  headers.set("x-method", request.method);
  headers.set("x-start-ts", String(Date.now()));

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
