# FolioThread Demo（体验版）

[English](README.md) · 简体中文

[FolioThread](https://github.com/kaili-works/folio-thread) 的纯前端预览版：无需账号、服务器或安装。
直接打开 <https://kaili-works.github.io/folio-thread/>。

所有内容都留在这个浏览器里。AI 操作（调整书单、翻译章节）使用你自己的 DeepSeek 或 OpenAI key，
只存在当前标签页。首次访问默认英文并自动弹出操作指南。主题页从空状态开始，可打开 6 张示例
阅读地图，从路线里挑书。体验版只保留阅读地图流程；正式版还提供「极简书单」，一步直接出书单。
上传的 EPUB 按书名自动匹配书单中的书，匹配不上可以手动绑定。只有《The Man of the Crowd》
附带样章，其余书需要自备 EPUB。

## 与正式版的差异

| | 体验版 | 正式版 |
| --- | --- | --- |
| 数据位置 | 浏览器 IndexedDB | 你自己的 Supabase 项目，按账号隔离 |
| 登录与同步 | 无 | 邮箱登录，多设备 |
| AI 调用 | 浏览器直连 DeepSeek / OpenAI，用你的 key | 服务端 key，统一走 API 路由 |
| 书单生成 | 仅阅读地图：先看路线再挑书 | 阅读地图，或「极简书单」一步出书单 |
| 推荐机制 | 每条路线由 AI 从 5 本候选里直接选 3 本；不会自动重新规划，也没有延伸阅读 | 先从 10–12 本全局候选里选书；每路 2–3 本；自动去重、重新规划，并附延伸阅读 |
| 微信读书 | 未包含 | 可选集成 |
| 听书 | 仅浏览器内置语音 | Azure → 本机 edge-tts → 百度 → 浏览器 |
| 统计 | 基于本机数据的进度与笔记 | 阅读时长、预算缺口、30 天趋势 |
| 领域复盘 | 未包含 | 按领域归类所有书单 |
| PWA / 离线 | 未包含 | 可安装，离线外壳 |
| 单书体积 | 20 MB | 无此限制 |
| 数据持久性 | 清除站点数据即全部丢失 | 保存在你的数据库里 |

因为推荐机制不同，同一个主题在体验版和正式版里可能得到不同的地图与书单。

需要账号、同步、微信读书链接或服务端听书，请自部署正式版：
<https://github.com/kaili-works/folio-thread>（默认分支 `open-source`），其 README 有 5 分钟
部署步骤。

## 源码与分支

本目录位于 `demo-static` 分支，自 `v0.3.0` 拉出，不合并回主线。该分支其余部分是冻结在
v0.3.0 的正式版应用代码，保留它只是为了让体验版通过 `@` 别名只读复用几个模块：
`src/app/globals.css`、`src/components/Icon.tsx`、`src/lib/epub/parser.ts`、
`src/lib/ai-locale.ts`、`src/i18n/locale.ts`。页面组件、数据层与体验版文案由体验版自己维护。
共享模块的修复先在 `open-source` 落地，再 rebase / cherry-pick 到本分支。

本地运行需要同时在仓库根目录和 `demo/` 下安装依赖：复用模块的依赖是从根目录 `node_modules`
解析的。推送到 `demo-static` 后由 [`pages.yml`](../.github/workflows/pages.yml) 构建 `demo/`
并发布到 GitHub Pages。

## 存储与 key

体验版数据放在三个 IndexedDB：`ft_demo_books`（书籍与解析后的正文）、`ft_demo_content`
（主题、清单项、进度）、`ft_demo_ai`（译文与笔记）。AI key 只写 `sessionStorage`，关闭标签页
即失效；provider、模型、语言与阅读偏好写 `localStorage`。存储配额有限，Safari 更紧，大书可能
写入失败。

## 安全

构建时注入 `<meta>` CSP：只允许同源资源与到 `api.deepseek.com` / `api.openai.com` 的连接。
页面没有第三方脚本，EPUB 正文按白名单清洗，外链必须是 `http(s)` 且在新窗口打开。

静态页面里填的 key 对页面自身永远可见。体验版靠 CSP 和只存内存来降低暴露面，但不要使用你在意
的 key。GitHub Pages 无法下发响应头，`frame-ancestors` 这类指令写在 `<meta>` 里不生效。
