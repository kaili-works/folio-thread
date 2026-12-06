import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config", () => ({
  getAiDailyLimit: vi.fn(),
}));

import { getAiDailyLimit } from "@/lib/config";
import { consumeAiQuota } from "@/lib/ai-quota";

const mockedLimit = vi.mocked(getAiDailyLimit);

type QuotaResult = {
  data: { allowed: boolean; used: number; limit: number } | null;
  error: { code?: string; message?: string } | null;
};

function makeClient(result: QuotaResult) {
  const single = vi.fn(async () => result);
  const rpc = vi.fn(() => ({ single }));
  return {
    client: { rpc } as unknown as Parameters<typeof consumeAiQuota>[0],
    rpc,
  };
}

describe("consumeAiQuota", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("未配置上限时直接放行，不调用 RPC", async () => {
    mockedLimit.mockResolvedValue(0);
    const { client, rpc } = makeClient({ data: null, error: null });

    await expect(consumeAiQuota(client, "user-1")).resolves.toEqual({
      allowed: true,
      used: 0,
      limit: 0,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("把 RPC 返回的用量原样透传", async () => {
    mockedLimit.mockResolvedValue(5);
    const { client, rpc } = makeClient({
      data: { allowed: true, used: 2, limit: 5 },
      error: null,
    });

    await expect(consumeAiQuota(client, "user-1")).resolves.toEqual({
      allowed: true,
      used: 2,
      limit: 5,
    });
    expect(rpc).toHaveBeenCalledWith("consume_ai_quota", {
      p_user_id: "user-1",
      p_day: expect.any(String),
      p_limit: 5,
    });
  });

  it("达到上限时返回 allowed=false", async () => {
    mockedLimit.mockResolvedValue(5);
    const { client } = makeClient({
      data: { allowed: false, used: 5, limit: 5 },
      error: null,
    });

    await expect(consumeAiQuota(client, "user-1")).resolves.toEqual({
      allowed: false,
      used: 5,
      limit: 5,
    });
  });

  it("迁移未执行时放行并提示执行 0015", async () => {
    mockedLimit.mockResolvedValue(5);
    const { client } = makeClient({
      data: null,
      error: {
        code: "PGRST202",
        message: "Could not find the function public.consume_ai_quota",
      },
    });
    const warn = vi.spyOn(console, "warn");

    await expect(consumeAiQuota(client, "user-1")).resolves.toEqual({
      allowed: true,
      used: 0,
      limit: 5,
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("0015"));
  });

  it("其他错误也放行，不阻断功能", async () => {
    mockedLimit.mockResolvedValue(5);
    const { client } = makeClient({
      data: null,
      error: { code: "500", message: "boom" },
    });

    await expect(consumeAiQuota(client, "user-1")).resolves.toEqual({
      allowed: true,
      used: 0,
      limit: 5,
    });
  });
});
