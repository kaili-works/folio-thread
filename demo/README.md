# FolioThread Demo（体验版）

纯前端演示站，独立于主线的 `open-source` 分支。目标是让没有服务器、没有账号的人打开就能走完
「主题 → 书单 → 今日份额 → 读一章」。

线上体验：<https://kaili-works.github.io/folio-thread/>（直接打开，无需安装；数据只存在本机浏览器）。
首次访问默认英文并自动弹出操作指南；主题页从空状态开始，可在「书单市集」复制预置书单。

## 运行与构建

```bash
cd demo
npm install
npm run dev      # 本地开发（5173）
npm run build    # tsc --noEmit + vite build
npm run preview  # 预览构建产物
```

部署由 `.github/workflows/pages.yml` 完成：推 `demo-static` 分支后构建 `demo/` 并发布到
GitHub Pages。项目站点在子路径下，工作流会传 `VITE_BASE=/<repo>/`。

## 本地存储

| 库 | 内容 |
| --- | --- |
| `ft_demo_books` v1 | 书库元数据 + 解析后的正文 |
| `ft_demo_content` v1 | 主题 / 清单项 / 阅读进度 |
| `ft_demo_ai` v1 | 段落译文（按书 + 章 + 段 + 语言 + 模型缓存）与本地笔记 |

刻意拆成三个库：给已有库加 store 需要升版本，而版本升级会被旧标签页阻塞。

其他键：`ft_demo_locale`（localStorage）、`ft_demo_reader_prefs`（localStorage）、
`ft_demo_ai_provider` / `ft_demo_ai_model`（localStorage）、`ft_demo_ai_key`（**sessionStorage**）。

## AI 与安全

- 只支持 OpenAI 兼容协议，目前内置 DeepSeek（默认）与 OpenAI 两个 provider。
- Key 只写 `sessionStorage`，关闭标签页即失效，不落盘、不上传；界面有明确提示。
- 构建时由 `vite.config.ts` 注入 `<meta>` CSP：只允许本站脚本、本站/data/blob 资源，
  以及 `api.deepseek.com` / `api.openai.com` 两个连接目标。CSP 只在 build 生效，
  dev 下 Vite 需要内联脚本与 HMR。
- 正文 HTML 走主线的白名单清洗；图片只渲染 EPUB 内部资源；外链仅 `http(s)` 且新窗口打开。
- GitHub Pages 不能下发真响应头，`frame-ancestors` 之类在 `<meta>` 中无效；
  接真实 key 前应换到可设响应头的托管（Cloudflare Pages / Netlify）。

## 已知边界

- 无账号、云端同步、多设备、微信读书；统计只覆盖本机数据；听书只用浏览器内置语音，不接 edge-tts / Azure。
- 单本 EPUB 上限 20 MB；IndexedDB 配额有限，清站点数据会丢失全部本地数据。
- 主题页默认空状态；「书单市集」提供 3 份预置书单，复制后才写入本地。仅《人群中的人》附带公版样章，其余需自备 EPUB。示例书为 Poe《The Man of the Crowd》（英文公版）。
- 页面、数据层、demo 文案是体验版自己的；`src/lib/epub/parser.ts`、`ai-locale.ts`、
  `domains.ts`、`components/Icon.tsx`、`app/globals.css` 以只读方式复用主线，
  主线修 bug 后需要 `rebase` / cherry-pick 同步。

## 进度

- S0：Vite 工程骨架、书单市集、Pages 工作流
- S1：EPUB 浏览器解析、IndexedDB 书库、阅读器
- S2：主题绑定、今日份额切片、完成勾选与重算
- S3：自备 key（换书 / 生成知识点 / 逐段翻译）、浏览器听书、本地笔记
- S4：CSP、首屏体积、提示文案、验收
