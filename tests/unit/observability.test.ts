import { afterEach, describe, expect, it, vi } from "vitest";
import { hashUserId, withRequestLog } from "@/lib/observability";

describe("hashUserId", () => {
  it("稳定、带前缀且不可逆", () => {
    const first = hashUserId("user-1");
    expect(first).toBe(hashUserId("user-1"));
    expect(first).toMatch(/^sha256:[0-9a-f]{16}$/);
    expect(first).not.toContain("user-1");
    expect(hashUserId("user-2")).not.toBe(first);
  });
});

describe("withRequestLog", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("记录 method、route、status 与耗时，并回写 requestId", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const handler = withRequestLog(
      "demo",
      async () => new Response("ok", { status: 201 }),
    );
    const request = new Request("http://localhost/api/demo", {
      method: "POST",
      headers: { "x-request-id": "req-1", "x-pathname": "/api/demo" },
    });

    const response = await handler(request, undefined);

    expect(response.status).toBe(201);
    expect(response.headers.get("x-request-id")).toBe("req-1");

    const line = JSON.parse(String(log.mock.calls[0][0]));
    expect(line).toMatchObject({
      requestId: "req-1",
      method: "POST",
      route: "/api/demo",
      status: 201,
      feature: "demo",
    });
    expect(typeof line.durationMs).toBe("number");
  });

  it("未捕获异常会记录后继续抛出", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const handler = withRequestLog("demo", async () => {
      throw new Error("boom");
    });
    const request = new Request("http://localhost/api/demo", { method: "GET" });

    await expect(handler(request, undefined)).rejects.toThrow("boom");

    const line = JSON.parse(String(log.mock.calls[0][0]));
    expect(line).toMatchObject({
      status: 500,
      feature: "demo",
      message: "boom",
    });
  });
});
