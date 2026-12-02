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
  marketKicker: string;
  marketTitle: string;
  marketBody: string;
  marketPreview: string;
  marketBooks: (n: number) => string;
  marketCopy: string;
  marketSample: string;
  marketListOnly: string;
  marketNote: string;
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
  create: string;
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
  aiWorking: string;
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
      "把想问的问题写成一个主题，得到一份由浅入深的书单；每天按预算读几章，进度与笔记留在同一个地方。",
    ctaBrowse: "看看预置主题",
    features: [
      { title: "有序书单", body: "不是零散推荐，而是能按顺序读下去的一条路径。" },
      { title: "今日份额", body: "按每日预算把书切成今天这一份，读完再重算。" },
      { title: "本地阅读", body: "体验版在浏览器里解析 EPUB，数据只留在本机。" },
    ],
    themesBody: "预置了三个不同领域的主题，先看版式与书单结构。",
    themesEmptyTitle: "还没有主题",
    themesEmptyBody:
      "在上面写下想研究的主题，配置 AI Key 后点「创建并生成书单」；也可以先去「书单市集」复制一份预置书单。",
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
    presetNote: "当前为预置示例数据，用于验证版式。",
    navLibrary: "书库",
    navToday: "今日阅读",
    navStats: "统计",
    navNotes: "笔记",
    navMarket: "书单市集",
    navGuide: "指南",
    tabMarket: "市集",
    tabNewTheme: "新建",
    tabToday: "今日",
    tabLibrary: "书库",
    tabStats: "统计",
    guideKicker: "Guide · 操作指南",
    guideAria: "操作指南",
    guideClose: "关闭操作指南",
    guideStartTitle: "三步开始今天的阅读",
    guideStartLead:
      "不用先建书单，也不用先读完全书。跟着顺序走一遍，就能形成每天固定的阅读节奏。",
    guidePrev: "上一步",
    guideReaderTab: "阅读器功能 →",
    guideFinish: "知道了",
    guideSteps: [
      {
        title: "创建主题并生成清单",
        text: "在「主题与清单」填好主题名称和一句话描述，点「创建并生成书单」；配置 AI Key 后，模型会推荐 5–6 本并由浅入深排好。没有灵感时，也可以先去「书单市集」复制一份预置清单。",
      },
      {
        title: "上传书并匹配",
        text: "根据清单里的书到「书库」上传 EPUB，系统会按书名自动匹配；书名对不上时，也可以在清单里用「绑定本地书」手动选择。",
      },
      {
        title: "打开今日阅读包，开始阅读",
        text: "打开「今日」会自动生成今日份额，按每日预算读这一小份即可。",
      },
    ],
    guideReaderTitle: "阅读器使用小贴士",
    guideReaderLead:
      "三步走完之后，日常阅读都在阅读器里完成：默认停在今日份额，翻译、听书、进度和笔记随读随记。",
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
    marketKicker: "书单市集",
    marketTitle: "书单市集",
    marketBody: "从预置书单开始：挑一个主题，直接复制到自己的清单。",
    marketPreview: "展开书单",
    marketBooks: (n) => `${n} 本`,
    marketCopy: "复制到我的主题",
    marketSample: "含样章",
    marketListOnly: "仅书单",
    marketNote: "标「仅书单」的主题不附带电子书，需要你自备 EPUB；「含样章」可在书库一键加载示例书。",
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
    createHelp: "写清主题后点「创建并生成书单」，AI 会给出 5–6 本由浅入深的书。",
    create: "创建并生成书单",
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
    readingPath: "阅读路径",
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
    aiWorking: "生成中…",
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
      "Turn a question into a theme and get an ordered reading list. Read a portion a day, and keep progress and notes in one place.",
    ctaBrowse: "Browse preset themes",
    features: [
      { title: "An ordered path", body: "Not scattered recommendations, but a sequence you can follow." },
      { title: "Today's portion", body: "Sized to your daily budget, recalculated as you finish." },
      { title: "Local reading", body: "The demo parses EPUB in your browser; data stays on this device." },
    ],
    themesBody: "Three preset themes from different fields, to show the layout and list structure.",
    themesEmptyTitle: "No themes yet",
    themesEmptyBody:
      "Write a topic above and generate a list with your AI key, or copy a preset list from the Book-list market.",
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
    presetNote: "Preset sample data, shown to check the layout.",
    navLibrary: "Library",
    navToday: "Today",
    navStats: "Stats",
    navNotes: "Notes",
    navMarket: "Book-list market",
    navGuide: "Guide",
    tabMarket: "Market",
    tabNewTheme: "New",
    tabToday: "Today",
    tabLibrary: "Library",
    tabStats: "Stats",
    guideKicker: "Guide · How it works",
    guideAria: "Guide",
    guideClose: "Close guide",
    guideStartTitle: "Three steps to start today's reading",
    guideStartLead:
      "You don't need a finished list or a finished book. Follow the sequence once and a daily reading rhythm forms.",
    guidePrev: "Back",
    guideReaderTab: "Reader features →",
    guideFinish: "Got it",
    guideSteps: [
      {
        title: "Create a theme and generate a list",
        text: "In Themes & lists, enter a name and a one-line description, then hit “Create and generate”. With an AI key, the model picks 5–6 books and orders them easiest first. Short on ideas? Copy a preset list from the Book-list market.",
      },
      {
        title: "Upload books and match",
        text: "Upload EPUBs to the Library; they are matched to your list by title automatically. If a title doesn't match, use “Link a local book” on the list item to pick it manually.",
      },
      {
        title: "Open today's reading and start",
        text: "Open Today — today's portion is generated automatically — and read that small share.",
      },
    ],
    guideReaderTitle: "Reader tips",
    guideReaderLead:
      "After these three steps, everyday reading happens in the reader: it opens on today's portion, with translation, audio, progress and notes along the way.",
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
    marketKicker: "Book-list market",
    marketTitle: "Book-list market",
    marketBody: "Start from a preset list: pick a theme and copy it into your own lists.",
    marketPreview: "Show the books",
    marketBooks: (n) => (n === 1 ? "1 book" : `${n} books`),
    marketCopy: "Copy to my themes",
    marketSample: "Sample included",
    marketListOnly: "List only",
    marketNote: "Lists marked “List only” do not include ebooks; bring your own EPUB. “Sample included” can be loaded from the library in one click.",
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
    createHelp: "Describe the theme and tap “Create and generate”. The AI returns 5–6 books, easiest first.",
    create: "Create and generate",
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
    readingPath: "Reading path",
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
    aiWorking: "Generating…",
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
