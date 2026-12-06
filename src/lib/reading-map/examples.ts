import type { MapTemplateKind } from "./templates";

// 灵感地图的 6 张示例地图：与 demo 版同一批数据，中英成对维护。
// 页面只读取这里的数据，不调用 AI；从地图选书建书单时才写主题与书单。

export type ExampleText = { zh: string; en: string };

export type ExampleBook = {
  title: ExampleText;
  author: ExampleText;
  reason: ExampleText;
};

export type ExampleQuestion = {
  id: string;
  label: ExampleText;
};

export type ExampleRoute = {
  id: string;
  label: ExampleText;
  question: ExampleText;
  audience: ExampleText;
  mustCover: ExampleText[];
  slots: ExampleText[];
  books: ExampleBook[];
};

export type ExampleMap = {
  id: string;
  kind: MapTemplateKind;
  title: ExampleText;
  kicker: ExampleText;
  overview: ExampleText;
  hotQuestions: ExampleQuestion[];
  routes: ExampleRoute[];
};

export const EXAMPLE_MAPS: ExampleMap[] = [
  {
    "id": "embodied-intelligence",
    "kind": "field",
    "title": {
      "zh": "具身智能",
      "en": "Embodied intelligence"
    },
    "kicker": {
      "zh": "进入领域 · 智能如何长在身体里",
      "en": "Enter a field · How intelligence grows in a body"
    },
    "overview": {
      "zh": "这个领域关心的不是「模型有多会说」，而是智能怎样通过感知、行动与环境反馈长出来。它横跨机器人、控制、认知科学与机器学习，几条传统正在重新并线。",
      "en": "The question here is not how well a model talks, but how intelligence grows through perception, action and feedback. It crosses robotics, control, cognitive science and machine learning, and those traditions are merging again."
    },
    "hotQuestions": [
      {
        "id": "body",
        "label": {
          "zh": "智能需要身体，还是身体只是一个接口？",
          "en": "Does intelligence need a body, or is the body just an interface?"
        }
      },
      {
        "id": "sim2real",
        "label": {
          "zh": "仿真里学会的，能迁移到真实世界吗？",
          "en": "Does what is learned in simulation transfer to the real world?"
        }
      },
      {
        "id": "llm",
        "label": {
          "zh": "大模型是具身智能的捷径，还是新的包袱？",
          "en": "Are large models a shortcut for embodiment, or a new burden?"
        }
      }
    ],
    "routes": [
      {
        "id": "overview",
        "label": {
          "zh": "全景",
          "en": "Overview"
        },
        "question": {
          "zh": "这个领域由哪几块拼成，各自在解决什么？",
          "en": "What are the parts of this field, and what does each solve?"
        },
        "audience": {
          "zh": "刚进入、需要一张稳定地图的人；不想一上来就被论文细节淹没。",
          "en": "Newcomers who need a stable map before drowning in paper details."
        },
        "mustCover": [
          {
            "zh": "领域的子领域划分",
            "en": "How the field splits into subfields"
          },
          {
            "zh": "每块在解决什么问题",
            "en": "What each part solves"
          },
          {
            "zh": "绕不开的基本术语",
            "en": "The basic vocabulary"
          }
        ],
        "slots": [
          {
            "zh": "总览式导论",
            "en": "A survey-style introduction"
          },
          {
            "zh": "结构框架",
            "en": "A structural framework"
          },
          {
            "zh": "领域手册",
            "en": "A field handbook"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "身体如何塑造我们的思维方式",
              "en": "How the Body Shapes the Way We Think"
            },
            "author": {
              "zh": "Rolf Pfeifer、Josh Bongard",
              "en": "Rolf Pfeifer & Josh Bongard"
            },
            "reason": {
              "zh": "先建立「身体参与智能」的基本视角，后面看工程细节时才不会只剩零件。",
              "en": "Establishes the view that the body is part of intelligence, so later engineering details are not just parts."
            }
          },
          {
            "title": {
              "zh": "机器人学导论：力学与控制",
              "en": "Introduction to Robotics: Mechanics and Control"
            },
            "author": {
              "zh": "John J. Craig",
              "en": "John J. Craig"
            },
            "reason": {
              "zh": "补上机械臂、运动学与控制的基础框架，知道系统里每一层在做什么。",
              "en": "Adds the basic frame of manipulators, kinematics and control, so each layer of the system has a place."
            }
          },
          {
            "title": {
              "zh": "机器人学手册",
              "en": "Springer Handbook of Robotics"
            },
            "author": {
              "zh": "Bruno Siciliano、Oussama Khatib",
              "en": "Bruno Siciliano & Oussama Khatib"
            },
            "reason": {
              "zh": "覆盖感知、规划、控制与系统的领域手册，全景阶段可以随时回查。",
              "en": "A field handbook covering perception, planning, control and systems—good to keep at hand during the overview."
            }
          }
        ]
      },
      {
        "id": "origins",
        "label": {
          "zh": "溯源",
          "en": "Origins"
        },
        "question": {
          "zh": "「具身」这个问题是怎么一步步变成今天这样的？",
          "en": "How did the embodiment question become what it is today?"
        },
        "audience": {
          "zh": "担心自己只在追热点、缺少主线的人。",
          "en": "Readers who worry they are chasing hype without a main line."
        },
        "mustCover": [
          {
            "zh": "反馈与控制的源头",
            "en": "Where feedback and control began"
          },
          {
            "zh": "知觉观的转向",
            "en": "The perceptual turn"
          },
          {
            "zh": "行为主义到具身",
            "en": "From behaviorism to embodiment"
          }
        ],
        "slots": [
          {
            "zh": "源头原典",
            "en": "A founding text"
          },
          {
            "zh": "知觉转向",
            "en": "The perceptual turn"
          },
          {
            "zh": "行为主义传统",
            "en": "The behaviorist tradition"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "控制论",
              "en": "Cybernetics"
            },
            "author": {
              "zh": "Norbert Wiener",
              "en": "Norbert Wiener"
            },
            "reason": {
              "zh": "理解「反馈—行动—环境」这条链路的源头，后面的具身讨论都绕不开它。",
              "en": "The source of the feedback–action–environment loop that later embodiment debates keep returning to."
            }
          },
          {
            "title": {
              "zh": "生态学的视觉感知观",
              "en": "The Ecological Approach to Visual Perception"
            },
            "author": {
              "zh": "James J. Gibson",
              "en": "James J. Gibson"
            },
            "reason": {
              "zh": "把「环境提供什么」而不是「脑内如何表征」放在前面，解释具身认知的知觉基础。",
              "en": "Puts what the environment affords before internal representation, explaining the perceptual basis of embodied cognition."
            }
          },
          {
            "title": {
              "zh": "行为机器人学",
              "en": "Behavior-Based Robotics"
            },
            "author": {
              "zh": "Ronald C. Arkin",
              "en": "Ronald C. Arkin"
            },
            "reason": {
              "zh": "看行为主义传统如何落到机器人系统里，把前两本的抽象讨论接上工程实践。",
              "en": "Shows how the behaviorist tradition lands in robot systems, connecting the first two books to engineering practice."
            }
          }
        ]
      },
      {
        "id": "frontier",
        "label": {
          "zh": "前沿",
          "en": "Frontier"
        },
        "question": {
          "zh": "最近两年，哪些结果真正改变了问题？",
          "en": "Which recent results actually changed the question?"
        },
        "audience": {
          "zh": "已有基础、想判断下一步方向的人。",
          "en": "Readers with some background who want to judge where the field goes next."
        },
        "mustCover": [
          {
            "zh": "世界模型与想象中行动",
            "en": "World models and acting in imagination"
          },
          {
            "zh": "视觉—语言—行动模型",
            "en": "Vision-language-action models"
          },
          {
            "zh": "跨本体数据与通用策略",
            "en": "Cross-embodiment data and general policies"
          }
        ],
        "slots": [
          {
            "zh": "世界模型路线",
            "en": "The world-model route"
          },
          {
            "zh": "视觉—语言—行动路线",
            "en": "The VLA route"
          },
          {
            "zh": "跨本体数据与基准",
            "en": "Cross-embodiment data and benchmarks"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "World Models",
              "en": "World Models"
            },
            "author": {
              "zh": "David Ha、Jürgen Schmidhuber",
              "en": "David Ha & Jürgen Schmidhuber"
            },
            "reason": {
              "zh": "把「在想象中行动」变成可训练的对象，是理解今天世界模型路线的一篇关键论文。",
              "en": "A key paper for understanding today's world-model route: it makes acting in imagination trainable."
            }
          },
          {
            "title": {
              "zh": "RT-2：把网络知识迁移到机器人控制",
              "en": "RT-2: Vision-Language-Action Models Transfer Web Knowledge to Robotic Control"
            },
            "author": {
              "zh": "Anthony Brohan 等",
              "en": "Anthony Brohan et al."
            },
            "reason": {
              "zh": "看视觉—语言—行动模型如何把互联网知识带进真实机器人，是当前 VLA 路线的代表工作。",
              "en": "A representative VLA work showing how vision-language-action models bring web knowledge into real robots."
            }
          },
          {
            "title": {
              "zh": "Open X-Embodiment：跨本体机器人学习",
              "en": "Open X-Embodiment: Robotic Learning Datasets and RT-X Models"
            },
            "author": {
              "zh": "Open X-Embodiment 协作组",
              "en": "Open X-Embodiment Collaboration"
            },
            "reason": {
              "zh": "把多本体数据与模型放在一起比较，帮助判断「通用机器人策略」到底走到了哪一步。",
              "en": "Puts cross-embodiment data and models side by side, helping judge how far general robot policies have actually come."
            }
          }
        ]
      },
      {
        "id": "hands-on",
        "label": {
          "zh": "实践",
          "en": "Practice"
        },
        "question": {
          "zh": "怎样用最小成本跑通一次感知—决策—执行？",
          "en": "How do I close one perception–decision–action loop at minimum cost?"
        },
        "audience": {
          "zh": "读不进去就写代码的人；想先获得手感再补理论。",
          "en": "People who learn by building, and want a feel for the loop before theory."
        },
        "mustCover": [
          {
            "zh": "不确定性下的感知与规划",
            "en": "Perception and planning under uncertainty"
          },
          {
            "zh": "系统节点与通信",
            "en": "System nodes and communication"
          },
          {
            "zh": "运动学与控制框架",
            "en": "Kinematics and control"
          }
        ],
        "slots": [
          {
            "zh": "感知与规划实现",
            "en": "Implementing perception and planning"
          },
          {
            "zh": "系统集成",
            "en": "System integration"
          },
          {
            "zh": "统一工程框架",
            "en": "A unified engineering frame"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "概率机器人",
              "en": "Probabilistic Robotics"
            },
            "author": {
              "zh": "Sebastian Thrun 等",
              "en": "Sebastian Thrun et al."
            },
            "reason": {
              "zh": "把不确定性下的定位、感知与规划讲成可实现的工程结构，适合边搭边读。",
              "en": "Turns localization, perception and planning under uncertainty into implementable structures—good to read while building."
            }
          },
          {
            "title": {
              "zh": "ROS 机器人编程",
              "en": "Programming Robots with ROS"
            },
            "author": {
              "zh": "Morgan Quigley 等",
              "en": "Morgan Quigley et al."
            },
            "reason": {
              "zh": "用 ROS 把感知、决策与执行节点接起来，先得到一条能跑的最小链路。",
              "en": "Wires perception, decision and actuation nodes together with ROS so a minimal loop actually runs."
            }
          },
          {
            "title": {
              "zh": "现代机器人学：力学、规划与控制",
              "en": "Modern Robotics: Mechanics, Planning, and Control"
            },
            "author": {
              "zh": "Kevin M. Lynch、Frank C. Park",
              "en": "Kevin M. Lynch & Frank C. Park"
            },
            "reason": {
              "zh": "在实践之后补上运动学、动力学与规划的统一框架，方便继续加深。",
              "en": "Backfills a unified frame for kinematics, dynamics and planning after you have built something, so you can go deeper."
            }
          }
        ]
      }
    ]
  },
  {
    "id": "vocation-vs-career",
    "kind": "question",
    "title": {
      "zh": "志业，还是职业？",
      "en": "Vocation or career?"
    },
    "kicker": {
      "zh": "具体问题 · 先看清问题，再看有哪几种答法",
      "en": "A specific question · See the question before the answers"
    },
    "overview": {
      "zh": "问「该做什么工作」，其实是在问「我该成为什么样的人」。工作选择的焦虑，往往是对人生和自我的焦虑。这张地图不要求你先回答完这个问题，而是帮你在现实约束下先走起来，在做的过程中慢慢看清自己。",
      "en": "Asking “what job should I do” is really asking “who should I become”. Anxiety about job choice is often anxiety about life and the self. This map does not ask you to answer that question first; it helps you start moving within real constraints and see yourself more clearly along the way."
    },
    "hotQuestions": [
      {
        "id": "found-or-made",
        "label": {
          "zh": "志业是找到的，还是做出来的？",
          "en": "Is a vocation found or made?"
        }
      },
      {
        "id": "liberation",
        "label": {
          "zh": "把工作当志业，是解放还是新的自我剥削？",
          "en": "Does treating work as a calling liberate us or deepen self-exploitation?"
        }
      },
      {
        "id": "reality",
        "label": {
          "zh": "当现实需要一份工作时，还谈得上志业吗？",
          "en": "When you need a job to live, can vocation still matter?"
        }
      }
    ],
    "routes": [
      {
        "id": "origin",
        "label": {
          "zh": "概念拆解",
          "en": "Unpack the concept"
        },
        "question": {
          "zh": "「志业」和「职业」的分野是怎么形成的？",
          "en": "How did the split between vocation and career take shape?"
        },
        "audience": {
          "zh": "想先弄清概念从哪来、不被「找到天命」这类说法牵着走的人。",
          "en": "Readers who want to see where the concept came from before following today's talk of finding a destiny."
        },
        "mustCover": [
          {
            "zh": "职业即天职的来历",
            "en": "Where job-as-calling came from"
          },
          {
            "zh": "职业群体的社会功能",
            "en": "The social function of professions"
          },
          {
            "zh": "工作观念的历史变化",
            "en": "How the idea of work changed"
          }
        ],
        "slots": [
          {
            "zh": "概念源头",
            "en": "The source of the concept"
          },
          {
            "zh": "社会学视角",
            "en": "A sociological view"
          },
          {
            "zh": "人类学长时段",
            "en": "The long anthropological view"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "新教伦理与资本主义精神",
              "en": "The Protestant Ethic and the Spirit of Capitalism"
            },
            "author": {
              "zh": "马克斯·韦伯",
              "en": "Max Weber"
            },
            "reason": {
              "zh": "把「职业即天职」追到宗教改革：世俗劳动如何被赋予救赎的意义。",
              "en": "Traces the idea of job-as-calling to the Reformation, where ordinary labor acquired the weight of salvation."
            }
          },
          {
            "title": {
              "zh": "职业伦理与公民道德",
              "en": "Professional Ethics and Civic Morals"
            },
            "author": {
              "zh": "埃米尔·涂尔干",
              "en": "Émile Durkheim"
            },
            "reason": {
              "zh": "看职业群体如何成为社会秩序的一部分，理解「职业」并不只是个人选择。",
              "en": "Shows how occupational groups became part of social order, so a career is not merely a personal choice."
            }
          },
          {
            "title": {
              "zh": "工作的意义",
              "en": "Work: A History of How We Spend Our Time"
            },
            "author": {
              "zh": "詹姆斯·苏兹曼",
              "en": "James Suzman"
            },
            "reason": {
              "zh": "把工作放回人类学的长时段：它不是自古就有的「天职」，而是被历史塑造出来的活动。",
              "en": "Places work in the long anthropological view: not a timeless calling but an activity shaped by history."
            }
          }
        ]
      },
      {
        "id": "answers",
        "label": {
          "zh": "他人的经验",
          "en": "Others' experience"
        },
        "question": {
          "zh": "有人选职业、有人选志业，真实的人是怎么选的？",
          "en": "Some choose a career, some choose a vocation—how do real people actually choose?"
        },
        "audience": {
          "zh": "想看真实案例、不想只听抽象答案的人。",
          "en": "Readers who want real cases rather than abstract answers."
        },
        "mustCover": [
          {
            "zh": "离开主赛道的选择",
            "en": "Choosing to leave the main track"
          },
          {
            "zh": "有限与无限两种游戏",
            "en": "Finite and infinite games"
          },
          {
            "zh": "手艺人的答案",
            "en": "The craftsman's answer"
          }
        ],
        "slots": [
          {
            "zh": "真实案例",
            "en": "Real cases"
          },
          {
            "zh": "框架之书",
            "en": "A framing book"
          },
          {
            "zh": "手艺路径",
            "en": "The craft path"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "格外的活法",
              "en": "Extraordinary Ways of Living"
            },
            "author": {
              "zh": "吉井忍",
              "en": "Shinobu Yoshii"
            },
            "reason": {
              "zh": "选择离开主赛道的人：有人用更少的收入换回时间，有人把工作缩到生活的一角。",
              "en": "People who leave the main track: some trade income for time, others shrink work to a corner of life."
            }
          },
          {
            "title": {
              "zh": "有限与无限的游戏",
              "en": "Finite and Infinite Games"
            },
            "author": {
              "zh": "詹姆斯·卡斯",
              "en": "James Carse"
            },
            "reason": {
              "zh": "区分两种游戏：有限游戏为了赢，无限游戏为了继续玩下去。把工作看成哪一种，答案就不同。",
              "en": "Distinguishes two kinds of games: finite games are played to win, infinite games to keep playing. Which one work is changes the answer."
            }
          },
          {
            "title": {
              "zh": "匠人",
              "en": "The Craftsman"
            },
            "author": {
              "zh": "理查德·桑内特",
              "en": "Richard Sennett"
            },
            "reason": {
              "zh": "把志业落到手艺上：意义来自把一件事做好，而不是来自头衔或「找到天命」。",
              "en": "Grounds vocation in craft: meaning comes from doing something well, not from a title or finding a destiny."
            }
          }
        ]
      },
      {
        "id": "limits",
        "label": {
          "zh": "边界与代价",
          "en": "Limits and costs"
        },
        "question": {
          "zh": "把工作当志业，什么时候会变成自我剥削？",
          "en": "When does treating work as a calling turn into self-exploitation?"
        },
        "audience": {
          "zh": "已经被「热爱」推着走、想看清代价的人。",
          "en": "Readers already driven by passion who want to see the cost clearly."
        },
        "mustCover": [
          {
            "zh": "过度积极的自我剥削",
            "en": "Self-exploitation through over-positivity"
          },
          {
            "zh": "有限性的接受",
            "en": "Accepting finitude"
          },
          {
            "zh": "无边界工作的代价",
            "en": "The cost of boundless work"
          }
        ],
        "slots": [
          {
            "zh": "社会诊断",
            "en": "A social diagnosis"
          },
          {
            "zh": "时间哲学",
            "en": "A philosophy of time"
          },
          {
            "zh": "极端案例",
            "en": "An extreme case"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "倦怠社会",
              "en": "The Burnout Society"
            },
            "author": {
              "zh": "韩炳哲",
              "en": "Byung-Chul Han"
            },
            "reason": {
              "zh": "解释过度积极如何变成自我剥削，给「热爱工作」补上阴暗面。",
              "en": "Explains how excessive positivity turns into self-exploitation, adding the dark side of loving your work."
            }
          },
          {
            "title": {
              "zh": "四千周",
              "en": "Four Thousand Weeks"
            },
            "author": {
              "zh": "奥利弗·伯克曼",
              "en": "Oliver Burkeman"
            },
            "reason": {
              "zh": "接受有限性，放下「必须找到天命」的执念，把选择放回当下能做的事。",
              "en": "Accept finitude and let go of the demand to find a destiny, returning choice to what can be done now."
            }
          },
          {
            "title": {
              "zh": "24/7：晚期资本主义与睡眠的终结",
              "en": "24/7: Late Capitalism and the Ends of Sleep"
            },
            "author": {
              "zh": "乔纳森·克拉里",
              "en": "Jonathan Crary"
            },
            "reason": {
              "zh": "当工作没有边界，睡眠和注意力也被纳入生产，这是「把工作当志业」的极端代价。",
              "en": "When work has no boundaries, sleep and attention are pulled into production—an extreme cost of treating work as a calling."
            }
          }
        ]
      },
      {
        "id": "situation",
        "label": {
          "zh": "立足当下",
          "en": "Start from where you are"
        },
        "question": {
          "zh": "在现实约束下，怎么一边走一边把志业做出来？",
          "en": "Under real constraints, how do you grow a vocation while walking?"
        },
        "audience": {
          "zh": "不想先想清楚再行动、想用具体方法小步试出来的人。",
          "en": "Readers who do not want to think it all through before acting and want concrete ways to test their way forward."
        },
        "mustCover": [
          {
            "zh": "倾听内在的声音",
            "en": "Listening to your own life"
          },
          {
            "zh": "身份实验与转行",
            "en": "Identity experiments and career change"
          },
          {
            "zh": "人生原型设计",
            "en": "Prototyping a life"
          }
        ],
        "slots": [
          {
            "zh": "内在探索",
            "en": "Inner exploration"
          },
          {
            "zh": "转行方法",
            "en": "A method for changing direction"
          },
          {
            "zh": "设计思维",
            "en": "Design thinking"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "与自己的生命对话",
              "en": "Let Your Life Speak"
            },
            "author": {
              "zh": "帕克·帕尔默",
              "en": "Parker J. Palmer"
            },
            "reason": {
              "zh": "先倾听生命，再谈选择；天职不是「我要成为谁」，而是「我本来是谁」。",
              "en": "Listen to your life before choosing a path: vocation is not who to become but who you already are."
            }
          },
          {
            "title": {
              "zh": "转行",
              "en": "Working Identity"
            },
            "author": {
              "zh": "埃米尼亚·伊贝拉",
              "en": "Herminia Ibarra"
            },
            "reason": {
              "zh": "不要先想清楚再行动；通过小规模尝试和身份实验，一步步转出新的可能。",
              "en": "Do not wait to think it all through; use small experiments and identity work to move toward a new possibility."
            }
          },
          {
            "title": {
              "zh": "设计你的工作和人生",
              "en": "Designing Your Life"
            },
            "author": {
              "zh": "比尔·博内特、戴夫·伊万斯",
              "en": "Bill Burnett & Dave Evans"
            },
            "reason": {
              "zh": "用设计思维做人生原型：小步试验、快速验证，而不是一次选定终身职业。",
              "en": "Use design thinking to prototype a life: small tests and quick learning instead of choosing a career once and for all."
            }
          }
        ]
      }
    ]
  },
  {
    "id": "mystery-fiction",
    "kind": "genre",
    "title": {
      "zh": "悬疑推理",
      "en": "Mystery and detective fiction"
    },
    "kicker": {
      "zh": "特定类型 · 从谜题到人心",
      "en": "A specific genre · From the puzzle to human nature"
    },
    "overview": {
      "zh": "悬疑推理不只是「找凶手」。它用谜题组织叙事，关心秩序如何被打破、真相如何被接近，也关心读者怎样被一步步牵着走。",
      "en": "Mystery fiction is not just about finding the culprit. It organizes narrative around a puzzle, asking how order is broken, how truth is approached, and how the reader is led along."
    },
    "hotQuestions": [
      {
        "id": "fair-play",
        "label": {
          "zh": "推理小说的「公平性」指什么？",
          "en": "What does “fair play” mean in detective fiction?"
        }
      },
      {
        "id": "boundary",
        "label": {
          "zh": "本格和社会派的分界在哪里？",
          "en": "Where is the line between classic puzzle mysteries and social crime fiction?"
        }
      },
      {
        "id": "legacy",
        "label": {
          "zh": "今天的悬疑写作还在回应哪些经典模式？",
          "en": "Which classic patterns is today's mystery writing still responding to?"
        }
      }
    ],
    "routes": [
      {
        "id": "start",
        "label": {
          "zh": "先读进去",
          "en": "Start reading"
        },
        "question": {
          "zh": "先读哪几本，能最快进入悬疑推理？",
          "en": "Which few books get you into mystery fiction fastest?"
        },
        "audience": {
          "zh": "想先获得阅读体验、不想一上来读类型史的人。",
          "en": "Readers who want the reading experience first, without starting with genre history."
        },
        "mustCover": [
          {
            "zh": "封闭空间的谜题",
            "en": "The closed-circle puzzle"
          },
          {
            "zh": "侦探的推理方式",
            "en": "How a detective reasons"
          },
          {
            "zh": "从「谁」到「为什么」",
            "en": "From who to why"
          }
        ],
        "slots": [
          {
            "zh": "本格入门",
            "en": "A gateway puzzle mystery"
          },
          {
            "zh": "短篇探案",
            "en": "Short detective cases"
          },
          {
            "zh": "动机转向",
            "en": "A motive-centered turn"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "无人生还",
              "en": "And Then There Were None"
            },
            "author": {
              "zh": "阿加莎·克里斯蒂",
              "en": "Agatha Christie"
            },
            "reason": {
              "zh": "封闭空间里的经典谜题，跟着读就能体会推理的节奏。",
              "en": "A classic closed-circle puzzle that teaches the rhythm of detection just by reading."
            }
          },
          {
            "title": {
              "zh": "福尔摩斯探案全集",
              "en": "The Complete Sherlock Holmes"
            },
            "author": {
              "zh": "阿瑟·柯南·道尔",
              "en": "Arthur Conan Doyle"
            },
            "reason": {
              "zh": "短篇探案好入口，先看侦探如何从细节推出结论。",
              "en": "Short cases are easy to enter and show how a detective reasons from details."
            }
          },
          {
            "title": {
              "zh": "恶意",
              "en": "Malice"
            },
            "author": {
              "zh": "东野圭吾",
              "en": "Keigo Higashino"
            },
            "reason": {
              "zh": "把谜题从「谁做的」转向「为什么」，体会悬疑的另一重心。",
              "en": "Shifts the puzzle from who did it to why—showing another center of suspense."
            }
          }
        ]
      },
      {
        "id": "map",
        "label": {
          "zh": "类型版图",
          "en": "The genre map"
        },
        "question": {
          "zh": "读了几本之后，这个类型还有哪些分支和代表作者？",
          "en": "After a few books, what branches and authors remain in this genre?"
        },
        "audience": {
          "zh": "已经读进去、想看清本格、硬汉、社会派等分支的人。",
          "en": "Readers already in, wanting to see the puzzle, hardboiled and social branches."
        },
        "mustCover": [
          {
            "zh": "硬汉派的开端",
            "en": "The start of hardboiled fiction"
          },
          {
            "zh": "硬汉派的文学化",
            "en": "Hardboiled turned literary"
          },
          {
            "zh": "本格解谜的智力挑战",
            "en": "The puzzle as an intellectual challenge"
          }
        ],
        "slots": [
          {
            "zh": "硬汉派开端",
            "en": "The hardboiled beginning"
          },
          {
            "zh": "文学化硬汉",
            "en": "Literary hardboiled"
          },
          {
            "zh": "本格代表作",
            "en": "A landmark puzzle mystery"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "马耳他之鹰",
              "en": "The Maltese Falcon"
            },
            "author": {
              "zh": "达希尔·哈米特",
              "en": "Dashiell Hammett"
            },
            "reason": {
              "zh": "硬汉派的开端：侦探不只解谜，还在城市里讨生活。",
              "en": "The start of hardboiled fiction: the detective does not only solve puzzles but survives in the city."
            }
          },
          {
            "title": {
              "zh": "漫长的告别",
              "en": "The Long Goodbye"
            },
            "author": {
              "zh": "雷蒙德·钱德勒",
              "en": "Raymond Chandler"
            },
            "reason": {
              "zh": "把硬汉侦探写成有道德重量的叙述者，补上文学性这一支。",
              "en": "Turns the hardboiled detective into a narrator with moral weight, adding the literary branch."
            }
          },
          {
            "title": {
              "zh": "占星术杀人魔法",
              "en": "The Tokyo Zodiac Murders"
            },
            "author": {
              "zh": "岛田庄司",
              "en": "Soji Shimada"
            },
            "reason": {
              "zh": "本格解谜的代表：把不可能犯罪当成一场公开的智力挑战。",
              "en": "A landmark puzzle mystery that treats an impossible crime as an open intellectual challenge."
            }
          }
        ]
      },
      {
        "id": "rules",
        "label": {
          "zh": "规则与源流",
          "en": "Rules and origins"
        },
        "question": {
          "zh": "悬疑推理为什么这样写？核心规则和源流是什么？",
          "en": "Why is mystery fiction written this way, and where do its rules come from?"
        },
        "audience": {
          "zh": "已经读过几本、想理解类型规则和源头的人。",
          "en": "Readers who have read a few books and want to understand the genre's rules and origins."
        },
        "mustCover": [
          {
            "zh": "现代侦探小说的源头",
            "en": "The origin of modern detective fiction"
          },
          {
            "zh": "多证人叙述",
            "en": "Multi-witness narration"
          },
          {
            "zh": "密室规则",
            "en": "The rules of locked rooms"
          }
        ],
        "slots": [
          {
            "zh": "源头短篇",
            "en": "The originating short stories"
          },
          {
            "zh": "早期长篇",
            "en": "An early novel"
          },
          {
            "zh": "规则总结",
            "en": "A summary of the rules"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "爱伦·坡短篇小说选",
              "en": "Selected Tales"
            },
            "author": {
              "zh": "埃德加·爱伦·坡",
              "en": "Edgar Allan Poe"
            },
            "reason": {
              "zh": "现代侦探小说的源头：封闭现场、天才侦探和推理链条都在这里成形。",
              "en": "The origin of modern detective fiction: the locked scene, the brilliant detective and the chain of reasoning take shape here."
            }
          },
          {
            "title": {
              "zh": "月亮宝石",
              "en": "The Moonstone"
            },
            "author": {
              "zh": "威尔基·柯林斯",
              "en": "Wilkie Collins"
            },
            "reason": {
              "zh": "早期长篇侦探小说，把多个证人的叙述拼成一条真相。",
              "en": "An early detective novel that pieces the truth together from multiple witnesses."
            }
          },
          {
            "title": {
              "zh": "三口棺材",
              "en": "The Three Coffins"
            },
            "author": {
              "zh": "约翰·迪克森·卡尔",
              "en": "John Dickson Carr"
            },
            "reason": {
              "zh": "借侦探之口讲清密室分类，是理解本格规则的捷径。",
              "en": "Explains the taxonomy of locked rooms through the detective—a shortcut to the rules of puzzle mysteries."
            }
          }
        ]
      },
      {
        "id": "next",
        "label": {
          "zh": "边界与变体",
          "en": "Boundaries and variations"
        },
        "question": {
          "zh": "悬疑推理和犯罪小说、社会派、纯文学的边界在哪里？",
          "en": "Where are the boundaries between mystery fiction, crime fiction, social novels and literary fiction?"
        },
        "audience": {
          "zh": "读完代表作后，想看清类型边界和变体的人。",
          "en": "Readers who want to see the genre's boundaries and variations after the key works."
        },
        "mustCover": [
          {
            "zh": "社会派与悬疑的结合",
            "en": "Social fiction combined with suspense"
          },
          {
            "zh": "北欧犯罪小说",
            "en": "Nordic crime fiction"
          },
          {
            "zh": "社会议题的重量",
            "en": "The weight of social issues"
          }
        ],
        "slots": [
          {
            "zh": "社会派",
            "en": "Social crime fiction"
          },
          {
            "zh": "北欧犯罪",
            "en": "Nordic crime"
          },
          {
            "zh": "议题小说",
            "en": "An issue-driven novel"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "白夜行",
              "en": "Journey Under the Midnight Sun"
            },
            "author": {
              "zh": "东野圭吾",
              "en": "Keigo Higashino"
            },
            "reason": {
              "zh": "把案件写成跨越多年的命运，社会派与悬疑的结合。",
              "en": "Turns a case into a fate spanning years—a blend of social fiction and suspense."
            }
          },
          {
            "title": {
              "zh": "龙文身的女孩",
              "en": "The Girl with the Dragon Tattoo"
            },
            "author": {
              "zh": "斯蒂格·拉森",
              "en": "Stieg Larsson"
            },
            "reason": {
              "zh": "北欧犯罪小说的当代样本，把调查、家族史与社会议题并置。",
              "en": "A contemporary sample of Nordic crime fiction, setting investigation, family history and social issues side by side."
            }
          },
          {
            "title": {
              "zh": "火车",
              "en": "All She Was Worth"
            },
            "author": {
              "zh": "宫部美雪",
              "en": "Miyuki Miyabe"
            },
            "reason": {
              "zh": "从失踪案追到消费信贷与身份问题，看清社会派的重心。",
              "en": "Follows a disappearance into consumer credit and identity, showing where social crime fiction puts its weight."
            }
          }
        ]
      }
    ]
  },
  {
    "id": "creative-writing",
    "kind": "skill",
    "title": {
      "zh": "小说创作",
      "en": "Fiction writing"
    },
    "kicker": {
      "zh": "学习技能 · 从零开始写小说",
      "en": "Learn a skill · Start writing fiction from zero"
    },
    "overview": {
      "zh": "小说创作不是先想清楚再动笔，而是先做出一次，再在基本功、案例和修改里把它变稳。",
      "en": "Fiction writing is not about thinking it all through before you start. Make one attempt first, then steady it through fundamentals, case studies and revision."
    },
    "hotQuestions": [
      {
        "id": "no-idea",
        "label": {
          "zh": "没有灵感时还要不要写？",
          "en": "Should you write even when you have no inspiration?"
        }
      },
      {
        "id": "practice",
        "label": {
          "zh": "写作能力可以靠练习提高吗？",
          "en": "Can writing ability be improved through practice?"
        }
      },
      {
        "id": "done",
        "label": {
          "zh": "修改到什么程度才算完成？",
          "en": "How much revision is enough?"
        }
      }
    ],
    "routes": [
      {
        "id": "start",
        "label": {
          "zh": "跑通流程",
          "en": "Run the full flow"
        },
        "question": {
          "zh": "怎样先写出一篇完整的东西，而不是一直准备？",
          "en": "How do you finish one piece instead of preparing forever?"
        },
        "audience": {
          "zh": "一直想写、但总觉得还没准备好的人。",
          "en": "People who want to write but never feel ready."
        },
        "mustCover": [
          {
            "zh": "把写作当日常",
            "en": "Treating writing as a daily practice"
          },
          {
            "zh": "把目标拆小",
            "en": "Breaking the goal into small pieces"
          },
          {
            "zh": "建立写作习惯",
            "en": "Building a writing habit"
          }
        ],
        "slots": [
          {
            "zh": "写作态度",
            "en": "An attitude to writing"
          },
          {
            "zh": "拆解目标",
            "en": "Breaking the task down"
          },
          {
            "zh": "习惯养成",
            "en": "Building the habit"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "写作这回事",
              "en": "On Writing"
            },
            "author": {
              "zh": "斯蒂芬·金",
              "en": "Stephen King"
            },
            "reason": {
              "zh": "先把写作当成一件可以开始做的事，而不是等灵感。",
              "en": "Treat writing as something you can start, not something that waits for inspiration."
            }
          },
          {
            "title": {
              "zh": "一只鸟接着一只鸟",
              "en": "Bird by Bird"
            },
            "author": {
              "zh": "安·拉莫特",
              "en": "Anne Lamott"
            },
            "reason": {
              "zh": "把大目标拆成一小段一小段，先写完眼前这一点。",
              "en": "Break the big goal into small pieces and finish the one in front of you."
            }
          },
          {
            "title": {
              "zh": "成为作家",
              "en": "Becoming a Writer"
            },
            "author": {
              "zh": "多萝西娅·布兰德",
              "en": "Dorothea Brande"
            },
            "reason": {
              "zh": "先建立写作习惯，让「开始写」不再靠情绪。",
              "en": "Build a writing habit so starting no longer depends on mood."
            }
          }
        ]
      },
      {
        "id": "fundamentals",
        "label": {
          "zh": "基本功与小技巧",
          "en": "Fundamentals and tips"
        },
        "question": {
          "zh": "视角、句子和故事结构的基本功分别是什么？",
          "en": "What are the fundamentals of point of view, sentences and story structure?"
        },
        "audience": {
          "zh": "已经能写出来、想把虚构基本功补扎实的人。",
          "en": "People who can already write and want to strengthen the basics of fiction."
        },
        "mustCover": [
          {
            "zh": "视角与场景",
            "en": "Point of view and scene"
          },
          {
            "zh": "叙事技巧的系统训练",
            "en": "Systematic narrative craft"
          },
          {
            "zh": "故事结构",
            "en": "Story structure"
          }
        ],
        "slots": [
          {
            "zh": "视角与场景",
            "en": "Point of view and scene"
          },
          {
            "zh": "叙事教材",
            "en": "A narrative craft textbook"
          },
          {
            "zh": "结构之书",
            "en": "A book on structure"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "小说的艺术",
              "en": "The Art of Fiction"
            },
            "author": {
              "zh": "约翰·加德纳",
              "en": "John Gardner"
            },
            "reason": {
              "zh": "从视角、细节和场景入手，讲清虚构写作的基本功。",
              "en": "Starts from point of view, detail and scene to lay out the fundamentals of fiction."
            }
          },
          {
            "title": {
              "zh": "小说写作：叙事技巧指南",
              "en": "Writing Fiction: A Guide to Narrative Craft"
            },
            "author": {
              "zh": "珍妮特·伯罗薇",
              "en": "Janet Burroway"
            },
            "reason": {
              "zh": "把人物、冲突、场景和修改拆成可以反复练习的步骤。",
              "en": "Breaks character, conflict, scene and revision into steps you can practice."
            }
          },
          {
            "title": {
              "zh": "故事",
              "en": "Story"
            },
            "author": {
              "zh": "罗伯特·麦基",
              "en": "Robert McKee"
            },
            "reason": {
              "zh": "补上叙事结构的基本功：人物、冲突和变化。",
              "en": "Add the fundamentals of narrative structure: character, conflict and change."
            }
          }
        ]
      },
      {
        "id": "practice",
        "label": {
          "zh": "案例借鉴",
          "en": "Case studies"
        },
        "question": {
          "zh": "哪些真实写作案例能让你看到别人怎么判断、怎么改？",
          "en": "Which real writing cases show how others judge and revise?"
        },
        "audience": {
          "zh": "想从别人的写作与修改过程里学判断的人。",
          "en": "People who want to learn judgment from how others write and revise."
        },
        "mustCover": [
          {
            "zh": "完整案例的过程",
            "en": "The full arc of a case"
          },
          {
            "zh": "案例里的判断与取舍",
            "en": "The judgments and trade-offs inside it"
          },
          {
            "zh": "迁移到自己场景的方法",
            "en": "How to transfer it to your own case"
          }
        ],
        "slots": [
          {
            "zh": "案例集",
            "en": "A case collection"
          },
          {
            "zh": "项目复盘",
            "en": "A project review"
          },
          {
            "zh": "行业实录",
            "en": "Practitioner accounts"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "巴黎评论·作家访谈",
              "en": "The Paris Review Interviews"
            },
            "author": {
              "zh": "《巴黎评论》编辑部",
              "en": "The Paris Review"
            },
            "reason": {
              "zh": "看作家自己讲一场写作里的判断、取舍和修改过程。",
              "en": "Hear writers describe the judgments, trade-offs and revisions inside a real piece of work."
            }
          },
          {
            "title": {
              "zh": "小说鉴赏",
              "en": "Understanding Fiction"
            },
            "author": {
              "zh": "克林斯·布鲁克斯、罗伯特·潘·沃伦",
              "en": "Cleanth Brooks & Robert Penn Warren"
            },
            "reason": {
              "zh": "用一篇篇短篇案例加分析，看到完整作品如何被拆解。",
              "en": "Short stories paired with analysis show how a finished piece is put together."
            }
          },
          {
            "title": {
              "zh": "小说课",
              "en": "Fiction Lessons"
            },
            "author": {
              "zh": "毕飞宇",
              "en": "Bi Feiyu"
            },
            "reason": {
              "zh": "跟着作者拆经典，看他如何判断一处写法好不好。",
              "en": "Follow a writer through classics and see how he judges whether a move works."
            }
          }
        ]
      },
      {
        "id": "advanced",
        "label": {
          "zh": "进阶与排错",
          "en": "Advanced and troubleshooting"
        },
        "question": {
          "zh": "写不下去、写坏了，怎么诊断和修改？",
          "en": "When writing stalls or breaks, how do you diagnose and revise?"
        },
        "audience": {
          "zh": "已经写过一些、开始遇到瓶颈的人。",
          "en": "People who have written for a while and are hitting a plateau."
        },
        "mustCover": [
          {
            "zh": "诊断叙述与视角",
            "en": "Diagnosing narration and point of view"
          },
          {
            "zh": "经典小说的写法",
            "en": "How classic novels work"
          },
          {
            "zh": "句子层面的排错",
            "en": "Sentence-level troubleshooting"
          }
        ],
        "slots": [
          {
            "zh": "诊断之书",
            "en": "A diagnostic book"
          },
          {
            "zh": "经典分析",
            "en": "An analysis of classics"
          },
          {
            "zh": "句子手册",
            "en": "A sentence-level manual"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "小说机杼",
              "en": "How Fiction Works"
            },
            "author": {
              "zh": "詹姆斯·伍德",
              "en": "James Wood"
            },
            "reason": {
              "zh": "学会诊断小说的叙述、细节和视角问题。",
              "en": "Learn to diagnose problems of narration, detail and point of view."
            }
          },
          {
            "title": {
              "zh": "小说面面观",
              "en": "Aspects of the Novel"
            },
            "author": {
              "zh": "E.M.福斯特",
              "en": "E.M. Forster"
            },
            "reason": {
              "zh": "用经典小说学看人物、情节和节奏。",
              "en": "Use classic novels to see character, plot and rhythm."
            }
          },
          {
            "title": {
              "zh": "风格的要素",
              "en": "The Elements of Style"
            },
            "author": {
              "zh": "威廉·斯特伦克、E.B.怀特",
              "en": "William Strunk Jr. & E.B. White"
            },
            "reason": {
              "zh": "句子层面的排错手册，改掉最常见的坏习惯。",
              "en": "A sentence-level troubleshooting manual for the most common bad habits."
            }
          }
        ]
      }
    ]
  },
  {
    "id": "scientific-revolution",
    "kind": "history",
    "title": {
      "zh": "科学革命",
      "en": "The Scientific Revolution"
    },
    "kicker": {
      "zh": "历史时刻 · 世界如何被重新看见",
      "en": "A historical moment · How the world was seen anew"
    },
    "overview": {
      "zh": "科学革命不是某一天发生的「顿悟」，而是从哥白尼到牛顿，一套看世界的方式被慢慢替换。",
      "en": "The Scientific Revolution was not a single day of insight. From Copernicus to Newton, one way of seeing the world was slowly replaced by another."
    },
    "hotQuestions": [
      {
        "id": "break",
        "label": {
          "zh": "科学革命是一次断裂，还是长时间的连续变化？",
          "en": "Was the Scientific Revolution a break or a long, continuous change?"
        }
      },
      {
        "id": "religion",
        "label": {
          "zh": "宗教与科学在当时是对立的吗？",
          "en": "Were religion and science opposed at the time?"
        }
      },
      {
        "id": "line",
        "label": {
          "zh": "牛顿之后，科学和哲学的分界在哪里？",
          "en": "After Newton, where is the line between science and philosophy?"
        }
      }
    ],
    "routes": [
      {
        "id": "eve",
        "label": {
          "zh": "前夜",
          "en": "Before the moment"
        },
        "question": {
          "zh": "科学革命之前，人们如何解释世界？",
          "en": "How did people explain the world before the Scientific Revolution?"
        },
        "audience": {
          "zh": "想先理解旧世界观、再看它怎么松动的人。",
          "en": "Readers who want to understand the old worldview before seeing it loosen."
        },
        "mustCover": [
          {
            "zh": "旧体系的观测压力",
            "en": "Observational pressure on the old system"
          },
          {
            "zh": "封闭宇宙走向无限",
            "en": "From a closed cosmos to infinite space"
          },
          {
            "zh": "中世纪宇宙观的底稿",
            "en": "The medieval picture of the cosmos"
          }
        ],
        "slots": [
          {
            "zh": "体系压力",
            "en": "Pressure inside the old system"
          },
          {
            "zh": "宇宙观转变",
            "en": "The cosmological shift"
          },
          {
            "zh": "旧世界观复原",
            "en": "Reconstructing the old worldview"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "哥白尼革命",
              "en": "The Copernican Revolution"
            },
            "author": {
              "zh": "托马斯·库恩",
              "en": "Thomas Kuhn"
            },
            "reason": {
              "zh": "从哥白尼之前的天文学讲起，看旧体系内部的压力。",
              "en": "Starts with astronomy before Copernicus and shows the pressures inside the old system."
            }
          },
          {
            "title": {
              "zh": "从封闭世界到无限宇宙",
              "en": "From the Closed World to the Infinite Universe"
            },
            "author": {
              "zh": "亚历山大·柯瓦雷",
              "en": "Alexandre Koyré"
            },
            "reason": {
              "zh": "看宇宙观如何从封闭的球壳走向无限空间。",
              "en": "Shows how the cosmos moved from a closed sphere to infinite space."
            }
          },
          {
            "title": {
              "zh": "被弃的意象",
              "en": "The Discarded Image"
            },
            "author": {
              "zh": "C.S.刘易斯",
              "en": "C. S. Lewis"
            },
            "reason": {
              "zh": "复原中世纪人眼中的宇宙图景，读科学革命前先知道旧世界长什么样。",
              "en": "Reconstructs the medieval picture of the cosmos, so you know the old world before the revolution."
            }
          }
        ]
      },
      {
        "id": "event",
        "label": {
          "zh": "关键事件",
          "en": "The event"
        },
        "question": {
          "zh": "从哥白尼到牛顿，关键一步发生了什么？",
          "en": "What happened at the key steps from Copernicus to Newton?"
        },
        "audience": {
          "zh": "想读原始文本、看转折怎么发生的人。",
          "en": "Readers who want the primary texts and to see how the turn happened."
        },
        "mustCover": [
          {
            "zh": "日心说的体系起点",
            "en": "The starting point of heliocentrism"
          },
          {
            "zh": "新旧体系的争论",
            "en": "The debate between old and new systems"
          },
          {
            "zh": "数学化的完成",
            "en": "The mathematical synthesis"
          }
        ],
        "slots": [
          {
            "zh": "体系起点",
            "en": "The system's starting point"
          },
          {
            "zh": "对话与争论",
            "en": "Dialogue and debate"
          },
          {
            "zh": "数学综合",
            "en": "The mathematical synthesis"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "天体运行论",
              "en": "On the Revolutions of the Heavenly Spheres"
            },
            "author": {
              "zh": "尼古拉·哥白尼",
              "en": "Nicolaus Copernicus"
            },
            "reason": {
              "zh": "把地球移出宇宙中心，开启新的天文学。",
              "en": "Moves Earth from the center of the cosmos and opens a new astronomy."
            }
          },
          {
            "title": {
              "zh": "关于托勒密和哥白尼两大世界体系的对话",
              "en": "Dialogue Concerning the Two Chief World Systems"
            },
            "author": {
              "zh": "伽利略·伽利雷",
              "en": "Galileo Galilei"
            },
            "reason": {
              "zh": "用对话把新旧体系摆在一起争论。",
              "en": "Stages the old and new systems in a dialogue and lets them argue."
            }
          },
          {
            "title": {
              "zh": "自然哲学的数学原理",
              "en": "The Principia"
            },
            "author": {
              "zh": "艾萨克·牛顿",
              "en": "Isaac Newton"
            },
            "reason": {
              "zh": "用数学把新的宇宙观固定下来。",
              "en": "Fixes the new cosmology with mathematics."
            }
          }
        ]
      },
      {
        "id": "aftermath",
        "label": {
          "zh": "群体视角",
          "en": "Group perspectives"
        },
        "question": {
          "zh": "科学革命对不同的群体意味着什么？谁参与、谁被排除？",
          "en": "What did the Scientific Revolution mean for different groups? Who took part, and who was left out?"
        },
        "audience": {
          "zh": "想知道科学不只由天才推动、也由工匠、女性、移民和殖民地学者共同塑造的人。",
          "en": "Readers who want to see science shaped not only by geniuses but by artisans, women, migrants and colonial scholars."
        },
        "mustCover": [
          {
            "zh": "不同群体的参与",
            "en": "Participation by different groups"
          },
          {
            "zh": "知识流通的场所",
            "en": "Where knowledge circulated"
          },
          {
            "zh": "被排除在外的经验",
            "en": "Experiences left out of the story"
          }
        ],
        "slots": [
          {
            "zh": "工匠与仪器",
            "en": "Artisans and instruments"
          },
          {
            "zh": "性别与边缘群体",
            "en": "Gender and marginalized groups"
          },
          {
            "zh": "全球与殖民视角",
            "en": "Global and colonial perspectives"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "珠宝屋：伊丽莎白时代的伦敦与科学革命",
              "en": "The Jewel House: Elizabethan London and the Scientific Revolution"
            },
            "author": {
              "zh": "德博拉·哈克尼斯",
              "en": "Deborah E. Harkness"
            },
            "reason": {
              "zh": "把镜头从伟人转向工匠、仪器师和新移民，看知识如何在伦敦的作坊里长出来。",
              "en": "Turns from great men to artisans, instrument makers and immigrants, showing how knowledge grew in London's workshops."
            }
          },
          {
            "title": {
              "zh": "女性、科学与医学 1500–1700",
              "en": "Women, Science, and Medicine 1500–1700"
            },
            "author": {
              "zh": "琳内特·亨特、莎拉·赫顿",
              "en": "Lynette Hunter & Sarah Hutton"
            },
            "reason": {
              "zh": "补上女性参与医疗、炼金与自然研究的经验，看到科学革命中被忽略的一半。",
              "en": "Restores women's involvement in medicine, alchemy and natural inquiry—the half of the revolution often left out."
            }
          },
          {
            "title": {
              "zh": "全球视野下的科学革命",
              "en": "The Scientific Revolution in Global Perspective"
            },
            "author": {
              "zh": "威廉·伯恩斯",
              "en": "William E. Burns"
            },
            "reason": {
              "zh": "把科学革命放回全球贸易、殖民与知识交流，避免只写欧洲内部。",
              "en": "Places the revolution within global trade, colonialism and knowledge exchange, avoiding a purely European story."
            }
          }
        ]
      },
      {
        "id": "memory",
        "label": {
          "zh": "关联延伸",
          "en": "Connections and comparisons"
        },
        "question": {
          "zh": "科学革命和哪些事件、结构或后续变化相连？",
          "en": "What events, structures or later changes is the Scientific Revolution connected to?"
        },
        "audience": {
          "zh": "想跳出单一事件、看科学革命如何接上启蒙、工业革命与更长历史的人。",
          "en": "Readers who want to move beyond the single event and see how it connects to the Enlightenment, the Industrial Revolution and longer history."
        },
        "mustCover": [
          {
            "zh": "与前后事件的联系",
            "en": "Links to earlier and later events"
          },
          {
            "zh": "长期影响与结构变化",
            "en": "Long-term impact and structural change"
          },
          {
            "zh": "可比较的历史案例",
            "en": "Comparable historical cases"
          }
        ],
        "slots": [
          {
            "zh": "印刷与知识网络",
            "en": "Print and knowledge networks"
          },
          {
            "zh": "启蒙与后续科学",
            "en": "The Enlightenment and later science"
          },
          {
            "zh": "比较与长时段",
            "en": "Comparison and the long view"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "作为变革动因的印刷机",
              "en": "The Printing Press as an Agent of Change"
            },
            "author": {
              "zh": "伊丽莎白·爱森斯坦",
              "en": "Elizabeth L. Eisenstein"
            },
            "reason": {
              "zh": "解释印刷术如何改变知识的复制、传播与争论，是理解科学革命外溢影响的入口。",
              "en": "Explains how print changed the copying, circulation and contestation of knowledge—a way into the revolution's wider effects."
            }
          },
          {
            "title": {
              "zh": "启蒙运动：非常简明导论",
              "en": "The Enlightenment: A Very Short Introduction"
            },
            "author": {
              "zh": "约翰·罗伯逊",
              "en": "John Robertson"
            },
            "reason": {
              "zh": "看科学革命如何进入十八世纪的公共理性、宗教争论与政治想象。",
              "en": "Shows how the revolution entered eighteenth-century public reason, religious debate and political imagination."
            }
          },
          {
            "title": {
              "zh": "科学革命与现代科学的起源",
              "en": "The Scientific Revolution and the Origins of Modern Science"
            },
            "author": {
              "zh": "约翰·亨利",
              "en": "John Henry"
            },
            "reason": {
              "zh": "把事件放回现代科学形成的长线，讨论它与后续科学的关系。",
              "en": "Places the event in the long formation of modern science and discusses its relation to later science."
            }
          }
        ]
      }
    ]
  },
  {
    "id": "displacement",
    "kind": "resonance",
    "title": {
      "zh": "异乡飘零",
      "en": "Far from home"
    },
    "kicker": {
      "zh": "情感共鸣 · 离乡者的共同经验",
      "en": "Emotional resonance · The shared experience of leaving home"
    },
    "overview": {
      "zh": "离开故乡之后，人会在新的地方重新学习生活，也会不断回头确认自己从哪里来。先让作品陪你进入这种经验，再看别人怎么经历它、怎么命名它，最后决定怎么带着它生活。",
      "en": "After leaving home, you relearn how to live somewhere new while repeatedly looking back to confirm where you came from. Let works accompany you into the experience, see how others live and name it, then decide how to live with it."
    },
    "hotQuestions": [
      {
        "id": "homesick",
        "label": {
          "zh": "想家到底是在想什么？",
          "en": "What is homesickness really about?"
        }
      },
      {
        "id": "root",
        "label": {
          "zh": "在异乡扎根，要付出什么代价？",
          "en": "What does it cost to put down roots far from home?"
        }
      },
      {
        "id": "memory",
        "label": {
          "zh": "故乡记忆是安慰，还是负担？",
          "en": "Is the memory of home a comfort or a burden?"
        }
      }
    ],
    "routes": [
      {
        "id": "hit",
        "label": {
          "zh": "先被击中",
          "en": "Start with what hits you"
        },
        "question": {
          "zh": "哪些作品能让你先进入异乡的经验？",
          "en": "Which works let you enter the experience of being far from home first?"
        },
        "audience": {
          "zh": "不想先分析、想先被作品接住的人。",
          "en": "Readers who do not want analysis first, but to be caught by a work."
        },
        "mustCover": [
          {
            "zh": "城市里的异乡人",
            "en": "Outsiders in the city"
          },
          {
            "zh": "远方生活的日常",
            "en": "Everyday life far away"
          },
          {
            "zh": "回不去的故乡街道",
            "en": "A home street you cannot return to"
          }
        ],
        "slots": [
          {
            "zh": "城市异乡人",
            "en": "Outsiders in the city"
          },
          {
            "zh": "远方日常",
            "en": "Daily life far away"
          },
          {
            "zh": "回不去的街",
            "en": "The street left behind"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "纽约客",
              "en": "New Yorkers"
            },
            "author": {
              "zh": "白先勇",
              "en": "Pai Hsien-yung"
            },
            "reason": {
              "zh": "写几个在纽约的异乡人，如何被城市接住又推开。",
              "en": "Follows a few outsiders in New York, caught and pushed away by the city."
            }
          },
          {
            "title": {
              "zh": "撒哈拉的故事",
              "en": "Stories of the Sahara"
            },
            "author": {
              "zh": "三毛",
              "en": "Sanmao"
            },
            "reason": {
              "zh": "把在远方生活的日常写成轻快又寂寞的记录。",
              "en": "Turns everyday life far away into a light yet lonely record."
            }
          },
          {
            "title": {
              "zh": "米格尔街",
              "en": "Miguel Street"
            },
            "author": {
              "zh": "V.S.奈保尔",
              "en": "V. S. Naipaul"
            },
            "reason": {
              "zh": "用一条街写一群回不了故乡的人。",
              "en": "Uses one street to write a group of people who cannot return home."
            }
          }
        ]
      },
      {
        "id": "others",
        "label": {
          "zh": "他人的经验",
          "en": "Others' experience"
        },
        "question": {
          "zh": "不同处境的人如何经历离乡与漂泊？",
          "en": "How do people in different situations experience leaving home?"
        },
        "audience": {
          "zh": "想从别人的生活里理解异乡经验的人。",
          "en": "Readers who want to understand displacement through other lives."
        },
        "mustCover": [
          {
            "zh": "跨国家政工的处境",
            "en": "The situation of transnational domestic workers"
          },
          {
            "zh": "城市零工的日常",
            "en": "The everyday life of gig workers"
          },
          {
            "zh": "阶层迁升后的回望",
            "en": "Looking back after class mobility"
          }
        ],
        "slots": [
          {
            "zh": "跨国移民劳工",
            "en": "Transnational migrant labor"
          },
          {
            "zh": "城市零工",
            "en": "Urban gig work"
          },
          {
            "zh": "离开又回来的人",
            "en": "Someone who left and returned"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "跨国灰姑娘：当东南亚帮佣遇上台湾新富家庭",
              "en": "Global Cinderellas: Migrant Domestics and Newly Rich Employers in Taiwan"
            },
            "author": {
              "zh": "蓝佩嘉",
              "en": "Pei-Chia Lan"
            },
            "reason": {
              "zh": "跟着跨境家政工进入雇主家庭，看性别、阶层与国籍如何叠在一起。",
              "en": "Follows migrant domestic workers into their employers' homes, showing how gender, class and nationality stack."
            }
          },
          {
            "title": {
              "zh": "我在北京送快递",
              "en": "Delivering Packages in Beijing"
            },
            "author": {
              "zh": "胡安焉",
              "en": "Hu Anyan"
            },
            "reason": {
              "zh": "记录一个异乡打工者在北京的日常与漂泊感。",
              "en": "Records the daily life and drifting of a migrant worker in Beijing."
            }
          },
          {
            "title": {
              "zh": "回归故里",
              "en": "Returning to Reims"
            },
            "author": {
              "zh": "迪迪埃·埃里蓬",
              "en": "Didier Eribon"
            },
            "reason": {
              "zh": "一个离开工人阶层的人回到故乡，重新看清阶层如何塑造了离开与羞耻。",
              "en": "A man who left the working class returns home and sees how class shaped both his departure and his shame."
            }
          }
        ]
      },
      {
        "id": "name",
        "label": {
          "zh": "理解与命名",
          "en": "Understand and name"
        },
        "question": {
          "zh": "「异乡人」的经验该怎么理解、怎么命名？",
          "en": "How do you understand and name the experience of being an outsider?"
        },
        "audience": {
          "zh": "想理解自己的处境、而不是急着摆脱它的人。",
          "en": "Readers who want to understand their situation rather than rush to escape it."
        },
        "mustCover": [
          {
            "zh": "落脚城市如何形成",
            "en": "How arrival cities form"
          },
          {
            "zh": "乡土社会的关系结构",
            "en": "The social structure of home"
          },
          {
            "zh": "失去居所的结构性原因",
            "en": "Structural causes of losing a home"
          }
        ],
        "slots": [
          {
            "zh": "迁移社会学",
            "en": "The sociology of migration"
          },
          {
            "zh": "乡土社会",
            "en": "Rural society"
          },
          {
            "zh": "住房与驱逐",
            "en": "Housing and eviction"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "落脚城市",
              "en": "Arrival City"
            },
            "author": {
              "zh": "道格·桑德斯",
              "en": "Doug Saunders"
            },
            "reason": {
              "zh": "把移民落脚的过程命名为「落脚城市」，解释扎根如何发生。",
              "en": "Names the process of arrival as the “arrival city” and explains how roots take hold."
            }
          },
          {
            "title": {
              "zh": "乡土中国",
              "en": "From the Soil"
            },
            "author": {
              "zh": "费孝通",
              "en": "Fei Xiaotong"
            },
            "reason": {
              "zh": "用「差序格局」说清故乡社会的关系结构，才知道自己离开的是什么。",
              "en": "Uses the “differential mode of association” to explain the social structure of home, so you know what you left."
            }
          },
          {
            "title": {
              "zh": "扫地出门：美国城市的贫穷与拥有者",
              "en": "Evicted: Poverty and Profit in the American City"
            },
            "author": {
              "zh": "马修·德斯蒙德",
              "en": "Matthew Desmond"
            },
            "reason": {
              "zh": "把失去住所写成结构问题：驱逐如何一次次把人推出城市生活。",
              "en": "Frames the loss of housing as structure: how eviction keeps pushing people out of city life."
            }
          }
        ]
      },
      {
        "id": "live",
        "label": {
          "zh": "带着它生活",
          "en": "Live with it"
        },
        "question": {
          "zh": "读完之后，怎么在异乡继续生活？",
          "en": "After reading, how do you keep living far from home?"
        },
        "audience": {
          "zh": "已经在异乡生活、想找到自己节奏的人。",
          "en": "Readers already living away from home who want to find their own rhythm."
        },
        "mustCover": [
          {
            "zh": "两种生活之间的选择",
            "en": "Choosing between two lives"
          },
          {
            "zh": "在异乡经营日常",
            "en": "Building a daily life abroad"
          },
          {
            "zh": "没有固定居所的生活",
            "en": "Life without a fixed home"
          }
        ],
        "slots": [
          {
            "zh": "扎根与回返",
            "en": "Roots and return"
          },
          {
            "zh": "异乡生活",
            "en": "Life abroad"
          },
          {
            "zh": "在路上",
            "en": "On the road"
          }
        ],
        "books": [
          {
            "title": {
              "zh": "布鲁克林",
              "en": "Brooklyn"
            },
            "author": {
              "zh": "科尔姆·托宾",
              "en": "Colm Tóibín"
            },
            "reason": {
              "zh": "写一个移民在异乡扎根、又必须选择回不回去。",
              "en": "Follows an emigrant putting down roots abroad while having to choose whether to return."
            }
          },
          {
            "title": {
              "zh": "走出非洲",
              "en": "Out of Africa"
            },
            "author": {
              "zh": "凯伦·布里克森",
              "en": "Karen Blixen"
            },
            "reason": {
              "zh": "写一个人在异乡经营生活，最后带着记忆离开。",
              "en": "Writes a life built in a foreign land, ending with leaving and keeping the memory."
            }
          },
          {
            "title": {
              "zh": "无依之地",
              "en": "Nomadland: Surviving America in the Twenty-First Century"
            },
            "author": {
              "zh": "杰西卡·布鲁德",
              "en": "Jessica Bruder"
            },
            "reason": {
              "zh": "记录一群把车当家的人，看没有固定居所的生活如何被组织起来。",
              "en": "Follows people who live in vehicles, showing how life without a fixed home gets organized."
            }
          }
        ]
      }
    ]
  }
];

export function findExampleMap(id: string): ExampleMap | undefined {
  return EXAMPLE_MAPS.find((map) => map.id === id);
}

// 与 demo 版一致：按六类模板顺序展示，而不是按数据录入顺序
const KIND_ORDER: MapTemplateKind[] = [
  "field",
  "skill",
  "question",
  "history",
  "resonance",
  "genre",
];

EXAMPLE_MAPS.sort(
  (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
);
