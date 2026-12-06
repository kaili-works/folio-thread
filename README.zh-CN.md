# FolioThread · 页脉研读

[English](README.md) · 简体中文

## 一个为跨领域学习者设计的 AI 阅读规划工具：

它适合那些想在一个或多个陌生领域系统性探索但不知从何下手的阅读者，AI 会根据你的需求定制由浅入深的书单，并根据你的时间预算把书拆成每天读得完的份额。

> **这是一个自部署项目。** 你需要准备自己的 Supabase 项目、语言大模型 key（如 DeepSeek）及微信读书 API Key（可选，没有也不影响使用），按下面的 Quick start 大约 5 分钟可以跑起来。
>
> 只想先看看效果？可以直接打开[纯前端体验版](https://kaili-works.github.io/folio-thread/)：无需账号与服务器，数据只留在浏览器里。

## 在线体验

<https://kaili-works.github.io/folio-thread/>

纯前端版本：无需账号、服务器或安装。主题、书籍、笔记和设置都保存在浏览器本地；AI 功能需要填入自己的 DeepSeek / OpenAI key（只存在当前标签页）。首次打开会显示操作指南。源码在 [`demo-static`](https://github.com/kaili-works/folio-thread/tree/demo-static) 分支。

与下方需自部署的完整版相比，体验版没有账号与同步、不含微信读书，听书仅限浏览器内置语音；它是预览，不是在线服务，清除站点数据即全部丢失。逐项差异见[体验版 README](https://github.com/kaili-works/folio-thread/blob/demo-static/demo/README.md)。

## 为什么做这个

在AI时代，我们经常需要进行跨领域的快速学习。常见阅读工具已经在「推荐书目」「沉浸式阅读体验」「记录」「监督」「复盘」等方面做的很好，但也许我们还需要一个工具把各种零散的功能拼装起来，在一个应用中完成“规划向导-拆解任务-每日阅读”的完整链条。


## 核心功能

- **AI 阅读规划**：给出一句主题，可先让 AI 搭一张「阅读地图」，从几条阅读路线中挑书组成书单；想省事也可以选「极简书单」，一步到位直接出书单。生成后还能用一句话整体重排、单独换书或调整顺序。
- **灵感地图**：内置示例阅读地图与精选书单。可以按路线跨图挑书新建书单，也可以直接使用一份搭配好的现成书单。
- **私有书库**：你可以根据书单中的书目自行收集相应的 EPUB 格式电子书并上传书库。书库会同时列出书单里还没上传的书（待补充），上传后回到主题页刷新即可自动匹配。对于拥有微信读书账号的用户，若你愿意配置微信读书 API Key，系统也支持直接跳转微信读书（避免找书的麻烦，但实际上对于某些领域的专业书籍，微信读书也不一定有，还得自己去找书）。
- **今日阅读包**：按每日阅读预算与阅读速度把书单中已上传的书籍切出今天该读的章节（其余隐藏），直到整个书单读完（支持多书单同步推进）。
- **打卡式阅读器**：读完一章打个卡，系统就能够追踪你的进度并更新每日份额，阅读器还支持外文书籍AI 翻译、听书（可附加背景音乐）、笔记功能。不过若你排版效果有很高的要求，FolioThread可能会让你失望。
- **领域复盘**：系统会对所有阅读书单进行领域归类与可视化，让你清晰看到自己正在或已经探索的知识版图。
- **阅读时长复盘**：阅读器每 30 秒记录一次前台阅读时长，统计页给出今日实际与每日预算的缺口、近 30 天趋势，以及按书单汇总的章节完成率。

## 演示

<p align="center">
  <img src="docs/media/zh-create-theme.gif" width="360" alt="新建主题，生成阅读地图并挑书，可切换列表 / 路径" />
  <img src="docs/media/zh-adjust-list.gif" width="360" alt="书单微调：下移、换一本、搁置并确认" />
</p>
<p align="center"><sub>1 · 新建主题，生成阅读地图并挑书，可切换列表 / 路径　　2 · 书单微调：下移、换一本、搁置后确认</sub></p>

<p align="center">
  <img src="docs/media/zh-upload-library.gif" width="360" alt="上传 EPUB 到书库" />
  <img src="docs/media/zh-today-reading.gif" width="360" alt="生成今日阅读包" />
</p>
<p align="center"><sub>3 · 上传 EPUB 到书库　　4 · 生成今日阅读包</sub></p>

<p align="center">
  <img src="docs/media/zh-reader-finish.gif" width="360" alt="阅读器完成本章并进入下一章" />
  <img src="docs/media/zh-stats-domain.gif" width="360" alt="统计页领域篮子与书单卡片" />
</p>
<p align="center"><sub>5 · 读完点「完成本章」，进入下一章　　6 · 统计页按领域复盘，点卡片展开书单</sub></p>

以「具身智能」为例，演示数据为本地 mock，不对应真实账号。

## Quick start（约 5 分钟）

### 1. 建库（Supabase）

1. 新建一个 Supabase 项目。
2. 打开 **SQL Editor**，整段执行 [`database/init.sql`](database/init.sql)（已合并 `database/` 下的全部迁移，无需逐个执行）。
3. 打开 **Storage**，新建一个 **私有** bucket，名字必须是 `shared`。
4. 打开 **Authentication → Providers → Email**，关闭 **Confirm email**（否则注册后无法直接登录）。

> **已有环境升级**：按编号顺序执行 `database/` 中尚未执行的迁移；从 0.3.x 升到 0.4.0 需要 `0011_themes_entry_map.sql`、`0012_themes_entry_mode.sql`、`0013_theme_domain_keys.sql` 与 `0014_ai_usage_daily.sql`，从 0.4.x 升到 0.5.0 需要 `0015_ai_usage_quota_rpc.sql`，之后执行 `notify pgrst, 'reload schema';`。新库直接用 `init.sql` 即可。
>
> `0015` 只在设置了 `AI_DAILY_LIMIT_PER_USER` 时才必需。未执行时应用仍可正常使用，但会跳过每日配额并输出告警，`npm run doctor` 会提示。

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

其余变量都是可选的，缺失时应用会自动降级（见下文）。

### 3. 启动

```bash
npm ci
npm run dev
```

打开 <http://localhost:3000>，注册账号并创建第一个主题。

要在手机或平板上调试，用同一局域网或 Tailscale 打开 `http://<本机IP>:3000`，并在 `.env.local` 里加一行 `DEV_ALLOWED_ORIGINS=<该IP>`（见 `.env.example`）；否则 Next 会拦截跨源资源，页面会白屏。

### 4. 自检

```bash
npm run doctor                      # 环境变量 + 15 张核心表 + 关键列 + 配额函数
curl "localhost:3000/api/health?db=1"   # 页面运行后再查一次
```

`npm run doctor` 会明确告诉你缺哪个变量、表、列或配额函数；缺表/缺列时回到第 1 步执行 `init.sql`，或按提示执行对应迁移。

## Docker

> 这是可选路径：CI 会构建镜像并检查 `/api/health`（推送到 GitHub 后生效）。作者的日常部署不使用容器，见下方「本机部署」。

```bash
cp .env.example .env    # 填写三个必填项
docker compose up --build
```

说明：

- `NEXT_PUBLIC_*` 在构建期内联进客户端代码，**改了这两个值必须重新 build**。
- 容器健康检查调用 `/api/health`，环境变量缺失时会显示 unhealthy。
- 构建阶段由 `scripts/sync-audio.mjs` 自动生成 `public/audio/`，无需手动准备音频。
- 镜像默认**不含 Python**，因此容器内没有免费的 edge-tts 语音档，会依次尝试 Azure → 百度 → 浏览器内置语音。想启用 edge-tts，在 `.env` 中设 `WITH_EDGE_TTS=1` 后重新 `docker compose build`（镜像约增大 70MB，运行时要能访问微软的 Edge 语音接口）。

## 本机部署

```bash
npm ci
npm run build
npm start
```

服务监听 `3000` 端口。远程访问走 Tailscale 域名，手机浏览器添加到主屏后以独立窗口运行。该路径不产出 `.next/standalone`，因此构建比容器方式更快（见 `next.config.mjs`）。

想用免费的 edge-tts 语音，另需本机 Python 3 并执行 `pip install edge-tts`；不装也能用，语音会回退到 Azure（若已配置）→ 百度 → 浏览器内置。

## 可选集成（全部可缺省）

| 变量 | 缺失时的表现 |
| --- | --- |
| `AI_API_KEY`（或 `DEEPSEEK_API_KEY`） | 生成 / 重新生成书单直接返回 **503**，不用书库兜底；翻译与主题归类不可用；知识点静默失败 |
| `WEREAD_API_KEY` | 不显示微信读书链接与标签；主题页会在「今日包规则」下方提示需要配置 key |
| `AI_DAILY_LIMIT_PER_USER` | 不限制每个账号每天的 AI 调用次数；设置后主题归类、阅读地图生成与重规划、翻译达到上限返回 429，账号页显示今日用量 |
| `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` | 未配置则跳过 Azure；语音依次尝试 Azure → 本机 edge-tts → 百度，云端全部失败才回退浏览器内置语音 |
| `EDGE_TTS_PYTHON` | 手动指定 edge-tts 使用的 Python 路径；缺省自动探测 |
| `EDGE_TTS_DISABLED=1` | 禁用本机 edge-tts，跳过该档，仍会尝试 Azure / 百度 |

语音音色按书的语言自动筛选（中文 / 英文）；浏览器内置语音也会匹配对应的系统音色。

### 换用其它大模型

默认就是 DeepSeek，不填 `AI_*` 即可；也可以显式写：

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com/chat/completions
AI_MODEL=deepseek-flash
```

换成国内其它 OpenAI 兼容服务同样不用改代码。阿里云百炼（通义）：

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions
AI_MODEL=qwen-plus
```

智谱 GLM：

```ini
AI_API_KEY=...
AI_BASE_URL=https://open.bigmodel.cn/api/paas/v4/chat/completions
AI_MODEL=glm-4-flash
```

月之暗面 Kimi、硅基流动、火山方舟，以及本地 Ollama / vLLM 同理：填各自的兼容地址与模型名即可（地址和模型名以各控制台为准）。自定义地址时请同时填 `AI_MODEL`，否则会回落到 DeepSeek 的默认模型。旧变量 `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` 仍然兼容。

OpenAI 直连在部分网络环境不可用；Claude 原生协议不同，需要 OpenRouter / LiteLLM 等网关。两者都不是必需项。

## 背景音乐（可选）

仓库不附带第三方音乐。听书模式的背景音按以下顺序取用：

1. `background-music/rain-loop.mp3`、`background-music/piano-loop.mp3`（自行放入，已被 `.gitignore` 忽略）；
2. 缺失时回落到 `assets/audio-fallback/` 下由 `scripts/make_audio.py` 生成的 CC0 合成音。

使用自己的音乐时，按这两个文件名放入 `background-music/` 即可，`npm run dev` / `npm run build` 会自动同步到 `public/audio`。作者本地使用的 Pixabay 曲目与许可说明见 [NOTICE](NOTICE)。

### 默认听到什么

**全新克隆 / 自部署默认听到的是 `assets/audio-fallback/` 里的 CC0 合成 loop**（滤波噪声模拟雨声、程序合成音符模拟钢琴），不是下面这两首真人录音。原因见 [NOTICE](NOTICE) 2.1：Pixabay 许可不允许把原始音频原样再分发，所以它们不进仓库，只存在于作者本机。

### 作者使用的音源（可选，自行下载）

想换成作者本地那两首，在 Pixabay 按 ID 搜索下载后按文件名放入 `background-music/`：

| 文件名 | 曲目 | 作者 | Pixabay ID |
| --- | --- | --- | --- |
| `piano-loop.mp3` | Gymnopédie No. 1 | Erik Satie（演奏：abydos_music） | 176573 |
| `rain-loop.mp3` | Sleep Well (Rainy Toasted White Noise Mix) | gingerleegalaxy | 229397 |

不放也完全可用，只是听到合成 loop；换不换不影响功能。曲目许可以 Pixabay 内容许可为准。

## 自带书籍

仓库**不包含任何书籍正文或封面**。导入的 EPUB 只写入你自己的 Supabase 项目与 Storage。支持界面导入，也可以直接导入整个目录：

```bash
# 递归扫描目录，导入其中所有 EPUB
npm run import -- ./path/to/books <owner_user_id>

# 或按账号邮箱查找
npm run import -- ./path/to/books --email you@example.com
```

脚本会跳过隐藏文件与 `done/` 目录，按文件哈希跳过已入库的书，导入成功后把文件移入 `done/` 并保留相对路径。Calibre 的书库目录可以直接作为输入。

## 账户与删除

- 账户属于当前部署的 Supabase 项目，邮箱与密码由 Supabase Auth 管理。
- 顶栏右侧头像菜单 → Account 可查看登录邮箱，并删除整个账户；删除会一并清除该账号的书籍与 EPUB 文件、笔记、主题与书单、阅读进度，且无法恢复。
- 应用不提供管理员后台；部署者仍可在 Supabase 控制台手动删除用户。

## 已知限制

- 限流为进程内实现，只对单实例有效；多实例部署需要外部存储。
- 应用不提供数据库备份，备份与恢复由部署者负责。
- AI 生成的书单、翻译与知识点可能有误，请自行判断。

## 关于这个项目是怎么做出来的

这是一个 vibe coding 作品：产品方向、信息架构、视觉设计、文案、验收标准和真机测试由人负责；具体实现（大部分 TypeScript / React 代码、样式、双语文案和 Playwright mock 工具）由 AI 在该方向下编写。

每次改动在发布前都会经过 `tsc`、`next build` 和 HTTP 冒烟检查。AI 参与的代码仍可能藏着问题，如果你发现异常，欢迎开 Issue 或 PR——这类审查和修正尤其欢迎。

## License

代码以 MIT 发布，见 [LICENSE](LICENSE)。第三方背景音乐不入库，来源与许可见 [NOTICE](NOTICE)；仓库内的兜底音频由 `scripts/make_audio.py` 合成，以 CC0 发布。

MIT 只授权源代码，不包含「FolioThread」/「页脉研读」的名称、标识与图标。欢迎 fork 与修改，但请使用自己的名称与品牌，不要把修改版当作官方版本发布。

版本记录见 [CHANGELOG.md](CHANGELOG.md)，安全问题报告方式见 [SECURITY.md](SECURITY.md)。
