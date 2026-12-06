import { describe, expect, it } from "vitest";
import { tApi } from "@/lib/api-messages";

describe("tApi", () => {
  it("中文界面原样返回", () => {
    expect(tApi("zh", "未登录")).toBe("未登录");
  });

  it("精确命中英文翻译", () => {
    expect(tApi("en", "未登录")).toBe("Not signed in");
  });

  it("按「前缀：详情」翻译前缀，保留详情", () => {
    expect(tApi("en", "AI 请求失败：timeout")).toBe("AI request failed: timeout");
  });

  it("没有对应翻译时原样返回", () => {
    expect(tApi("en", "数据库连接超时")).toBe("数据库连接超时");
  });
});
