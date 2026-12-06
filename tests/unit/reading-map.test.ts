import { describe, expect, it } from "vitest";
import { collectExtras, parseJsonReply } from "@/lib/reading-map/map";

describe("parseJsonReply", () => {
  it("解析纯 JSON", () => {
    expect(parseJsonReply<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });

  it("剥掉 Markdown 代码块标记", () => {
    expect(parseJsonReply<{ a: number }>('```json\n{"a":2}\n```')).toEqual({ a: 2 });
  });

  it("忽略 JSON 前后的说明文字", () => {
    expect(parseJsonReply<{ ok: boolean }>('结果如下：\n{"ok":true}\n以上。')).toEqual({
      ok: true,
    });
  });

  it("没有 JSON 对象时抛错", () => {
    expect(() => parseJsonReply("not json")).toThrow("bad-json");
  });
});

describe("collectExtras", () => {
  it("排除路线已用书籍，保留未使用的候选", () => {
    const extras = collectExtras(
      [{ title: "A" }, { title: "B" }, { title: "C" }],
      [{ books: [{ title: "A" }] }],
    );
    expect(extras.map((book) => book.title)).toEqual(["B", "C"]);
  });

  it("按括号别名与原文书名去重", () => {
    const extras = collectExtras(
      [
        { title: "R数据科学（R for Data Science）" },
        { title: "R数据科学" },
        { title: "深入理解计算机系统" },
      ],
      [],
    );
    expect(extras.map((book) => book.title)).toEqual([
      "R数据科学（R for Data Science）",
      "深入理解计算机系统",
    ]);
  });

  it("遵守数量上限", () => {
    const extras = collectExtras(
      [{ title: "A" }, { title: "B" }, { title: "C" }],
      [],
      2,
    );
    expect(extras).toHaveLength(2);
  });
});
