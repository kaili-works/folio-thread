import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Locale } from "@/i18n/locale";

// 只保留体验版用到的正式版术语（文案与主线 zh.ts / en.ts 一致），
// 不再把正式版整份词典打进首屏——两份词典约 65 KB。
interface Terms {
  brandAlt: string;
  navThemes: string;
  switchLanguage: string;
  themesKicker: string;
  themesTitle: string;
  loadingThemes: string;
}

const terms: Record<Locale, Terms> = {
  zh: {
    brandAlt: "页脉研读",
    navThemes: "主题与清单",
    switchLanguage: "切换语言",
    themesKicker: "主题与清单",
    themesTitle: "主题与阅读清单",
    loadingThemes: "正在读取主题…",
  },
  en: {
    brandAlt: "",
    navThemes: "Themes & lists",
    switchLanguage: "Switch language",
    themesKicker: "Themes & lists",
    themesTitle: "Themes & lists",
    loadingThemes: "Loading themes…",
  },
};

export interface DemoCopy {
  badge: string;
  langLabel: string;
  heroKicker: string;
  heroTitle: string;
  heroBody: string;
  ctaBrowse: string;
  features: { title: string; body: string }[];
  themesBody: string;
  themesEmptyTitle: string;
  themesEmptyBody: string;
  emKindField: string;
  emKindSkill: string;
  emKindQuestion: string;
  emKindHistory: string;
  emKindResonance: string;
  emKindGenre: string;
  emKindCustom: string;
  emOpenMap: string;
  emRouteCount: (n: number) => string;
  emTensionCount: (n: number) => string;
  emTensionsLabel: string;
  emRoutesLabel: string;
  emAnswering: string;
  emAudience: string;
  emRouteBooks: string;
  emSavePicked: (n: number) => string;
  emSaving: string;
  emChangeMap: string;
  emPickHelp: string;
  createStepTheme: string;
  createStepPath: string;
  createStepGenerate: string;
  createNextPath: string;
  createNextGenerate: string;
  createBack: string;
  createPathTitle: string;
  createPathHint: (n: number) => string;
  createPickedCount: (n: number) => string;
  createBooksLabel: string;
  createPickFirst: string;
  extendKicker: string;
  extendTitle: string;
  extendBody: string;
  extendAddPicked: (n: number) => string;
  extendAdding: string;
  extendSwap: string;
  extendSwapping: string;
  swapBook: string;
  swappingBook: string;
  createMapGenerated: (title: string) => string;
  createMapGenerating: string;
  createMapFailed: string;
  createMapRetry: string;
  createPathLabel: string;
  createGenerateTitle: string;
  createGenerate: string;
  bookCount: (n: number) => string;
  budget: (n: number) => string;
  viewList: string;
  back: string;
  priority: string;
  active: string;
  needsEpub: string;
  minutes: (n: number) => string;
  reasonLabel: string;
  footer: string;
  presetNote: string;
  navLibrary: string;
  navToday: string;
  navStats: string;
  navNotes: string;
  navMarket: string;
  navGuide: string;
  // 手机底栏的短标签
  tabMarket: string;
  tabNewTheme: string;
  tabToday: string;
  tabLibrary: string;
  tabStats: string;
  guideKicker: string;
  guideAria: string;
  guideClose: string;
  guideStartTitle: string;
  guideStartLead: string;
  guidePrev: string;
  guideReaderTab: string;
  guideFinish: string;
  guideSteps: { title: string; text: string }[];
  guideReaderTitle: string;
  guideReaderLead: string;
  guideReaderTips: { label: string; text: string }[];
  guideDiffTab: string;
  guideDiffTitle: string;
  guideDiffLead: string;
  guideDiffItems: { label: string; text: string }[];
  guideDiffCta: string;
  marketKicker: string;
  marketTitle: string;
  marketBody: string;
  todayKicker: string;
  todayTitle: string;
  todayBody: string;
  todayEmptyTitle: string;
  todayEmptyBody: string;
  todayBudget: (n: number) => string;
  todayEstimated: (n: number) => string;
  todayTotal: (n: number) => string;
  markDone: string;
  readChapter: string;
  bindLabel: string;
  unbound: string;
  bindHint: string;
  goLibrary: string;
  startReading: string;
  createNameLabel: string;
  createNamePlaceholder: string;
  createDescLabel: string;
  createDescPlaceholder: string;
  createHelp: string;
  myThemes: (n: number) => string;
  railMeta: (books: number, done: number, budget: number) => string;
  currentList: string;
  statList: string;
  statUploaded: string;
  statPending: string;
  statBudget: string;
  unitMinutes: string;
  save: string;
  todayPackRule: string;
  readingPath: string;
  uploaded: string;
  manage: string;
  manageClose: string;
  setPriority: string;
  unsetPriority: string;
  shelve: string;
  restore: string;
  deleteTheme: string;
  confirmDeleteTheme: string;
  lock: string;
  unlock: string;
  locked: string;
  deleteItem: string;
  confirmDeleteItem: string;
  regenerate: string;
  regenerating: string;
  statsKicker: string;
  statsTitle: string;
  statsEmptyTitle: string;
  statsEmptyBody: string;
  statsRead: (read: number, total: number) => string;
  statsWords: (words: number) => string;
  statThemes: string;
  statItems: string;
  statBound: string;
  statNotes: string;
  statsListKicker: string;
  statsListHint: string;
  notesPageKicker: string;
  notesPageTitle: string;
  notesPageBody: string;
  notesEmptyTitle: string;
  notesEmptyBody: string;
  notesCount: (n: number) => string;
  notesMeta: (chapter: number, date: string) => string;
  readerDone: string;
  readerDoneUndo: string;
  navSettings: string;
  settingsKicker: string;
  settingsTitle: string;
  settingsBody: string;
  providerLabel: string;
  keyLabel: string;
  keyPlaceholder: string;
  keyNotice: string;
  keyClear: string;
  modelLabel: string;
  testConnection: string;
  testing: string;
  testOk: string;
  testFailKey: string;
  testFailNetwork: string;
  saveSettings: string;
  saved: string;
  aiSettings: string;
  replaceItem: string;
  genPoints: string;
  pointsPending: string;
  aiNeedKey: string;
  aiError: string;
  translateChapter: string;
  showOriginal: string;
  translating: (done: number, total: number) => string;
  translateNeedKey: string;
  listen: string;
  listenPause: string;
  listenResume: string;
  ttsUnsupported: string;
  notesTitle: string;
  notesHint: string;
  notePlaceholder: string;
  saveNote: string;
  deleteNote: string;
  noNotes: string;
  libraryKicker: string;
  libraryTitle: string;
  libraryBody: string;
  uploadCta: string;
  uploadHint: string;
  uploadLimit: string;
  sampleCta: string;
  importing: string;
  emptyTitle: string;
  emptyBody: string;
  chapters: (n: number) => string;
  words: (n: number) => string;
  openBook: string;
  deleteBook: string;
  confirmDelete: string;
  readerBack: string;
  readerBackToday: string;
  readerToc: string;
  readerPrev: string;
  readerNext: string;
  readerFontSmaller: string;
  readerFontLarger: string;
  readerTheme: string;
  readerLight: string;
  readerDark: string;
  readerChapter: (i: number, n: number) => string;
  readerHint: string;
  errTooLarge: string;
  errNotEpub: string;
  errParse: string;
  errStorage: string;
  errGeneric: string;
  errMissing: string;
}

const demoCopy: Record<Locale, DemoCopy> = {
  zh: {
    badge: "体验版",
    langLabel: "English",
    heroKicker: "跨领域系统阅读",
    heroTitle: "一个主题，每天读一点。",
    heroBody:
      "把想问的问题写成一个主题，先得到一张阅读地图；从路线里挑书组成书单，每天按预算读几章，进度与笔记留在同一个地方。",
    ctaBrowse: "新建主题",
    features: [
      { title: "先看地图，再定书单", body: "不是零散推荐，而是先给几条读法，再由你挑成一份能按顺序读的书单。" },
      { title: "今日份额", body: "按每日预算把书切成今天这一份，读完再重算。" },
      { title: "本地阅读", body: "体验版在浏览器里解析 EPUB，数据只留在本机。" },
    ],
    themesBody: "写下主题后会先生成阅读地图；从路线里挑书，再生成清单。",
    themesEmptyTitle: "还没有主题",
    themesEmptyBody:
      "在上面写下想研究的主题，系统会优先生成一张阅读地图，再从中挑书生成清单。也可以先去「灵感地图」看看示例。",
    emKindField: "进入陌生领域",
    emKindSkill: "学习技能或工具",
    emKindQuestion: "回答具体问题",
    emKindHistory: "回顾历史重要时刻",
    emKindResonance: "探求情感共鸣和共同经验",
    emKindGenre: "聚焦一个特定类型",
    emKindCustom: "定制地图",
    emOpenMap: "打开地图",
    emRouteCount: (n) => `${n} 条路线`,
    emTensionCount: (n) => `${n} 个研究问题`,
    emTensionsLabel: "当前热点",
    emRoutesLabel: "可走的路线",
    emAnswering: "在回答什么",
    emAudience: "适合谁",
    emRouteBooks: "这条路线会读到的书",
    emSavePicked: (n) => `用选中的 ${n} 本新建书单`,
    emSaving: "创建中…",
    emChangeMap: "返回灵感地图",
    emPickHelp: "勾选想放进新书单的书；之后还可以从其他路线继续补充。",
    createStepTheme: "新建主题",
    createStepPath: "阅读地图",
    createStepGenerate: "生成清单",
    createNextPath: "下一步：生成阅读地图",
    createNextGenerate: "下一步：生成清单",
    createBack: "上一步",
    createPathTitle: "为这个主题生成阅读地图",
    createPathHint: (n) =>
      `从 ${n} 条路线里挑想读的书，可以跨路线多选，生成清单后还可随时对书目进行调整，未选中书也可后续再加入。`,
    createPickedCount: (n) => `已选 ${n} 本`,
    createBooksLabel: "已选书籍",
    createPickFirst: "请先从地图里挑选至少一本书。",
    extendKicker: "继续延伸",
    extendTitle: "还可以这样读",
    extendBody: "每条路线里还可以挑几本加进清单；不要求按顺序。",
    extendAddPicked: (n) => `把选中的 ${n} 本加入清单`,
    extendAdding: "正在加入…",
    extendSwap: "换新",
    extendSwapping: "正在换新…",
    swapBook: "换这本",
    swappingBook: "正在换…",
    createMapGenerated: (title) => `为「${title}」生成了一张阅读地图`,
    createMapGenerating: "正在为这个主题生成阅读地图…",
    createMapFailed: "阅读地图生成失败，可以重试。",
    createMapRetry: "重新生成地图",
    createPathLabel: "阅读地图",
    createGenerateTitle: "确认后生成清单",
    createGenerate: "生成清单",
    bookCount: (n) => `${n} 本`,
    budget: (n) => `每日 ${n} 分钟`,
    viewList: "查看书单",
    back: "返回主题",
    priority: "优先",
    active: "在读",
    needsEpub: "待补充",
    minutes: (n) => `约 ${n} 分钟`,
    reasonLabel: "推荐理由",
    footer: "体验版：数据只存在本机浏览器，清除站点数据或换设备都会丢失。",
    presetNote: "体验版包含示例阅读地图；所有数据只保存在本机浏览器。",
    navLibrary: "书库",
    navToday: "今日阅读",
    navStats: "统计",
    navNotes: "笔记",
    navMarket: "灵感地图",
    navGuide: "指南",
    tabMarket: "灵感",
    tabNewTheme: "新建",
    tabToday: "今日",
    tabLibrary: "书库",
    tabStats: "统计",
    guideKicker: "Guide · 操作指南",
    guideAria: "操作指南",
    guideClose: "关闭操作指南",
    guideStartTitle: "四步开始今天的阅读",
    guideStartLead:
      "先建主题、看地图，再从路线里挑书；不用先想清楚整个书单，也不用先读完整本书。",
    guidePrev: "上一步",
    guideReaderTab: "阅读器功能 →",
    guideFinish: "知道了",
    guideSteps: [
      {
        title: "新建主题，生成阅读地图",
        text: "在「主题与清单」填好主题名称和一句话描述，点「下一步」。系统会生成 3–4 条路线，每条路线回答一个问题，并给出 3 本书。",
      },
      {
        title: "从路线里挑书，生成清单",
        text: "路线下的标签说明它要覆盖什么；可以跨路线勾选想读的书，点「换这本」只替换单本。选好后点「生成清单」。没有方向时，先看「灵感地图」。",
      },
      {
        title: "上传书并匹配",
        text: "根据清单里的书到「书库」上传 EPUB，系统会同时用中文书名和原文书名自动匹配；对不上时，也可以在清单里用「绑定本地书」手动选择。",
      },
      {
        title: "打开今日阅读包，开始阅读",
        text: "打开「今日」会自动生成今日份额，按每日预算读这一小份即可。",
      },
    ],
    guideReaderTitle: "阅读器使用小贴士",
    guideReaderLead:
      "这几步走完之后，日常阅读都在阅读器里完成：默认停在今日份额，翻译、听书、进度和笔记随读随记。",
    guideReaderTips: [
      {
        label: "今日份额",
        text: "打开阅读器默认停在今日份额，读完点底部「完成本章」就会计入今日进度。",
      },
      {
        label: "整章自动翻译",
        text: "配置自己的 AI Key 后，可把非中文书籍整章翻译为中文，并随时切回原文。",
      },
      {
        label: "听书",
        text: "用浏览器内置语音朗读当前章节，可随时暂停与继续。",
      },
      {
        label: "段落笔记",
        text: "点击正文段落即可写批注；笔记汇总在「笔记」页。",
      },
    ],
    guideDiffTab: "正式版差异 →",
    guideDiffTitle: "长期读，用正式版",
    guideDiffLead:
      "体验版是浏览器预览；需要账号、同步和完整推荐时，自部署正式版。",
    guideDiffItems: [
      {
        label: "账号与多设备同步",
        text: "正式版用邮箱登录，主题、书单、笔记和进度存在自己的 Supabase，换设备也能继续。",
      },
      {
        label: "微信读书与服务端听书",
        text: "正式版可选微信读书链接，并支持云端音色；体验版只有浏览器语音。",
      },
      {
        label: "更完整的推荐",
        text: "正式版从 10–12 本全局候选里选书，每路 2–3 本，自动去重、重新规划并附延伸阅读；也能用「极简书单」一步出书单。",
      },
      {
        label: "复盘、离线与书库",
        text: "正式版有阅读时长、领域复盘、PWA 离线，单书上传也不限 20 MB。",
      },
    ],
    guideDiffCta: "查看正式版部署说明 →",
    marketKicker: "灵感地图",
    marketTitle: "阅读地图示例",
    marketBody: "6 张示例地图：给每种阅读需求提供不同的路线。",
    todayKicker: "今日阅读包",
    todayTitle: "今天读这些",
    todayBody: "按每日预算从清单里切出今天这一份；勾掉一章，会自动补上下一章。",
    todayEmptyTitle: "今天还没有可读的书",
    todayEmptyBody: "先到主题页把清单里的书绑定本地 EPUB，再回来生成今日份额。",
    todayBudget: (n) => `今日预算 ${n} 分钟`,
    todayEstimated: (n) => `约 ${n} 分钟`,
    todayTotal: (n) => `今日合计约 ${n} 分钟`,
    markDone: "标记完成",
    readChapter: "阅读",
    bindLabel: "绑定本地书",
    unbound: "未绑定",
    bindHint: "先在书库上传 EPUB，再回到这里绑定",
    goLibrary: "去书库",
    startReading: "开始阅读",
    createNameLabel: "主题名称",
    createNamePlaceholder: "例如：城市社会学",
    createDescLabel: "一句话描述",
    createDescPlaceholder: "例如：零基础入门，想理解城市如何运转",
    createHelp: "写清主题，系统会生成一张阅读地图；从路线里挑想读的书，再生成清单。",
    myThemes: (n) => `我的主题 · ${n}`,
    railMeta: (books, done, budget) => `${books} 本 · 已导入 ${done} · 每日 ${budget} 分钟`,
    currentList: "当前清单",
    statList: "清单",
    statUploaded: "已导入",
    statPending: "待补充",
    statBudget: "每日预算",
    unitMinutes: "分钟",
    save: "保存",
    todayPackRule: "今日份额按每日预算从清单里切出，优先主题优先，搁置不参与。",
    readingPath: "阅读顺序",
    uploaded: "已导入",
    manage: "管理",
    manageClose: "收起",
    setPriority: "设为优先",
    unsetPriority: "取消优先",
    shelve: "搁置",
    restore: "取消搁置",
    deleteTheme: "删除主题",
    confirmDeleteTheme: "再点一次确认删除",
    lock: "锁定",
    unlock: "取消锁定",
    locked: "已锁定",
    deleteItem: "删除这本书",
    confirmDeleteItem: "再点一次确认删除",
    regenerate: "重新生成清单",
    regenerating: "生成中…",
    statsKicker: "统计",
    statsTitle: "阅读统计",
    statsEmptyTitle: "还没有可统计的数据",
    statsEmptyBody: "先建一个主题、绑定一本 EPUB 并读几章，再回来看统计。",
    statsRead: (read, total) => `已读 ${read} / ${total} 章`,
    statsWords: (words) => `${words.toLocaleString()} 字已读`,
    statThemes: "主题",
    statItems: "书单",
    statBound: "已导入",
    statNotes: "笔记",
    statsListKicker: "清单完成率",
    statsListHint: "已读章节 / 可读章节",
    notesPageKicker: "笔记",
    notesPageTitle: "我的笔记",
    notesPageBody: "按书分组的本地笔记；点击回到原段落。",
    notesEmptyTitle: "还没有笔记",
    notesEmptyBody: "在阅读器里点击段落即可写笔记。",
    notesCount: (n) => `${n} 条笔记`,
    notesMeta: (chapter, date) => `第 ${chapter} 章 · ${date}`,
    readerDone: "完成本章",
    readerDoneUndo: "已完成，点击撤销",
    navSettings: "AI 设置",
    settingsKicker: "AI 设置",
    settingsTitle: "接入你自己的模型",
    settingsBody:
      "体验版不内置 key。填入自己的 DeepSeek 或 OpenAI 兼容 key，才能换书、重写理由和翻译。",
    providerLabel: "服务商",
    keyLabel: "API Key",
    keyPlaceholder: "sk-…",
    keyNotice:
      "Key 只保存在当前标签页的 sessionStorage，关闭标签页即失效，不写磁盘、不上传。",
    keyClear: "清除 key",
    modelLabel: "模型",
    testConnection: "测试连接",
    testing: "测试中…",
    testOk: "连接成功",
    testFailKey: "Key 无效或没有权限",
    testFailNetwork: "网络不通，或被跨域策略拦截",
    saveSettings: "保存",
    saved: "已保存",
    aiSettings: "AI 设置",
    replaceItem: "换一本",
    genPoints: "生成知识点",
    pointsPending: "知识点待生成",
    aiNeedKey: "需要先配置 AI Key",
    aiError: "AI 调用失败，请检查 key、网络或模型名",
    translateChapter: "翻译本章",
    showOriginal: "看原文",
    translating: (done, total) => `翻译中 ${done}/${total}`,
    translateNeedKey: "翻译需要先配置 AI Key",
    listen: "听书",
    listenPause: "暂停",
    listenResume: "继续",
    ttsUnsupported: "当前浏览器不支持语音朗读",
    notesTitle: "笔记",
    notesHint: "点击正文段落，再写笔记",
    notePlaceholder: "写点想法…",
    saveNote: "保存笔记",
    deleteNote: "删除笔记",
    noNotes: "本章还没有笔记",
    libraryKicker: "本地书库",
    libraryTitle: "你的书",
    libraryBody: "上传 EPUB 后，正文在浏览器里解析并保存在本机，不会上传到任何服务器。",
    uploadCta: "上传 EPUB",
    uploadHint: "选择 .epub 文件，单本不超过 20 MB",
    uploadLimit: "20 MB",
    sampleCta: "加载示例书",
    importing: "正在解析…",
    emptyTitle: "书架还是空的",
    emptyBody: "上传一本 EPUB，或者先加载示例书看看阅读器。",
    chapters: (n) => `${n} 章`,
    words: (n) => `${n.toLocaleString()} 字`,
    openBook: "打开",
    deleteBook: "删除",
    confirmDelete: "再次点击确认删除",
    readerBack: "返回书库",
    readerBackToday: "← 今日阅读包",
    readerToc: "目录",
    readerPrev: "上一章",
    readerNext: "下一章",
    readerFontSmaller: "减小字号",
    readerFontLarger: "增大字号",
    readerTheme: "切换亮色 / 深色",
    readerLight: "亮色",
    readerDark: "深色",
    readerChapter: (i, n) => `第 ${i} / ${n} 章`,
    readerHint: "← → 翻章",
    errTooLarge: "文件太大，请选择 20 MB 以内的 EPUB。",
    errNotEpub: "这不是 EPUB 文件（扩展名应为 .epub）。",
    errParse: "解析失败：文件可能已损坏或不是标准 EPUB。",
    errStorage: "本地存储失败：浏览器空间可能已满，删除几本书后再试。",
    errGeneric: "操作失败，请重试。",
    errMissing: "找不到这本书，可能已被删除。",
  },
  en: {
    badge: "Demo",
    langLabel: "中文",
    heroKicker: "Systematic reading across fields",
    heroTitle: "One theme. A little reading every day.",
    heroBody:
      "Turn a question into a theme and get a reading map; pick books from its routes into a list. Read a portion a day, and keep progress and notes in one place.",
    ctaBrowse: "Create a theme",
    features: [
      { title: "Map first, then the list", body: "Not scattered recommendations: routes first, then a sequence you choose and can follow." },
      { title: "Today's portion", body: "Sized to your daily budget, recalculated as you finish." },
      { title: "Local reading", body: "The demo parses EPUB in your browser; data stays on this device." },
    ],
    themesBody: "Enter a theme to get a reading map; pick books from the routes, then generate the list.",
    themesEmptyTitle: "No themes yet",
    themesEmptyBody:
      "Enter a theme above and a reading map is generated first. Then pick books from the routes to build the list. You can also browse the inspiration maps for examples.",
    emKindField: "Entering an unfamiliar field",
    emKindSkill: "Learning a skill or tool",
    emKindQuestion: "Answering a specific question",
    emKindHistory: "Revisiting a historical moment",
    emKindResonance: "Seeking emotional resonance and shared experience",
    emKindGenre: "Focusing on a specific genre",
    emKindCustom: "Custom map",
    emOpenMap: "Open map",
    emRouteCount: (n) => (n === 1 ? "1 route" : `${n} routes`),
    emTensionCount: (n) => (n === 1 ? "1 research question" : `${n} research questions`),
    emTensionsLabel: "Current topics",
    emRoutesLabel: "Routes you can take",
    emAnswering: "What it answers",
    emAudience: "Who it suits",
    emRouteBooks: "Books on this route",
    emSavePicked: (n) => `Create a list with ${n} selected ${n === 1 ? "book" : "books"}`,
    emSaving: "Creating…",
    emChangeMap: "Back to inspiration maps",
    emPickHelp:
      "Check the books you want in the new list; you can add more from other routes later.",
    createStepTheme: "New theme",
    createStepPath: "Reading map",
    createStepGenerate: "Generate list",
    createNextPath: "Next: generate a reading map",
    createNextGenerate: "Next: generate the list",
    createBack: "Back",
    createPathTitle: "Generate a reading map for this theme",
    createPathHint: (n) =>
      `Pick books from the ${n} routes; you can mix routes. After the list is created you can still adjust it, and books you skip can be added later.`,
    createPickedCount: (n) => `${n} ${n === 1 ? "book" : "books"} selected`,
    createBooksLabel: "Selected books",
    createPickFirst: "Pick at least one book from the map first.",
    extendKicker: "Keep going",
    extendTitle: "Other ways into this theme",
    extendBody:
      "You can pick a few books from each route and add them to the list; order does not matter.",
    extendAddPicked: (n) => `Add ${n} selected ${n === 1 ? "book" : "books"}`,
    extendAdding: "Adding…",
    extendSwap: "Try other books",
    extendSwapping: "Finding new books…",
    swapBook: "Swap this book",
    swappingBook: "Swapping…",
    createMapGenerated: (title) => `Generated a reading map for “${title}”`,
    createMapGenerating: "Generating a reading map for this theme…",
    createMapFailed: "Could not generate the reading map. Try again.",
    createMapRetry: "Generate the reading map again",
    createPathLabel: "Reading map",
    createGenerateTitle: "Confirm and generate",
    createGenerate: "Generate the list",
    bookCount: (n) => (n === 1 ? "1 book" : `${n} books`),
    budget: (n) => `${n} min / day`,
    viewList: "View list",
    back: "Back to themes",
    priority: "Priority",
    active: "Reading",
    needsEpub: "Needs EPUB",
    minutes: (n) => `${n} min`,
    reasonLabel: "Why this book",
    footer: "Demo: everything stays in this browser. Clearing site data or switching devices loses it.",
    presetNote: "A demo with sample reading maps; all data stays in this browser.",
    navLibrary: "Library",
    navToday: "Today",
    navStats: "Stats",
    navNotes: "Notes",
    navMarket: "Inspiration maps",
    navGuide: "Guide",
    tabMarket: "Inspire",
    tabNewTheme: "New",
    tabToday: "Today",
    tabLibrary: "Library",
    tabStats: "Stats",
    guideKicker: "Guide · How it works",
    guideAria: "Guide",
    guideClose: "Close guide",
    guideStartTitle: "Four steps to start today's reading",
    guideStartLead:
      "Create a theme, look at the map, then pick books from its routes. You don't need a finished list before you begin.",
    guidePrev: "Back",
    guideReaderTab: "Reader features →",
    guideFinish: "Got it",
    guideSteps: [
      {
        title: "Create a theme and generate a reading map",
        text: "In Themes & lists, enter a name and a one-line description, then choose “Next”. You get 3–4 routes; each answers one question with 3 books.",
      },
      {
        title: "Pick books from the routes",
        text: "The tags under a route show what it must cover. Mix books across routes, or use “Swap this book” to replace just one. Then choose “Generate the list”. Short on ideas? Browse the inspiration maps first.",
      },
      {
        title: "Upload books and match",
        text: "Upload EPUBs to the Library; they are matched using both the translated title and the original title. If a title doesn't match, use “Link a local book” on the list item.",
      },
      {
        title: "Open today's reading and start",
        text: "Open Today — today's portion is generated automatically — and read that small share.",
      },
    ],
    guideReaderTitle: "Reader tips",
    guideReaderLead:
      "After these steps, everyday reading happens in the reader: it opens on today's portion, with translation, audio, progress and notes along the way.",
    guideReaderTips: [
      {
        label: "Today's portion",
        text: "The reader opens on today's share; tap “Finish this chapter” at the bottom to count it toward today's progress.",
      },
      {
        label: "Whole-chapter translation",
        text: "With your own AI key, chapters in other languages can be translated and you can switch back to the original anytime.",
      },
      {
        label: "Audio",
        text: "Read the current chapter aloud with your browser's built-in voices; pause and resume anytime.",
      },
      {
        label: "Paragraph notes",
        text: "Click a paragraph to write a note; notes are collected on the Notes page.",
      },
    ],
    guideDiffTab: "Full version →",
    guideDiffTitle: "Use the full version for daily reading",
    guideDiffLead:
      "A browser-only preview. Self-host the full version for accounts, sync and the complete pipeline.",
    guideDiffItems: [
      {
        label: "Accounts and multi-device sync",
        text: "Email sign-in; themes, book lists, notes and progress live in your own Supabase and follow you across devices.",
      },
      {
        label: "WeRead and server-side audio",
        text: "Optional WeRead links and cloud voices; the demo only has the browser voice.",
      },
      {
        label: "Full recommendation pipeline",
        text: "A 10–12 book global pool, 2–3 books per route, alias dedupe, auto-replan and further reading; Quick list is also available.",
      },
      {
        label: "Review, offline and library",
        text: "Reading time, domain review, an offline PWA, and no 20 MB per-book limit.",
      },
    ],
    guideDiffCta: "See the full-version setup →",
    marketKicker: "Inspiration maps",
    marketTitle: "Reading map examples",
    marketBody: "Six sample maps: a different route for each kind of reading need.",
    todayKicker: "Today's reading",
    todayTitle: "Today's portion",
    todayBody: "Sliced from your lists by the daily budget. Tick a chapter and the next one fills in.",
    todayEmptyTitle: "Nothing to read yet",
    todayEmptyBody: "Bind EPUBs to your list items first, then come back for today's portion.",
    todayBudget: (n) => `${n} min today`,
    todayEstimated: (n) => `≈ ${n} min`,
    todayTotal: (n) => `About ${n} min today`,
    markDone: "Mark done",
    readChapter: "Read",
    bindLabel: "Link a local book",
    unbound: "Not linked",
    bindHint: "Upload an EPUB in the library first, then link it here",
    goLibrary: "Go to library",
    startReading: "Start reading",
    createNameLabel: "Theme name",
    createNamePlaceholder: "e.g. Urban sociology",
    createDescLabel: "One-line description",
    createDescPlaceholder: "e.g. From scratch: how cities actually work",
    createHelp: "Describe the theme; a reading map is generated. Pick books from the routes, then generate the list.",
    myThemes: (n) => `My themes · ${n}`,
    railMeta: (books, done, budget) => `${books} books · ${done} linked · ${budget} min/day`,
    currentList: "Current list",
    statList: "Books",
    statUploaded: "Linked",
    statPending: "Needs EPUB",
    statBudget: "Daily budget",
    unitMinutes: "min",
    save: "Save",
    todayPackRule: "Today's portion is sliced from your lists by the daily budget; priority themes first, shelved ones excluded.",
    readingPath: "Reading order",
    uploaded: "Linked",
    manage: "Manage",
    manageClose: "Done",
    setPriority: "Set priority",
    unsetPriority: "Remove priority",
    shelve: "Shelve",
    restore: "Restore",
    deleteTheme: "Delete theme",
    confirmDeleteTheme: "Click again to delete",
    lock: "Lock",
    unlock: "Unlock",
    locked: "Locked",
    deleteItem: "Delete this book",
    confirmDeleteItem: "Click again to delete",
    regenerate: "Regenerate list",
    regenerating: "Generating…",
    statsKicker: "Stats",
    statsTitle: "Reading stats",
    statsEmptyTitle: "Nothing to measure yet",
    statsEmptyBody: "Create a theme, link an EPUB and read a few chapters first.",
    statsRead: (read, total) => `${read} of ${total} chapters read`,
    statsWords: (words) => `${words.toLocaleString()} words read`,
    statThemes: "Themes",
    statItems: "Books",
    statBound: "Linked",
    statNotes: "Notes",
    statsListKicker: "List completion",
    statsListHint: "Chapters read / readable chapters",
    notesPageKicker: "Notes",
    notesPageTitle: "My notes",
    notesPageBody: "Local notes grouped by book. Click one to jump back to the paragraph.",
    notesEmptyTitle: "No notes yet",
    notesEmptyBody: "Open the reader and click a paragraph to write one.",
    notesCount: (n) => (n === 1 ? "1 note" : `${n} notes`),
    notesMeta: (chapter, date) => `Chapter ${chapter} · ${date}`,
    readerDone: "Finish this chapter",
    readerDoneUndo: "Finished · click to undo",
    navSettings: "AI settings",
    settingsKicker: "AI settings",
    settingsTitle: "Connect your own model",
    settingsBody:
      "The demo ships without a key. Add your own DeepSeek or OpenAI-compatible key to replace books, rewrite reasons and translate.",
    providerLabel: "Provider",
    keyLabel: "API Key",
    keyPlaceholder: "sk-…",
    keyNotice:
      "The key stays in this tab's sessionStorage only. It is never written to disk or uploaded, and it disappears when you close the tab.",
    keyClear: "Clear key",
    modelLabel: "Model",
    testConnection: "Test connection",
    testing: "Testing…",
    testOk: "Connected",
    testFailKey: "Key is invalid or lacks permission",
    testFailNetwork: "Network unreachable, or blocked by CORS",
    saveSettings: "Save",
    saved: "Saved",
    aiSettings: "AI settings",
    replaceItem: "Replace",
    genPoints: "Generate key ideas",
    pointsPending: "No key ideas yet",
    aiNeedKey: "Add an AI key first",
    aiError: "AI call failed. Check the key, network or model name.",
    translateChapter: "Translate chapter",
    showOriginal: "Show original",
    translating: (done, total) => `Translating ${done}/${total}`,
    translateNeedKey: "Translation needs an AI key",
    listen: "Listen",
    listenPause: "Pause",
    listenResume: "Resume",
    ttsUnsupported: "This browser has no speech synthesis",
    notesTitle: "Notes",
    notesHint: "Click a paragraph, then write a note",
    notePlaceholder: "Your thoughts…",
    saveNote: "Save note",
    deleteNote: "Delete note",
    noNotes: "No notes in this chapter yet",
    libraryKicker: "Local library",
    libraryTitle: "Your books",
    libraryBody: "EPUBs are parsed in your browser and stored on this device; nothing is uploaded.",
    uploadCta: "Upload EPUB",
    uploadHint: "Choose an .epub file, up to 20 MB",
    uploadLimit: "20 MB",
    sampleCta: "Load the sample book",
    importing: "Parsing…",
    emptyTitle: "Your shelf is empty",
    emptyBody: "Upload an EPUB, or load the sample book to see the reader.",
    chapters: (n) => (n === 1 ? "1 chapter" : `${n} chapters`),
    words: (n) => `${n.toLocaleString()} words`,
    openBook: "Open",
    deleteBook: "Delete",
    confirmDelete: "Click again to delete",
    readerBack: "Back to library",
    readerBackToday: "← Today's reading",
    readerToc: "Contents",
    readerPrev: "Previous chapter",
    readerNext: "Next chapter",
    readerFontSmaller: "Smaller text",
    readerFontLarger: "Larger text",
    readerTheme: "Toggle light / dark",
    readerLight: "Light",
    readerDark: "Dark",
    readerChapter: (i, n) => `Chapter ${i} of ${n}`,
    readerHint: "← → to turn chapters",
    errTooLarge: "That file is too large. Choose an EPUB under 20 MB.",
    errNotEpub: "This is not an EPUB file (it should end in .epub).",
    errParse: "Could not parse it: the file may be damaged or not a standard EPUB.",
    errStorage: "Could not save locally: browser storage may be full. Delete a book and retry.",
    errGeneric: "Something went wrong. Please try again.",
    errMissing: "Book not found. It may have been deleted.",
  },
};

interface DemoI18nValue {
  locale: Locale;
  t: Terms;
  d: DemoCopy;
  setLocale: (next: Locale) => void;
}

const DemoI18nContext = createContext<DemoI18nValue | null>(null);

const LOCALE_KEY = "ft_demo_locale";

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved === "zh" || saved === "en") return saved;
  } catch {
    // 隐私模式下读不到，走下面的默认值
  }
  // 默认英文（演示站面向国际访问者）；切换过语言则按上面的本地选择
  return "en";
}

export function DemoI18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale === "en" ? "en" : "zh-CN";
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // 写入失败只影响下次默认语言
    }
  }, []);

  const value = useMemo<DemoI18nValue>(
    () => ({
      locale,
      t: terms[locale],
      d: demoCopy[locale],
      setLocale,
    }),
    [locale, setLocale],
  );

  return <DemoI18nContext.Provider value={value}>{children}</DemoI18nContext.Provider>;
}

export function useDemoI18n(): DemoI18nValue {
  const value = useContext(DemoI18nContext);
  if (!value) throw new Error("useDemoI18n 必须在 DemoI18nProvider 内使用");
  return value;
}
