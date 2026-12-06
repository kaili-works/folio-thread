import fs from "node:fs";
import path from "node:path";
import {
  chat,
  generateEntryMap,
  parseJsonReply,
  type AiSettings,
  type GeneratedEntryMap,
  type MapBookSuggestion,
  type MapRouteSuggestion,
} from "../../src/lib/reading-map/map";

// 正式版阅读地图评测：直接调用 src/lib/reading-map 的提示词与编排。
// 运行：npm run eval（dry 模式：EVAL_DRY=1 npm run eval）
// 环境变量：
//   AI_API_KEY        必填，模型 key（不落盘）；未设置时回落到 .env 的 DEEPSEEK_API_KEY
//   EVAL_PROVIDER     deepseek（默认）/ openai
//   EVAL_MODEL        生成模型，默认 deepseek-flash（正式版默认）
//   EVAL_JUDGE_MODEL  judge 模型，默认同生成模型
//   EVAL_LIMIT        只跑前 N 个主题，默认全部
//   EVAL_LOCALE       生成语言 zh（默认）/ en
//   EVAL_REPEAT       每个主题重复跑几次，默认 1
//   EVAL_GROUNDING=0  跳过 Open Library 查证
//   EVAL_DRY=1        只校验评测集与配置，不调用模型

interface EvalTheme {
  id: string;
  name: string;
  nameEn?: string;
  description?: string;
  descriptionEn?: string;
  expectKind?: string | string[];
  note?: string;
}

interface RuleResult {
  violations: string[];
  warnings: string[];
}

interface JudgeBook {
  title?: string;
  themeFit?: number;
  routeFit?: number;
  distinct?: number;
  real?: number;
  reasonQuality?: number;
  note?: string;
}

interface JudgeReply {
  books?: JudgeBook[];
  covered?: number[];
  // 每条 mustCover 是否被三本书中的至少一本覆盖
  coveredConcepts?: boolean[];
  // 旧版返回：每条 mustCover 由哪本书覆盖（书序号 0-2），没有为 -1
  coverage?: number[];
}

interface JudgeRouteResult extends JudgeReply {
  route: string;
  mustCoverCount: number;
  error?: string;
}

interface GroundingResult {
  title: string;
  found: boolean | null;
}

interface ThemeRouteSnapshot {
  label: string;
  question?: string;
  audience?: string;
  mustCover: string[];
  slots: string[];
  books: {
    title?: string;
    titleOriginal?: string;
    author?: string;
    reason?: string;
    slot?: string;
    primary?: number;
    covers?: number[];
    reused?: boolean;
    fromPool?: boolean;
    filled?: boolean;
  }[];
}

interface ThemeResult {
  theme: EvalTheme;
  run?: number;
  kind?: string;
  routeCount?: number;
  partial?: boolean;
  error?: string;
  durationMs: number;
  rules?: RuleResult;
  judge: JudgeRouteResult[];
  grounding: GroundingResult[];
  routes?: ThemeRouteSnapshot[];
}

const root = process.env.EVAL_ROOT ?? process.cwd();
const key = (process.env.AI_API_KEY ?? process.env.DEEPSEEK_API_KEY ?? "").trim();
const provider: AiSettings["provider"] = process.env.EVAL_PROVIDER === "openai" ? "openai" : "deepseek";
const model = process.env.EVAL_MODEL || (provider === "openai" ? "gpt-4o-mini" : "deepseek-flash");
const judgeModel = process.env.EVAL_JUDGE_MODEL || model;
const limit = Number(process.env.EVAL_LIMIT ?? "0") || 0;
const onlyIds = (process.env.EVAL_IDS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const dry = process.env.EVAL_DRY === "1";
const groundingOn = process.env.EVAL_GROUNDING !== "0";
const locale: "zh" | "en" = process.env.EVAL_LOCALE === "en" ? "en" : "zh";
const repeat = Math.max(1, Number(process.env.EVAL_REPEAT ?? "1") || 1);

const settings: AiSettings = { provider, key, model };
const judgeSettings: AiSettings = { provider, key, model: judgeModel };

const TEMPLATE_KINDS = new Set(["field", "skill", "question", "history", "resonance", "genre"]);

function normalize(value?: string): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[《》〈〉「」『』（）()\[\]【】·:：,，.。!！?？'"“”‘’\-—_/\s]/g, "");
}

// 与生成侧 baseTitleKey 保持一致：去掉括号里的原文书名与冒号副标题。
function baseKey(value?: string): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const stripped = raw
    .replace(/[（(][^）)]*[）)]/g, "")
    .split(/[：:]/)[0]
    .trim();
  return normalize(stripped || raw);
}

// 一本书的中文名、原文名与各自别名都参与重复检测。
function titleKeys(book: { title?: string; titleOriginal?: string }): string[] {
  const keys = new Set<string>();
  for (const value of [book.title, book.titleOriginal]) {
    const raw = (value ?? "").trim();
    if (!raw) continue;
    const full = normalize(raw);
    const base = baseKey(raw);
    if (full) keys.add(full);
    if (base) keys.add(base);
  }
  return [...keys];
}

function loadThemes(): EvalTheme[] {
  const file = path.join(root, "tests", "eval", "themes.json");
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { themes?: EvalTheme[] };
  if (!Array.isArray(parsed.themes) || parsed.themes.length === 0) {
    throw new Error("themes.json 里没有 themes");
  }
  const selected = onlyIds.length
    ? parsed.themes.filter((theme) => onlyIds.includes(theme.id))
    : parsed.themes;
  return limit > 0 ? selected.slice(0, limit) : selected;
}

function checkMap(map: GeneratedEntryMap): RuleResult {
  const violations: string[] = [];
  const warnings: string[] = [];
  const kind = map.kind;
  if (!kind) {
    violations.push("缺少 kind");
  } else if (kind !== "custom" && !TEMPLATE_KINDS.has(kind)) {
    violations.push(`非法 kind：${kind}`);
  }

  const routes = map.routes ?? [];
  if (routes.length < 3 || routes.length > 4) {
    violations.push(`路线数 ${routes.length}，应为 3–4`);
  }
  if (map.partial) {
    warnings.push(`地图降级为 ${routes.length} 条路线（部分完成）`);
  }

  const titleUses = new Map<string, { count: number; name: string; reused: boolean }>();
  const authorUses = new Map<string, number>();

  routes.forEach((route, routeIndex) => {
    const label = route.label?.trim() || `第 ${routeIndex + 1} 条路线`;
    if (!route.question?.trim()) violations.push(`${label}：缺少 question`);
    if (!route.audience?.trim()) violations.push(`${label}：缺少 audience`);
    const mustCoverCount = (route.mustCover ?? []).length;
    if (mustCoverCount > 2) {
      warnings.push(`${label}：mustCover ${mustCoverCount} 条，轻量契约应为 0–2 条`);
    }
    if ((route.slots ?? []).length < 3) violations.push(`${label}：slots 少于 3 个`);

    const books = route.books ?? [];
    if (books.length < 2 || books.length > 3) {
      violations.push(`${label}：书目 ${books.length} 本，应为 2–3 本`);
    }
    if (books.length === 2) {
      warnings.push(`${label}：只有 2 本（宁缺毋滥或兜底）`);
    }

    const slotsUsed = new Set<string>();
    const primariesUsed = new Set<number>();
    books.forEach((book) => {
      const title = (book.title ?? "").trim();
      const original = (book.titleOriginal ?? "").trim();
      const author = (book.author ?? "").trim();
      const reason = (book.reason ?? "").trim();
      const slot = (book.slot ?? "").trim();
      if (!title) violations.push(`${label}：存在空书名`);
      if (!original) warnings.push(`${label}：《${title || "未命名"}》缺少 titleOriginal`);
      if (!author) warnings.push(`${label}：《${title || "未命名"}》缺少作者`);
      if (!reason) violations.push(`${label}：《${title || "未命名"}》缺少 reason`);
      // slot 只是软提示，缺了不再阻塞
      if (!slot) warnings.push(`${label}：《${title || "未命名"}》缺少 slot`);
      else slotsUsed.add(normalize(slot));
      if (
        typeof book.primary === "number" &&
        Number.isInteger(book.primary) &&
        book.primary >= 0 &&
        book.primary < (route.mustCover ?? []).length
      ) {
        primariesUsed.add(book.primary);
      }
      for (const key of titleKeys(book)) {
        const prev = titleUses.get(key);
        titleUses.set(key, {
          count: (prev?.count ?? 0) + 1,
          name: prev?.name ?? title,
          reused: (prev?.reused ?? false) || Boolean(book.reused),
        });
      }
      if (author) authorUses.set(normalize(author), (authorUses.get(normalize(author)) ?? 0) + 1);
    });

    const expectedPrimaries = Math.min(books.length, mustCoverCount);
    if (expectedPrimaries > 0 && primariesUsed.size < expectedPrimaries) {
      warnings.push(
        `${label}：主责概念只覆盖 ${primariesUsed.size}/${expectedPrimaries}（轻量契约下可选）`,
      );
    }

    const expectedSlots = Math.min(books.length, (route.slots ?? []).length);
    if (slotsUsed.size < expectedSlots) {
      warnings.push(`${label}：slot 只覆盖 ${slotsUsed.size}/${expectedSlots} 种，可能同质`);
    }
  });

  for (const { count, name, reused } of titleUses.values()) {
    if (count > 1) {
      if (reused) {
        warnings.push(`书名「${name}」受控复用 ${count} 条路线`);
      } else {
        violations.push(`书名「${name}」出现在 ${count} 条路线`);
      }
    }
  }
  for (const [author, count] of authorUses) {
    // 小众技能领域可用的权威作者很少，作者重复只告警，不阻塞
    if (count > 2) warnings.push(`作者「${author}」跨 ${count} 条路线重复`);
  }

  return { violations, warnings };
}

function judgeMessages(
  themeName: string,
  themeDescription: string,
  route: MapRouteSuggestion,
  siblings: string[],
) {
  const mustCover = route.mustCover ?? [];
  return [
    {
      role: "system" as const,
      content: "你是严格的阅读书单评审。只输出 JSON，不要解释。",
    },
    {
      role: "user" as const,
      content: [
        `主题：${themeName}`,
        themeDescription ? `主题说明：${themeDescription}` : "",
        `路线：${route.label ?? "（未命名）"}`,
        `这条路线在回答：${route.question ?? "（无）"}`,
        `适合谁：${route.audience ?? "（无）"}`,
        ...(mustCover.length > 0
          ? [
              "可参考的覆盖点（不是硬性清单）：",
              ...mustCover.map((item, index) => `${index}. ${item}`),
            ]
          : []),
        "这些书（按序号）：",
        ...(route.books ?? []).map(
          (book, index) =>
            `${index}. 《${book.title ?? ""}》 ${book.author ?? ""} —— ${book.reason ?? ""}`,
        ),
        ...(siblings.length > 0 ? ["其它路线（用于判断区分度）：", ...siblings] : []),
        "逐本打分：",
        "- themeFit 0-3：是否真正契合整个主题，而不只是这条路线；",
        "- routeFit 0-3：是否服务本路线的问题与可参考的覆盖点；",
        "- distinct 0-2：是否更像别的路线，或与同组其它书同质；",
        "- real 0-1：书名与作者是否真实存在，没把握给 0；",
        "- reasonQuality 0-2：理由是否具体、不空话、不复述简介。",
        ...(mustCover.length > 0
          ? [
              "再给出 coveredConcepts：对每条「可参考的覆盖点」按顺序填 true（这些书里至少有一本真正覆盖它）或 false；数组长度必须等于覆盖点的条数。",
            ]
          : ["coveredConcepts 直接返回空数组 []。"]),
        '只输出 JSON：{"books":[{"title":"","themeFit":0,"routeFit":0,"distinct":0,"real":0,"reasonQuality":0,"note":""}],"coveredConcepts":[]}',
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

async function judgeRoute(
  themeName: string,
  themeDescription: string,
  route: MapRouteSuggestion,
  siblings: string[],
): Promise<JudgeRouteResult> {
  const base: JudgeRouteResult = {
    route: route.label ?? "（未命名）",
    mustCoverCount: (route.mustCover ?? []).length,
  };
  const expected = (route.books ?? []).length;
  const expectedCoverage = (route.mustCover ?? []).length;
  let best: JudgeReply | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await chat(
        judgeSettings,
        judgeMessages(themeName, themeDescription, route, siblings),
        {
          temperature: 0,
          json: true,
          thinking: false,
        },
      );
      const parsed = parseJsonReply<JudgeReply>(raw);
      const bookCount = (parsed.books ?? []).length;
      const conceptCount = (parsed.coveredConcepts ?? []).length;
      if (
        !best ||
        bookCount > (best.books ?? []).length ||
        (bookCount === (best.books ?? []).length &&
          conceptCount === expectedCoverage &&
          (best.coveredConcepts ?? []).length !== expectedCoverage)
      ) {
        best = parsed;
      }
      if (bookCount >= expected && conceptCount === expectedCoverage) {
        break;
      }
    } catch (error) {
      if (attempt === 1 && !best) {
        return { ...base, error: error instanceof Error ? error.message : String(error) };
      }
    }
  }
  return {
    ...base,
    books: best?.books ?? [],
    covered: best?.covered ?? [],
    coveredConcepts: best?.coveredConcepts ?? [],
    coverage: best?.coverage ?? [],
  };
}

const groundingCache = new Map<string, boolean | null>();

async function lookupOpenLibrary(book: MapBookSuggestion): Promise<GroundingResult> {
  const title = (book.titleOriginal || book.title || "").trim();
  if (!title) return { title: "", found: null };
  const cacheKey = `${normalize(title)}\u0000${normalize(book.author)}`;
  if (groundingCache.has(cacheKey)) {
    return { title, found: groundingCache.get(cacheKey) ?? null };
  }
  const params = new URLSearchParams({ title, limit: "1" });
  if (book.author?.trim()) params.set("author", book.author.trim());
  let found: boolean | null = null;
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      const data = (await res.json()) as { docs?: unknown[] };
      found = Array.isArray(data.docs) && data.docs.length > 0;
    }
  } catch {
    found = null;
  }
  groundingCache.set(cacheKey, found);
  return { title, found };
}

async function mapLimit<T, R>(items: T[], limitCount: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limitCount, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

async function runTheme(theme: EvalTheme): Promise<ThemeResult> {
  const started = Date.now();
  const themeName = locale === "en" ? theme.nameEn ?? theme.name : theme.name;
  const themeDescription =
    locale === "en"
      ? theme.descriptionEn ?? theme.description ?? ""
      : theme.description ?? "";
  let map: GeneratedEntryMap | null = null;
  let error: string | undefined;
  try {
    map = await generateEntryMap(settings, locale, {
      name: themeName,
      description: themeDescription,
    });
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const durationMs = Date.now() - started;
  if (!map) {
    return { theme, error, durationMs, judge: [], grounding: [] };
  }

  const rules = checkMap(map);
  const routes = map.routes ?? [];
  const judge: JudgeRouteResult[] = [];
  for (const route of routes) {
    const siblings = routes
      .filter((item) => item !== route)
      .map(
        (item) =>
          `- ${item.label ?? "（未命名）"}：${(item.books ?? [])
            .map((book) => book.title)
            .filter(Boolean)
            .join("、")}`,
      );
    judge.push(await judgeRoute(themeName, themeDescription, route, siblings));
  }

  let grounding: GroundingResult[] = [];
  if (groundingOn) {
    const books = routes.flatMap((route) => route.books ?? []);
    const unique = new Map<string, MapBookSuggestion>();
    for (const book of books) {
      const k = `${normalize(book.titleOriginal || book.title)}\u0000${normalize(book.author)}`;
      if (!unique.has(k)) unique.set(k, book);
    }
    grounding = await mapLimit([...unique.values()], 4, lookupOpenLibrary);
  }

  return {
    theme,
    kind: map.kind,
    routeCount: routes.length,
    partial: map.partial,
    durationMs,
    rules,
    judge,
    grounding,
    routes: routes.map((route) => ({
      label: route.label ?? "",
      question: route.question ?? "",
      audience: route.audience ?? "",
      mustCover: route.mustCover ?? [],
      slots: route.slots ?? [],
      books: (route.books ?? []).map((book) => ({
        title: book.title,
        titleOriginal: book.titleOriginal,
        author: book.author,
        reason: book.reason,
        slot: book.slot,
        primary: book.primary,
        covers: book.covers ?? [],
        reused: book.reused,
        fromPool: book.fromPool,
        filled: book.filled,
      })),
    })),
  };
}

function scoreOf(book: JudgeBook): number {
  return (book.routeFit ?? 0) + (book.distinct ?? 0) + (book.real ?? 0) + (book.reasonQuality ?? 0);
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function std(values: number[]): number {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function summarize(results: ThemeResult[]) {
  const judgedBooks = results.flatMap((result) =>
    result.judge.flatMap((route) => route.books ?? []),
  );
  const themeFitScores = judgedBooks
    .map((book) => book.themeFit)
    .filter((value): value is number => typeof value === "number");
  const avgThemeFit = mean(themeFitScores);
  const themeFitPassRate = themeFitScores.length
    ? themeFitScores.filter((value) => value >= 2).length / themeFitScores.length
    : 0;
  const routeFitScores = judgedBooks
    .map((book) => book.routeFit)
    .filter((value): value is number => typeof value === "number");
  const avgRouteFit = mean(routeFitScores);
  const routeFitPassRate = routeFitScores.length
    ? routeFitScores.filter((value) => value >= 2).length / routeFitScores.length
    : 0;
  const routes = results.flatMap((result) => result.judge);
  const grounded = results.flatMap((result) => result.grounding).filter((item) => item.found !== null);
  const found = grounded.filter((item) => item.found).length;

  const runIds = [...new Set(results.map((result) => result.run ?? 1))].sort((a, b) => a - b);
  const allRoutes = results.flatMap((result) => result.routes ?? []);
  const allBooks = allRoutes.flatMap((route) => route.books ?? []);
  const uniqueBooks = new Set(
    allBooks
      .map((book) => baseKey(book.title) || baseKey(book.titleOriginal))
      .filter(Boolean),
  ).size;
  const twoBookRoutes = allRoutes.filter((route) => (route.books ?? []).length === 2).length;
  const threeBookRoutes = allRoutes.filter((route) => (route.books ?? []).length === 3).length;
  const reusedBooks = allBooks.filter((book) => book.reused).length;
  const partialMaps = results.filter((result) => result.partial).length;
  const strictUniqueMaps = results.filter((result) => {
    if (result.error || result.partial) return false;
    const seen = new Set<string>();
    for (const route of result.routes ?? []) {
      for (const book of route.books ?? []) {
        const keys = titleKeys(book);
        if (keys.some((key) => seen.has(key))) return false;
        keys.forEach((key) => seen.add(key));
      }
    }
    return true;
  }).length;
  const perRun = runIds.map((run) => {
    const items = results.filter((result) => (result.run ?? 1) === run);
    const books = items.flatMap((result) => result.judge.flatMap((route) => route.books ?? []));
    const runRoutes = items.flatMap((result) => result.judge);
    const covered = runRoutes.filter((route) => {
      if (route.mustCoverCount === 0) return true;
      const needed = Math.max(1, route.mustCoverCount);
      const flags = route.coveredConcepts ?? [];
      if (flags.length > 0) {
        return flags.length >= needed && flags.slice(0, needed).every(Boolean);
      }
      const coverage = route.coverage ?? [];
      if (coverage.length > 0) {
        return coverage.length >= needed && coverage.slice(0, needed).every((index) => index >= 0);
      }
      return (route.covered ?? []).length >= needed;
    }).length;
    return {
      bookPassRate: books.length ? books.filter((book) => scoreOf(book) >= 4).length / books.length : 0,
      mustCoverFullRate: runRoutes.length ? covered / runRoutes.length : 0,
      avgDurationMs: mean(items.map((result) => result.durationMs)),
    };
  });

  return {
    locale,
    repeat,
    themes: new Set(results.map((result) => result.theme.id)).size,
    runs: results.length,
    failures: results.filter((result) => result.error).length,
    violations: results.reduce((sum, result) => sum + (result.rules?.violations.length ?? 0), 0),
    warnings: results.reduce((sum, result) => sum + (result.rules?.warnings.length ?? 0), 0),
    books: judgedBooks.length,
    bookPassRate: mean(perRun.map((item) => item.bookPassRate)),
    bookPassRateStd: std(perRun.map((item) => item.bookPassRate)),
    routes: routes.length,
    mustCoverFullRate: mean(perRun.map((item) => item.mustCoverFullRate)),
    mustCoverFullRateStd: std(perRun.map((item) => item.mustCoverFullRate)),
    grounding: grounded.length ? found / grounded.length : null,
    avgThemeFit,
    themeFitPassRate,
    avgRouteFit,
    routeFitPassRate,
    avgDurationMs: Math.round(mean(perRun.map((item) => item.avgDurationMs))),
    avgDurationStd: Math.round(std(perRun.map((item) => item.avgDurationMs))),
    partialMaps,
    strictUniqueRate: results.length ? strictUniqueMaps / results.length : 0,
    twoBookRoutes,
    threeBookRoutes,
    avgBooksPerRoute: allRoutes.length ? allBooks.length / allRoutes.length : 0,
    uniqueBookRatio: allBooks.length ? uniqueBooks / allBooks.length : 0,
    reusedBooks,
  };
}

function percent(value: number | null): string {
  return value === null ? "n/a" : `${(value * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const themes = loadThemes();
  if (dry) {
    const kinds = new Map<string, number>();
    for (const theme of themes) {
      const expected = Array.isArray(theme.expectKind) ? theme.expectKind.join("/") : theme.expectKind ?? "any";
      kinds.set(expected, (kinds.get(expected) ?? 0) + 1);
    }
    console.log(`评测集：${themes.length} 个主题`);
    console.log([...kinds.entries()].map(([kind, count]) => `${kind}=${count}`).join("  "));
    console.log(`locale=${locale}  repeat=${repeat}`);
    return;
  }
  if (!key) {
    console.error(
      "缺少 AI_API_KEY。示例：\n  $env:AI_API_KEY=\"sk-...\"; npm run eval\n" +
        "也可以用 EVAL_LIMIT=3 先跑小样本。",
    );
    process.exit(1);
  }

  console.log(
    `开始评测：${themes.length} 个主题 × ${repeat} 次，locale=${locale}，provider=${provider}，model=${model}，judge=${judgeModel}`,
  );

  const results: ThemeResult[] = [];
  for (const theme of themes) {
    for (let runIndex = 1; runIndex <= repeat; runIndex += 1) {
      process.stdout.write(
        `- ${theme.id}${repeat > 1 ? ` #${runIndex}` : ""} ${theme.name} ... `,
      );
      const result = await runTheme(theme);
      result.run = runIndex;
      results.push(result);
      if (result.error) {
        console.log(`失败：${result.error}`);
      } else {
        const judged = result.judge.flatMap((route) => route.books ?? []);
        const pass = judged.filter((book) => scoreOf(book) >= 4).length;
        console.log(
          `kind=${result.kind} routes=${result.routeCount} 书 ${pass}/${judged.length} 通过，` +
            `${Math.round(result.durationMs / 1000)}s`,
        );
      }
    }
  }

  const summary = summarize(results);
  const dir = path.join(root, "tests", "eval", "results");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outfile = path.join(dir, `${stamp}-${locale}${repeat > 1 ? `-r${repeat}` : ""}.json`);
  fs.writeFileSync(
    outfile,
    JSON.stringify(
      {
        meta: {
          locale,
          repeat,
          provider,
          model,
          judgeModel,
          generatedAt: new Date().toISOString(),
        },
        summary,
        results,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log("\n汇总");
  console.log(
    `主题 ${summary.themes} 个，跑 ${summary.runs} 次（locale=${locale}，repeat=${repeat}），失败 ${summary.failures} 次`,
  );
  if (repeat > 1) {
    console.log(
      `书目通过率 ${percent(summary.bookPassRate)} ± ${(summary.bookPassRateStd * 100).toFixed(1)}pt（单本 ≥4/8）`,
    );
    console.log(
      `mustCover 全覆盖 ${percent(summary.mustCoverFullRate)} ± ${(summary.mustCoverFullRateStd * 100).toFixed(1)}pt`,
    );
  } else {
    console.log(`书目通过率 ${percent(summary.bookPassRate)}（单本 ≥4/8）`);
    console.log(`mustCover 全覆盖 ${percent(summary.mustCoverFullRate)}`);
  }
  const groundingAttempted = results.flatMap((result) => result.grounding).length;
  console.log(
    `主题契合 ${percent(summary.themeFitPassRate)}（themeFit ≥2/3，平均 ${summary.avgThemeFit.toFixed(1)}/3）`,
  );
  console.log(
    `路线契合 ${percent(summary.routeFitPassRate)}（routeFit ≥2/3，平均 ${summary.avgRouteFit.toFixed(1)}/3）`,
  );
  if (groundingAttempted === 0) {
    console.log("Open Library 查证：已跳过（EVAL_GROUNDING=0）");
  } else if (summary.grounding === null) {
    console.log("Open Library 查证：网络不可用，改用 judge 的 real 分");
  } else {
    console.log(`Open Library 命中 ${percent(summary.grounding)}`);
  }
  console.log(`规则违规 ${summary.violations} 条，警告 ${summary.warnings} 条`);
  console.log(
    `部分完成地图 ${summary.partialMaps} 张；严格唯一 ${percent(summary.strictUniqueRate)}`,
  );
  console.log(
    `2 本路线 ${summary.twoBookRoutes} 条 / 3 本路线 ${summary.threeBookRoutes} 条；` +
      `平均每路 ${summary.avgBooksPerRoute.toFixed(2)} 本；唯一书占比 ${percent(summary.uniqueBookRatio)}；` +
      `受控复用 ${summary.reusedBooks} 本`,
  );
  console.log(
    repeat > 1
      ? `平均生成耗时 ${(summary.avgDurationMs / 1000).toFixed(1)}s ± ${(summary.avgDurationStd / 1000).toFixed(1)}s`
      : `平均生成耗时 ${(summary.avgDurationMs / 1000).toFixed(1)}s`,
  );
  console.log(`结果：${path.relative(root, outfile)}`);
}

void main();
