<h1 align="center">
  <img src="./public/icon.svg" alt="" width="72"><br>
  FolioThread · 页脉研读
</h1>

<p align="center">
  <strong>把你感兴趣的研究主题，变成每天读得完的阅读计划。</strong><br>
  给想系统进入陌生领域或学习新技能、却不知道该从哪本书读起的人：AI 帮你建立全景式阅读地图，与你一起制定书单，再根据你的阅读习惯拆成每天读得完的章节。
</p>

<p align="center">
  <a href="https://github.com/kaili-works/folio-thread/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/kaili-works/folio-thread?label=release&amp;color=4f6a55"></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-4f6a55">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-4f6a55">
  <img alt="Self-hosted" src="https://img.shields.io/badge/deploy-self--hosted-4f6a55">
  <a href="https://kaili-works.github.io/folio-thread/"><img alt="Live demo" src="https://img.shields.io/badge/demo-live-4f6a55"></a>
</p>

<p align="center">
  <a href="https://kaili-works.github.io/folio-thread/"><strong>在线体验</strong></a> ·
  <a href="#功能">功能</a> ·
  <a href="#它怎么工作">它怎么工作</a> ·
  <a href="#五分钟开始">五分钟开始</a> ·
  <a href="#部署方式">部署</a> ·
  <a href="#导入书籍">导入书籍</a> ·
  <a href="CHANGELOG.md">更新日志</a>
</p>

<p align="center">
  <img src="./docs/media/social-preview-zh.png" alt="FolioThread：研读向导与执行工具" width="920">
</p>

## 为什么做这个

不管是想系统了解一个陌生领域、学习一项技能，还是想专注研究一个特定问题，我们缺的往往不是「书单」，而是一条能走完的路：先读什么、按什么顺序读、每天读多少。

现有的工具各自解决了其中一段——推荐书单、沉浸阅读、时长统计、笔记复盘——但很少把它们串成一条完整流程。FolioThread 尝试补上这条链路：**规划（阅读地图）→ 拆解（每日阅读包）→ 阅读（阅读器）→ 复盘（领域与时长）**。

> **这是一个自部署项目。** 你需要自己的 Supabase 项目和一个 LLM API key（DeepSeek 或任意 OpenAI 兼容服务）；微信读书 key 可选，不配置也能正常使用。下面的「五分钟开始」可以直接跑起来。
>
> 只想先看看？打开[在线体验](https://kaili-works.github.io/folio-thread/)，无需账号和服务器，数据只留在浏览器里。

## 在线体验

<https://kaili-works.github.io/folio-thread/>

纯前端版本：无需账号、服务器或安装。主题、书籍、笔记和设置都保存在浏览器本地；AI 功能需要填入自己的 DeepSeek / OpenAI key（只存在当前标签页）。首次打开会显示操作指南。源码在 [`demo-static`](https://github.com/kaili-works/folio-thread/tree/demo-static) 分支。

与下方需自部署的完整版相比，体验版没有账号与同步、不含微信读书，听书仅限浏览器内置语音；它是预览，不是在线服务，清除站点数据即全部丢失。逐项差异见[体验版 README](https://github.com/kaili-works/folio-thread/blob/demo-static/demo/README.md)。

## 功能

| | |
|---|---|
| **阅读地图** | 输入一个主题，先由大模型生成一张全景的阅读地图：包含 3–4 条不同角度的阅读路线，每条 2–3 本书；可跨路线pick书目来组合成阅读书单。 |
| **极简书单** | 不想看路线时，AI 一步生成由浅入深的书单。 |
| **书单管理** | 书单本身可以设为优先、搁置或删除；单本书目也可以调整顺序、换书、搁置，或切换到阅读地图继续选书。 |
| **灵感地图** | 内置 6 张示例阅读地图和精选书单，可直接采用，也可跨路线挑书新建书单。 |
| **私有书库** | 上传自己的 EPUB，书库会自动列出书单里还缺哪些书；配置微信读书 key 后可直达对应书目。 |
| **今日阅读** | 按每日预算和阅读速度切出今天要读的章节，多份书单可以同时推进；在微信读书中阅读时，可按阅读时长自动计算当天进度。 |
| **阅读器** | 章节打卡、段落翻译、听书（可配背景音）、段落笔记；PWA 支持离线打开。 |
| **统计** | 阅读器以 30 秒心跳记录前台阅读时间，统计今日/预算缺口、30 天趋势和书单完成率。领域复盘把所有主题按领域分篮，看清自己在探索哪些方向。 |

## 它怎么工作

```
主题 ──▶ 阅读地图 ──▶ 书单 ──▶ 今日阅读包 ──▶ 阅读器 / 统计
        （生成路线） （勾选 / 极简） （按预算切片） （打卡与复盘）
```

主题、书单、进度和笔记都写进你自己的 Supabase；浏览器端只保留登录态和 PWA 缓存。阅读地图、极简书单、书目调整、阅读器翻译、领域自动归类等会调用 AI；可以设置 AI 调用上限。

## 五分钟开始

### 1. 建库

1. 新建一个 Supabase 项目。
2. 打开 **SQL Editor**，整段执行 [`database/init.sql`](database/init.sql)（已合并 `database/` 下的全部迁移，无需逐个执行）。
3. 打开 **Storage**，新建一个**私有** bucket，名字必须是 `shared`。
4. 打开 **Authentication → Providers → Email**，关闭 **Confirm email**（否则注册后无法直接登录）。

<details>
<summary>已有环境升级</summary>

按编号顺序执行 `database/` 中尚未执行的迁移：

- 0.3.x → 0.4.0：`0011`–`0014`（地图字段、`entry_mode`、领域约束、AI 用量）
- 0.4.x → 0.5.0：`0015_ai_usage_quota_rpc.sql`（只在设置 `AI_DAILY_LIMIT_PER_USER` 时必需）

执行完运行 `notify pgrst, 'reload schema';`。新库直接用 `init.sql` 即可。
</details>

### 2. 配置环境变量

```bash
cp .env.example .env.local
```

至少填写这三项（Supabase Dashboard → Project Settings → API）：

```ini
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

`NEXT_PUBLIC_SUPABASE_URL` 只需要填到域名（`https://<ref>.supabase.co`），不要带 `/rest/v1/`。其余变量都是可选的，缺失时会自动降级。

### 3. 启动

```bash
npm ci
npm run dev
```

打开 <http://localhost:3000>，注册账号并创建第一个主题。想在手机或平板上调试，见下方「部署方式」里的局域网说明。

### 4. 自检

```bash
npm run doctor                          # 环境变量 + 核心表 + 关键列 + 配额函数
curl "localhost:3000/api/health?db=1"   # 页面运行后再查一次
```

`npm run doctor` 会明确告诉你缺哪个变量、表、列或函数；缺表按提示执行 `init.sql` 或对应迁移。

## 部署方式

| 方式 | 命令 | 说明 |
|---|---|---|
| **Docker** | `docker compose up --build` | 镜像不含 Python，免费 edge-tts 默认关闭；`WITH_EDGE_TTS=1` 可开启（约 +70 MB）。`NEXT_PUBLIC_*` 在构建时内联，修改后必须重建。 |
| **本地** | `npm ci && npm run build && npm start` | 监听 3000 端口；远程访问可用 Tailscale，手机可「添加到主屏幕」作为 PWA。 |

两者都需要先准备好 `.env` / `.env.local`。容器健康检查会请求 `/api/health`，缺必需变量时返回 unhealthy。

局域网调试：在 `.env.local` 增加 `DEV_ALLOWED_ORIGINS=<你的 IP>`，否则 Next 会拦截跨源资源，页面白屏。

## 导入书籍

仓库**不包含任何书籍正文或封面**，导入的 EPUB 只写入你自己的 Supabase 项目和 Storage。

- **界面导入**：书库上传区支持一次选择或拖入多个 EPUB，逐本上传并汇总结果。
- **目录导入**：

```bash
# 递归扫描目录，导入其中所有 EPUB
npm run import -- ./path/to/books <owner_user_id>

# 或按账号邮箱查找
npm run import -- ./path/to/books --email you@example.com
```

脚本会跳过隐藏文件和 `done/` 目录，按文件哈希跳过已入库的书，导入成功后把文件移入 `done/` 并保留相对路径。Calibre 的书库目录可以直接作为输入。

## 可选集成

| 变量 | 缺失时的行为 |
|---|---|
| `AI_API_KEY` / `DEEPSEEK_API_KEY` | 生成或重新生成书单返回 **503**，不提供兜底；翻译与主题归类不可用 |
| `WEREAD_API_KEY` | 不显示微信读书链接与标记；主题页会提示配置 |
| `AI_DAILY_LIMIT_PER_USER` | 不限制每日 AI 次数；设置后按账号限流，超限返回 429 |
| `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` | 跳过 Azure，语音依次尝试 edge-tts → 百度 → 浏览器语音 |
| `EDGE_TTS_DISABLED=1` | 关闭本地 edge-tts，继续尝试 Azure / 百度 |

文本生成走 OpenAI 兼容的 `/chat/completions`，默认 DeepSeek。要换服务，只需设置：

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com/chat/completions
AI_MODEL=deepseek-flash
```

Qwen、GLM、Kimi、SiliconFlow、本地 Ollama / vLLM 等同理，填入兼容地址和模型名即可；旧版的 `DEEPSEEK_*` 变量仍然可用。

## 项目结构

```
src/app/          页面与 API 路由
src/lib/          阅读地图、今日包、配额、EPUB 解析
database/         迁移文件与合并后的 init.sql
tests/            单元测试与阅读地图评测
scripts/          导入、构建、自检脚本
public/           图标与 PWA 资源
```

## 已知限制

- 限流是进程内实现，只对单实例有效；多实例部署需要换成共享存储。
- 应用不负责数据库备份，备份与恢复由部署者自行处理。
- AI 生成的书单、译文和知识点可能出错，请自行判断。
- 本地阅读只支持 EPUB；排版不如专业阅读器，对排版要求高的话可能会失望。
- 不预置任何书籍资源，所有书都需要你自己上传，或通过微信读书跳转阅读。

## 这个项目是怎么做出来的

这是一个 vibe-coding 项目。人负责产品方向、信息架构、视觉、文案、验收标准和真机测试；大部分 TypeScript / React 代码、样式、双语文案和 Playwright mock 验收脚本，是在这些约束下由 AI 助手完成的。

每次改动都会经过 `tsc`、`next build`、单元测试和 HTTP 冒烟检查；AI 写的代码仍可能藏 bug，发现问题欢迎提 Issue 或 PR。

## 许可证

代码以 [MIT](LICENSE) 发布。第三方背景音乐不随仓库分发，来源与许可见 [NOTICE](NOTICE)；仓库内的兜底音频由 `scripts/make_audio.py` 合成，以 CC0 发布。

MIT 只覆盖源代码，不包含「FolioThread / 页脉研读」的名称、logo 与图标。欢迎 fork 和修改，但请使用自己的名称与品牌，不要将修改版当作官方项目发布。

更新记录见 [CHANGELOG.md](CHANGELOG.md)，安全策略见 [SECURITY.md](SECURITY.md)。
