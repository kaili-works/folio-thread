// 模板只在生成提示词时使用，保留中英双语；落库的地图快照是单语言。
export type Localized = { zh: string; en: string };

// 六类阅读地图模板：按用户意图划分，路线名和每段要问的问题是固定的，
// 具体主题只替换 question / audience / books。
// 示例地图和 AI 现生成的地图都套用同一套模板，路线才具备可迁移性。
//
// mustCover：这条路线必须覆盖的概念（书单要为它们服务，避免跑题）。
// slots：这条路线需要的三种书型，模型只能按书位填书，不能拿三本同质畅销书凑数。

export const MAP_TEMPLATE_KINDS = [
  "field",
  "skill",
  "question",
  "history",
  "resonance",
  "genre",
] as const;

export type MapTemplateKind = (typeof MAP_TEMPLATE_KINDS)[number];

export interface MapTemplateRoute {
  key: string;
  label: Localized;
  brief: Localized;
  mustCover: Localized[];
  slots: Localized[];
  // 这条路线不该收什么，用于压住同质化
  avoid?: Localized;
}

export interface MapTemplate {
  kind: MapTemplateKind;
  routes: MapTemplateRoute[];
}

export const MAP_TEMPLATES: Record<MapTemplateKind, MapTemplate> = {
  // 1. 进入一个陌生领域
  field: {
    kind: "field",
    routes: [
      {
        key: "overview",
        label: { zh: "全景", en: "Overview" },
        brief: {
          zh: "这个领域由哪几块组成，各自在解决什么？",
          en: "What are the parts of this field, and what does each solve?",
        },
        mustCover: [
          { zh: "这个领域的子领域如何划分", en: "How the field splits into subfields" },
          { zh: "每块各自解决什么问题", en: "What problem each part solves" },
          { zh: "领域内绕不开的基本术语", en: "The basic vocabulary you cannot avoid" },
        ],
        slots: [
          { zh: "总览式导论", en: "A survey-style introduction" },
          { zh: "结构框架书", en: "A structural framework book" },
          { zh: "当代综述", en: "A contemporary review" },
        ],
      },
      {
        key: "origins",
        label: { zh: "溯源", en: "Origins" },
        brief: {
          zh: "它是怎么一步步变成今天这样的？",
          en: "How did it become what it is today?",
        },
        mustCover: [
          { zh: "关键思想的源头", en: "Where the key ideas started" },
          { zh: "发生范式转折的节点", en: "The turning points" },
          { zh: "今天形态的形成过程", en: "How today's form took shape" },
        ],
        slots: [
          { zh: "源头原典", en: "A founding text" },
          { zh: "转折期综述", en: "A review of the turning period" },
          { zh: "当代回望", en: "A contemporary look back" },
        ],
      },
      {
        key: "frontier",
        label: { zh: "前沿", en: "Frontier" },
        brief: {
          zh: "今天最活跃的研究问题或变化是什么？",
          en: "What are the most active questions or changes today?",
        },
        mustCover: [
          { zh: "当前最活跃的研究问题", en: "The most active questions today" },
          { zh: "近五年的方法或争论", en: "Recent methods or debates" },
          { zh: "代表性系统、数据集或基准", en: "Representative systems, datasets or benchmarks" },
        ],
        slots: [
          { zh: "前沿综述", en: "A frontier review" },
          { zh: "代表性新作", en: "A representative recent book" },
          { zh: "系统、数据集或基准", en: "Systems, datasets or benchmarks" },
        ],
      },
      {
        key: "practice",
        label: { zh: "实践", en: "Practice" },
        brief: {
          zh: "想真正进入，可以做什么？",
          en: "What can you do to actually enter it?",
        },
        mustCover: [
          { zh: "入门项目需要的技能", en: "Skills needed for a first project" },
          { zh: "真实工作流程", en: "How the work is actually done" },
          { zh: "常见失败与改进办法", en: "Common failures and how to fix them" },
        ],
        slots: [
          { zh: "动手手册", en: "A hands-on manual" },
          { zh: "案例集", en: "A case collection" },
          { zh: "工程经验", en: "Field experience" },
        ],
      },
    ],
  },

  // 2. 学习新的技能或工具
  skill: {
    kind: "skill",
    routes: [
      {
        key: "first-run",
        label: { zh: "先做出一次", en: "Make one attempt" },
        brief: {
          zh: "用最小成本做出一次结果，知道它能做什么？",
          en: "Make one result happen at minimum cost, so you know what it can do.",
        },
        mustCover: [
          { zh: "最小可完成的成果", en: "A smallest possible result" },
          { zh: "必需的最小工具集", en: "The minimum tool set" },
          { zh: "判断第一次成功的标准", en: "How to tell the first attempt worked" },
        ],
        slots: [
          { zh: "快速上手指南", en: "A quick-start guide" },
          { zh: "单项目实例", en: "A single-project example" },
          { zh: "检查清单", en: "A checklist" },
        ],
      },
      {
        key: "fundamentals",
        label: { zh: "基本功", en: "Fundamentals" },
        brief: {
          zh: "这个技能或工具的核心概念和基本动作是什么？",
          en: "What are the core concepts and basic moves of this skill or tool?",
        },
        mustCover: [
          { zh: "核心概念", en: "The core concepts" },
          { zh: "基本动作", en: "The basic moves" },
          { zh: "概念之间的关系", en: "How the concepts relate" },
        ],
        slots: [
          { zh: "系统教材", en: "A systematic textbook" },
          { zh: "概念讲解", en: "A concept-focused explanation" },
          { zh: "配套练习", en: "Accompanying exercises" },
        ],
      },
      {
        key: "practice",
        label: { zh: "练习与反馈", en: "Practice and feedback" },
        brief: {
          zh: "哪些练习、项目和反馈能把动作练熟？",
          en: "Which exercises, projects and feedback make the moves stick?",
        },
        mustCover: [
          { zh: "分等级的练习", en: "Exercises that scale in difficulty" },
          { zh: "获得反馈的方法", en: "Ways to get feedback" },
          { zh: "从练习到作品", en: "From drills to finished work" },
        ],
        slots: [
          { zh: "练习册", en: "A workbook" },
          { zh: "项目集", en: "A project collection" },
          { zh: "复盘方法", en: "A review method" },
        ],
      },
      {
        key: "advanced",
        label: { zh: "进阶与排错", en: "Advanced and troubleshooting" },
        brief: {
          zh: "常见坑、进阶用法和持续提高的路径是什么？",
          en: "What are the common traps, advanced uses and paths for continued improvement?",
        },
        mustCover: [
          { zh: "常见坑", en: "Common traps" },
          { zh: "进阶技巧", en: "Advanced techniques" },
          { zh: "持续提高的路径", en: "A path for continued improvement" },
        ],
        slots: [
          { zh: "进阶专著", en: "An advanced monograph" },
          { zh: "排错手册", en: "A troubleshooting manual" },
          { zh: "高手经验", en: "Practitioner experience" },
        ],
      },
    ],
  },

  // 3. 回答一个具体问题
  question: {
    kind: "question",
    routes: [
      {
        key: "concept",
        label: { zh: "概念拆解", en: "Unpack the concept" },
        brief: {
          zh: "这个问题里的关键概念到底指什么？",
          en: "What do the key concepts in this question actually mean?",
        },
        mustCover: [
          { zh: "关键概念的定义", en: "Definitions of the key concepts" },
          { zh: "容易混淆的概念", en: "Concepts that get confused" },
          { zh: "概念的边界", en: "Where the concepts stop applying" },
        ],
        slots: [
          { zh: "概念澄清之作", en: "A concept-clarifying work" },
          { zh: "思想史梳理", en: "An intellectual history" },
          { zh: "反对意见", en: "A dissenting view" },
        ],
      },
      {
        key: "answers",
        label: { zh: "不同解答", en: "Different answers" },
        brief: {
          zh: "今天有哪几种有代表性的回答？",
          en: "Which answers are representative today?",
        },
        mustCover: [
          { zh: "几种代表性立场", en: "The representative positions" },
          { zh: "每种立场的论证方式", en: "How each position argues" },
          { zh: "各自代表人物", en: "Who represents each position" },
        ],
        slots: [
          { zh: "立场代表作", en: "A key book for one position" },
          { zh: "另一种立场代表作", en: "A key book for another position" },
          { zh: "立场对照综述", en: "A comparative review" },
        ],
      },
      {
        key: "limits",
        label: { zh: "边界与代价", en: "Limits and costs" },
        brief: {
          zh: "每种回答在什么条件下不成立？选择它要付出什么？",
          en: "When does each answer fail, and what does choosing it cost?",
        },
        mustCover: [
          { zh: "每种回答失效的条件", en: "When each answer breaks down" },
          { zh: "选择它的代价", en: "What choosing it costs" },
          { zh: "反例与批评", en: "Counterexamples and criticism" },
        ],
        slots: [
          { zh: "批评之作", en: "A critical work" },
          { zh: "反例案例", en: "A counterexample case" },
          { zh: "边界讨论", en: "A discussion of limits" },
        ],
      },
      {
        key: "advice",
        label: { zh: "建议", en: "Recommendations" },
        brief: {
          zh: "结合你的处境，可以怎么判断和行动？",
          en: "Given your situation, how should you judge and act?",
        },
        mustCover: [
          { zh: "结合处境判断的方法", en: "A way to judge in your own situation" },
          { zh: "可执行的步骤", en: "Actionable steps" },
          { zh: "判断是否奏效的标准", en: "How to tell whether it works" },
        ],
        slots: [
          { zh: "决策方法", en: "A decision method" },
          { zh: "实践指南", en: "A practical guide" },
          { zh: "案例复盘", en: "A case review" },
        ],
      },
    ],
  },

  // 4. 回顾历史上的重要时刻
  history: {
    kind: "history",
    routes: [
      {
        key: "eve",
        label: { zh: "前夜", en: "Before the moment" },
        brief: {
          zh: "这个时刻之前，世界是什么样的？哪些压力在积累？",
          en: "What was the world like before this moment, and what pressures were building?",
        },
        mustCover: [
          { zh: "事件前的格局", en: "The situation before the event" },
          { zh: "积累的压力", en: "The pressures that built up" },
          { zh: "关键人物与力量", en: "The key people and forces" },
        ],
        slots: [
          { zh: "背景通史", en: "A general background history" },
          { zh: "前夜专题", en: "A study of the run-up" },
          { zh: "当事人记录", en: "A first-hand account" },
        ],
      },
      {
        key: "event",
        label: { zh: "关键事件", en: "The event" },
        brief: {
          zh: "到底发生了什么？谁在推动？",
          en: "What actually happened, and who drove it?",
        },
        mustCover: [
          { zh: "事件经过", en: "What happened" },
          { zh: "推动者与决策", en: "Who pushed it and how decisions were made" },
          { zh: "关键转折点", en: "The decisive turning points" },
        ],
        slots: [
          { zh: "事件叙事", en: "A narrative of the event" },
          { zh: "一手材料", en: "Primary sources" },
          { zh: "决策分析", en: "An analysis of the decisions" },
        ],
      },
      {
        key: "aftermath",
        label: { zh: "后果与解释", en: "Aftermath and interpretations" },
        brief: {
          zh: "它改变了什么？不同历史学家怎么解释？",
          en: "What did it change, and how do historians explain it differently?",
        },
        mustCover: [
          { zh: "直接后果", en: "The immediate consequences" },
          { zh: "长期影响", en: "The long-term impact" },
          { zh: "不同解释框架", en: "Competing explanatory frames" },
        ],
        slots: [
          { zh: "后果研究", en: "A study of consequences" },
          { zh: "史学争论", en: "A historiographical debate" },
          { zh: "比较研究", en: "A comparative study" },
        ],
      },
      {
        key: "memory",
        label: { zh: "记忆与对照", en: "Memory and comparison" },
        brief: {
          zh: "今天怎么记忆和使用这段历史？和别的时刻怎么对照？",
          en: "How is this history remembered and used today, and how does it compare with other moments?",
        },
        mustCover: [
          { zh: "今天如何记忆这段历史", en: "How it is remembered today" },
          { zh: "与其它时刻的对照", en: "How it compares with other moments" },
          { zh: "记忆背后的立场", en: "The politics behind the memory" },
        ],
        slots: [
          { zh: "记忆研究", en: "A study of memory" },
          { zh: "对照案例", en: "A comparative case" },
          { zh: "公共叙事", en: "A public narrative" },
        ],
      },
    ],
  },

  // 5. 探求情感共鸣和共同经验
  resonance: {
    kind: "resonance",
    routes: [
      {
        key: "hit",
        label: { zh: "先被击中", en: "Start with what hits you" },
        brief: {
          zh: "哪些作品能直接引起共鸣，让你进入这种经验？",
          en: "Which works speak to you directly and let you enter this experience?",
        },
        mustCover: [
          { zh: "直接引起共鸣的经验", en: "The experience that resonates directly" },
          { zh: "具体的场景与细节", en: "Concrete scenes and details" },
          { zh: "进入这种情绪的入口", en: "A way into the feeling" },
        ],
        slots: [
          { zh: "文学作品", en: "A literary work" },
          { zh: "亲历叙述", en: "A first-person account" },
          { zh: "随笔集", en: "An essay collection" },
        ],
        avoid: {
          zh: "不要选以分析或理论为主的书",
          en: "No analysis- or theory-led books",
        },
      },
      {
        key: "others",
        label: { zh: "他人的经验", en: "Others' experience" },
        brief: {
          zh: "不同处境的人如何经历同样的事？",
          en: "How do people in different situations live through the same thing?",
        },
        mustCover: [
          { zh: "不同处境的人的经历", en: "Experiences from different situations" },
          { zh: "结构性差异", en: "Structural differences" },
          { zh: "彼此的共同之处", en: "What they share" },
        ],
        slots: [
          { zh: "他人自述", en: "Someone else's own account" },
          { zh: "社会观察", en: "Social observation" },
          { zh: "跨文化对照", en: "A cross-cultural comparison" },
        ],
        avoid: {
          zh: "不要再用「先被击中」路线用过的作者，也尽量避开同一文化背景的作品",
          en: "Avoid authors already used in the opening route, and vary cultural settings",
        },
      },
      {
        key: "name",
        label: { zh: "理解与命名", en: "Understand and name" },
        brief: {
          zh: "哪些作品或概念能帮你把这种感受说清楚？",
          en: "Which works or concepts help you put this feeling into words?",
        },
        mustCover: [
          { zh: "描述这种感受的概念", en: "Concepts that describe the feeling" },
          { zh: "背后的心理或社会机制", en: "The psychological or social mechanism" },
          { zh: "命名之后的安放", en: "What naming it makes possible" },
        ],
        slots: [
          { zh: "概念之作", en: "A concept-building work" },
          { zh: "心理或社会分析", en: "A psychological or social analysis" },
          { zh: "哲学随笔", en: "A philosophical essay" },
        ],
        avoid: {
          zh: "不要放小说或回忆录，只收概念、社会学或心理学分析",
          en: "No fiction or memoir; concepts, sociology or psychology only",
        },
      },
      {
        key: "live",
        label: { zh: "带着它生活", en: "Live with it" },
        brief: {
          zh: "读完之后，怎么和自己的经验相处？",
          en: "After reading, how do you live with your own experience?",
        },
        mustCover: [
          { zh: "与这种经验相处的方法", en: "Ways to live with the experience" },
          { zh: "长期调适", en: "Long-term adjustment" },
          { zh: "重新开始行动", en: "Getting back to acting" },
        ],
        slots: [
          { zh: "实践方法", en: "A practical method" },
          { zh: "过来人记述", en: "An account by someone who has been through it" },
          { zh: "生活哲学", en: "A philosophy of living" },
        ],
        avoid: {
          zh: "不要放自助建议清单式的书",
          en: "No checklist-style self-help",
        },
      },
    ],
  },

  // 6. 聚焦一个特定类型
  genre: {
    kind: "genre",
    routes: [
      {
        key: "start",
        label: { zh: "先读进去", en: "Start reading" },
        brief: {
          zh: "先读哪几本，能最快进入这个类型？",
          en: "Which few books get you into the genre fastest?",
        },
        mustCover: [
          { zh: "这个类型的基本快感", en: "What the genre delivers" },
          { zh: "入门代表作", en: "The gateway works" },
          { zh: "合理的阅读顺序", en: "A sensible reading order" },
        ],
        slots: [
          { zh: "入门代表作", en: "A gateway work" },
          { zh: "类型标杆", en: "A benchmark work" },
          { zh: "短篇集", en: "A short-story collection" },
        ],
        avoid: {
          zh: "不要放类型史或写作理论",
          en: "No genre history or writing theory",
        },
      },
      {
        key: "map",
        label: { zh: "类型版图", en: "The genre map" },
        brief: {
          zh: "读了几本之后，这个类型还有哪些子类型、作者和分支？",
          en: "After a few books, what subgenres, authors and branches remain?",
        },
        mustCover: [
          { zh: "主要子类型", en: "The main subgenres" },
          { zh: "代表作者", en: "Signature authors" },
          { zh: "分支与流派", en: "Branches and schools" },
        ],
        slots: [
          { zh: "类型通览", en: "A genre overview" },
          { zh: "作者专题", en: "An author study" },
          { zh: "流派选集", en: "A school anthology" },
        ],
      },
      {
        key: "rules",
        label: { zh: "规则与源流", en: "Rules and origins" },
        brief: {
          zh: "它为什么这样写？核心套路、约定和来龙去脉是什么？",
          en: "Why is it written this way? What are its core conventions and origins?",
        },
        mustCover: [
          { zh: "核心套路与约定", en: "Core conventions" },
          { zh: "类型的起源", en: "Where the genre began" },
          { zh: "套路的演变", en: "How the conventions evolved" },
        ],
        slots: [
          { zh: "类型研究", en: "A genre study" },
          { zh: "源头作品", en: "An originating work" },
          { zh: "演变史", en: "A history of the evolution" },
        ],
        avoid: {
          zh: "不要放作品推荐，放类型研究、源流或演变分析",
          en: "No book recommendations; genre studies, origins or evolution only",
        },
      },
      {
        key: "variants",
        label: { zh: "边界与变体", en: "Boundaries and variations" },
        brief: {
          zh: "它和其他类型、反类型、跨界的边界在哪里？",
          en: "Where are the boundaries with other genres, anti-genres and crossovers?",
        },
        mustCover: [
          { zh: "与相邻类型的关系", en: "How it relates to neighboring genres" },
          { zh: "反类型与跨界", en: "Anti-genre and crossover works" },
          { zh: "变异实验", en: "Formal experiments" },
        ],
        slots: [
          { zh: "跨界作品", en: "A crossover work" },
          { zh: "反类型之作", en: "An anti-genre work" },
          { zh: "边界讨论", en: "A discussion of boundaries" },
        ],
      },
    ],
  },
};
