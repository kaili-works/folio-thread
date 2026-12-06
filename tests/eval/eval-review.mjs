import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 从评测结果导出人工评审表（CSV，带 BOM，可直接用 Excel 打开）。
// 用法：
//   node tests/eval/eval-review.mjs                 # 最新结果，全部主题
//   node tests/eval/eval-review.mjs <结果.json>     # 指定结果
//   $env:REVIEW_SAMPLE="6"; node tests/eval/eval-review.mjs   # 每类抽 1 个主题，共 6 张地图
// 输出两份：全量评审表 + 只含可疑书目的重点复核表。
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const resultsDir = path.join(root, "tests", "eval", "results");
const arg = process.argv[2]?.startsWith("--") ? undefined : process.argv[2];
const sample = Number(process.env.REVIEW_SAMPLE ?? "0") || 0;
const file = arg
  ? path.resolve(root, arg)
  : fs
      .readdirSync(resultsDir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => ({ name, time: fs.statSync(path.join(resultsDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)[0]?.name;

if (!file) {
  console.error("没有找到评测结果，先跑 npm run eval");
  process.exit(1);
}

const source = path.isAbsolute(file) ? file : path.join(resultsDir, file);
const data = JSON.parse(fs.readFileSync(source, "utf8"));

let results = data.results ?? [];
if (sample > 0) {
  // 按 kind 轮转抽样，保证覆盖不同类型
  const byKind = new Map();
  for (const result of results) {
    const kind = result.kind ?? "unknown";
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push(result);
  }
  const picked = [];
  let round = 0;
  while (picked.length < sample) {
    let added = 0;
    for (const list of byKind.values()) {
      if (picked.length >= sample) break;
      if (list[round]) {
        picked.push(list[round]);
        added += 1;
      }
    }
    if (added === 0) break;
    round += 1;
  }
  results = picked;
}

const header = [
  "theme_id",
  "theme",
  "kind",
  "route",
  "route_question",
  "route_audience",
  "must_cover",
  "book_no",
  "title",
  "author",
  "reason",
  "judge_note",
  "judge_theme_fit",
  "judge_route_fit",
  "judge_distinct",
  "judge_real",
  "judge_reason_quality",
  "judge_total",
  "lookup_url",
  "human_fit_1_5",
  "human_distinct_1_5",
  "human_real_0_1",
  "human_note",
];

const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const rows = [];
const focusRows = [];

const makeRow = (result, route, book, index, judged) => {
  const total =
    (judged.routeFit ?? 0) +
    (judged.distinct ?? 0) +
    (judged.real ?? 0) +
    (judged.reasonQuality ?? 0);
  const title = book.title ?? "";
  const lookup = `https://search.douban.com/book/subject_search?search_text=${encodeURIComponent(title)}`;
  return {
    total,
    row: [
      result.theme?.id,
      result.theme?.name,
      result.kind,
      route.label,
      route.question,
      route.audience,
      (route.mustCover ?? []).join(" | "),
      index + 1,
      title,
      book.author,
      book.reason,
      judged.note ?? "",
      judged.themeFit ?? "",
      judged.routeFit ?? "",
      judged.distinct ?? "",
      judged.real ?? "",
      judged.reasonQuality ?? "",
      total,
      lookup,
      "",
      "",
      "",
      "",
    ],
  };
};

for (const result of results) {
  if (result.error) continue;
  for (const route of result.routes ?? []) {
    const judge = (result.judge ?? []).find((item) => item.route === route.label);
    (route.books ?? []).forEach((book, index) => {
      const judged = judge?.books?.[index] ?? {};
      const { total, row } = makeRow(result, route, book, index, judged);
      rows.push(row);
      // 低分或真实性没把握的书，单独汇总给人工重点看
      if (total <= 4 || judged.real === 0) focusRows.push(row);
    });
  }
}

const outDir = path.join(root, "tools", "eval-review");
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const toCsv = (items) =>
  `\uFEFF${[header, ...items].map((row) => row.map(escape).join(",")).join("\r\n")}`;

const fullFile = path.join(outDir, `${stamp}.csv`);
const focusFile = path.join(outDir, `${stamp}-focus.csv`);
fs.writeFileSync(fullFile, toCsv(rows), "utf8");
fs.writeFileSync(focusFile, toCsv(focusRows), "utf8");

console.log(`来源：${path.relative(root, source)}（${results.length} 个主题）`);
console.log(`全量：${path.relative(root, fullFile)}（${rows.length} 行）`);
console.log(`重点复核：${path.relative(root, focusFile)}（${focusRows.length} 行）`);
console.log("重点复核表只保留 judge 低分或真实性没把握的书；每行带 route 问题、judge 说明与豆瓣查书链接。");
