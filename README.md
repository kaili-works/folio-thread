# FolioThread · 页脉研读

English · [简体中文](README.zh-CN.md)

### An AI reading planner for cross-disciplinary learners.

It is built for those who want to systematically explore one or multiple unfamiliar domains but don't know where to start. The AI curates a progressive reading list based on your goals and breaks it down into digestible daily portions that fit your time budget.

> **This is a self-hosted project.** You need your own Supabase project, an LLM API key (DeepSeek or any OpenAI-compatible provider), and optionally a WeRead API key (not required for the app to function). The Quick Start below gets you running in about five minutes.
>
> Just want a quick look? Open the [browser-only demo](https://kaili-works.github.io/folio-thread/) — no account or server, data stays in your browser.

## Live demo

<https://kaili-works.github.io/folio-thread/>

A browser-only edition: no account, no server, no installation. Themes, books, notes and settings stay in your browser; AI features use your own DeepSeek / OpenAI key (kept in the current tab only). The landing guide explains the flow. Source lives on the [`demo-static`](https://github.com/kaili-works/folio-thread/tree/demo-static) branch.

Unlike the self-hosted version below, the demo has no accounts or sync, no WeRead integration, and audio limited to the browser's built-in voice. It is a preview, not a hosted service — clearing site data erases everything. See the [demo README](https://github.com/kaili-works/folio-thread/blob/demo-static/demo/README.md) for a feature-by-feature comparison.

## Why this exists

In the age of AI, we often need to learn across fields quickly. Existing reading tools already handle book recommendations, immersive reading, tracking, and review well. However, what is often missing is a cohesive tool that assembles these scattered pieces into a single workflow: plan as a guide → break work into tasks → read every day. 


## Core features

- **AI reading plan**: Give it one theme and AI can first build a “reading map”, then you pick books along its routes into a list; or choose “Quick list” to get a list directly in one step. Later adjust the whole list in one sentence, swap a single book, or reorder it.
- **Inspiration maps**: Built-in sample reading maps and curated lists. Pick books across routes to start a new list, or adopt a ready-made list as it is.
- **Private library**: Collect the EPUBs for the list yourself and upload them to your library. The library also lists the books from your lists that are still missing, so you can see what to add next. If you have a WeRead account and choose to configure a WeRead API key, it also provides direct links to WeRead. This saves some searching, but specialised books in some fields may not be on WeRead and still need to be found yourself.
- **Today's reading**: Using your daily budget and reading speed, it slices the uploaded books into today's chapters (hiding the rest) until the whole list is finished; several lists can progress in parallel.
- **Check-in reader**: Mark a chapter done to track progress and update the daily portion. The reader also supports AI translation for foreign-language books, audio with optional background music, and notes. However, if you have high standards for typography, FolioThread may disappoint you.
- **Domain review**: Classifies and visualises all of your reading lists by domain, so you can see every field you are exploring or have explored.
- **Reading-time review**: The reader records foreground reading time in 30-second heartbeats; stats show today's actual time against your daily budget, a 30-day trend, and per-list chapter completion.

## Demo

<p align="center">
  <img src="docs/media/en-create-theme.gif" width="360" alt="Create a theme, build a reading map, pick books and switch list / path views" />
  <img src="docs/media/en-adjust-list.gif" width="360" alt="Fine-tune a list: reorder, swap, shelve and confirm" />
</p>
<p align="center"><sub>1 · Create a theme, build a reading map, pick books; list / path views　　2 · Fine-tune: reorder, swap, shelve, confirm</sub></p>

<p align="center">
  <img src="docs/media/en-upload-library.gif" width="360" alt="Upload an EPUB to the library" />
  <img src="docs/media/en-today-reading.gif" width="360" alt="Generate today's reading" />
</p>
<p align="center"><sub>3 · Upload an EPUB　　4 · Generate today's reading</sub></p>

<p align="center">
  <img src="docs/media/en-reader-finish.gif" width="360" alt="Finish a chapter and move to the next" />
  <img src="docs/media/en-stats-domain.gif" width="360" alt="Domain baskets and list cards in stats" />
</p>
<p align="center"><sub>5 · Finish a chapter, move on　　6 · Review by domain in stats</sub></p>

The theme used here is “Embodied AI”. Demo data is mocked locally and belongs to no real account.

## Quick start (about 5 minutes)

### 1. Create the database (Supabase)

1. Create a new Supabase project.
2. Open **SQL Editor** and run [`database/init.sql`](database/init.sql) as one script (it consolidates every migration under `database/`; you don't need to run them one by one).
3. Open **Storage** and create a **private** bucket named exactly `shared`.
4. Open **Authentication → Providers → Email** and turn off **Confirm email** (otherwise new accounts cannot sign in right away).

> **Upgrading an existing install**: run any migrations under `database/` that you haven't applied yet, in numeric order. Going from 0.3.x to 0.4.0 needs `0011_themes_entry_map.sql`, `0012_themes_entry_mode.sql`, `0013_theme_domain_keys.sql` and `0014_ai_usage_daily.sql`; going from 0.4.x to 0.5.0 needs `0015_ai_usage_quota_rpc.sql`. Then run `notify pgrst, 'reload schema';`. A fresh install only needs `init.sql`.
>
> `0015` is only required if you set `AI_DAILY_LIMIT_PER_USER`. Without it the app still works, but the daily quota is skipped and a warning is logged; `npm run doctor` will point it out.

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in at least these three (Supabase Dashboard → Project Settings → API):

```ini
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

`NEXT_PUBLIC_SUPABASE_URL` must stop at the domain (`https://<ref>.supabase.co`); do not include `/rest/v1/`. All other variables are optional and degrade gracefully (see below).

### 3. Run

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>, sign up, and create your first theme.

To try it on a phone or tablet, open `http://<your-ip>:3000` over the same LAN or Tailscale and add `DEV_ALLOWED_ORIGINS=<your-ip>` to `.env.local` (see `.env.example`). Otherwise Next blocks cross-origin dev assets and the page stays blank.

### 4. Self-check

```bash
npm run doctor                      # env vars + core tables + key columns + quota function
curl "localhost:3000/api/health?db=1"   # run again while the app is up
```

`npm run doctor` tells you exactly which variable, table, or column is missing. If tables or columns are missing, rerun `init.sql` or apply the migration it points to.

## Docker

> Optional path: CI builds the image and checks `/api/health` (after the repo is on GitHub). The author's daily deployment does not use containers; see "Local deployment" below.

```bash
cp .env.example .env    # fill in the three required values
docker compose up --build
```

Notes:

- `NEXT_PUBLIC_*` values are inlined at build time, so **changing them requires a rebuild**.
- The container health check calls `/api/health`; it reports unhealthy when required variables are missing.
- `scripts/sync-audio.mjs` generates `public/audio/` during the build, so no manual audio setup is needed.
- The image ships **without Python**, so the free edge-tts tier is skipped inside the container (speech tries Azure → Baidu → browser voice). To enable it, set `WITH_EDGE_TTS=1` in `.env` and run `docker compose build` again (adds about 70 MB, and the container needs outbound access to Microsoft's Edge voice endpoint).

## Local deployment

```bash
npm ci
npm run build
npm start
```

The service listens on port `3000`. For remote access, use a Tailscale domain; on a phone, add the page to the home screen to run it in a standalone window. This path does not produce `.next/standalone`, so it builds faster than the Docker route (see `next.config.mjs`).

For the free edge-tts tier, install Python 3 and run `pip install edge-tts`. Without it the app still works: speech falls back to Azure (if configured) → Baidu → the browser voice.

## Optional integrations (all can be omitted)

| Variable | Behaviour when missing |
| --- | --- |
| `AI_API_KEY` (or `DEEPSEEK_API_KEY`) | Generating or regenerating a list returns **503** with no fallback; translation and theme classification stay unavailable; key-point extraction fails silently |
| `WEREAD_API_KEY` | No WeRead links or badges; the themes page shows a note under the today's-pack rules asking you to configure the key |
| `AI_DAILY_LIMIT_PER_USER` | No per-account daily AI limit; when set, theme classification, reading-map generation and replanning, and translation return 429 after the cap, and the account page shows today's usage |
| `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` | Azure is skipped; speech tries Azure → local edge-tts → Baidu, then falls back to the browser voice |
| `EDGE_TTS_PYTHON` | Pin the Python interpreter used by edge-tts; otherwise it is auto-detected |
| `EDGE_TTS_DISABLED=1` | Disables local edge-tts, still trying Azure / Baidu |

Voices are filtered by the book's language (Chinese / English), including the browser's built-in voices.

### Using another LLM

Text generation goes through the OpenAI-compatible `/chat/completions` API and defaults to DeepSeek. Leave `AI_*` empty to use it, or set it explicitly:

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com/chat/completions
AI_MODEL=deepseek-flash
```

You can also switch to another OpenAI-compatible service without code changes. For example, Alibaba Cloud Model Studio (Qwen):

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions
AI_MODEL=qwen-plus
```

Or Zhipu GLM:

```ini
AI_API_KEY=...
AI_BASE_URL=https://open.bigmodel.cn/api/paas/v4/chat/completions
AI_MODEL=glm-4-flash
```

Moonshot Kimi, SiliconFlow, Volcengine Ark, and local Ollama / vLLM work the same way: fill in their compatible URL and model name (check each provider's console). When using a custom URL, also set `AI_MODEL`; otherwise it falls back to the DeepSeek default model. The old `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` variables still work.

OpenAI direct access is unavailable on some networks; Claude's native API uses a different protocol and needs a gateway such as OpenRouter or LiteLLM. Neither is required.

## Background music (optional)

The repository ships no third-party music. Audio mode picks background sound in this order:

1. `background-music/rain-loop.mp3` and `background-music/piano-loop.mp3` (bring your own; ignored by `.gitignore`);
2. otherwise the CC0 synthetic loops in `assets/audio-fallback/`, generated by `scripts/make_audio.py`.

To use your own tracks, drop them into `background-music/` under those two file names; `npm run dev` / `npm run build` syncs them into `public/audio`. The Pixabay tracks and licence notes used by the author are in [NOTICE](NOTICE).

### What you hear by default

**A fresh clone or self-hosted deployment hears the CC0 synthetic loops in `assets/audio-fallback/`** (filtered noise for rain, synthesized notes for piano), not the two real recordings below. See [NOTICE](NOTICE) 2.1: the Pixabay licence does not allow redistributing the original audio, so they are not in the repository and exist only on the author's machine.

### Tracks used by the author (optional, download yourself)

To switch to the author's two tracks, search Pixabay by ID, download, and place them under the file names below:

| File name | Track | Artist | Pixabay ID |
| --- | --- | --- | --- |
| `piano-loop.mp3` | Gymnopédie No. 1 | Erik Satie (performed by abydos_music) | 176573 |
| `rain-loop.mp3` | Sleep Well (Rainy Toasted White Noise Mix) | gingerleegalaxy | 229397 |

Everything works without them; you will just hear the synthetic loops. Licences follow the Pixabay Content Licence.

## Bring your own books

The repository contains **no book text or covers**. Imported EPUBs are written only to your own Supabase project and Storage. You can import from the UI, or import a whole folder:

```bash
# Scan a folder recursively and import every EPUB
npm run import -- ./path/to/books <owner_user_id>

# Or look the account up by email
npm run import -- ./path/to/books --email you@example.com
```

The script skips hidden files and the `done/` folder, skips files that are already in the library (matched by file hash), and moves imported files into `done/` while keeping their relative paths. A Calibre library folder can be used directly.

## Account and deletion

- Accounts belong to the Supabase project of the current deployment; email and password are managed by Supabase Auth.
- The avatar menu in the top bar → Account shows the signed-in email and can delete the whole account. Deletion also removes that account's books and EPUB files, notes, themes and lists, and reading progress. It cannot be undone.
- There is no admin console in the app; deployers can still delete users from the Supabase dashboard.

## Known limitations

- Rate limiting is in-process and only effective for a single instance; multi-instance deployments need external storage.
- The app does not back up the database; backup and restore are the deployer's responsibility.
- AI-generated lists, translations, and key points may be wrong — use your own judgement.

## How this was built

This is a vibe-coding project. The human side covered the product direction, information architecture, visual design, copy, acceptance criteria and real-device testing; the implementation — most of the TypeScript/React code, styles, i18n dictionaries and Playwright mock harness — was written with AI assistants under that direction.

Every change is checked with `tsc`, `next build` and the HTTP smoke suite before release. AI-assisted code can still hide bugs: if something looks off, please open an issue or a PR — review and corrections are especially welcome.

## License

Code is released under MIT; see [LICENSE](LICENSE). Third-party background music is not included; sources and licences are in [NOTICE](NOTICE). The fallback audio in the repository is synthesized by `scripts/make_audio.py` and released under CC0.

The MIT licence covers the source code only. It does not grant rights to the "FolioThread" / "页脉研读" names, logo or icons. Forks and modified versions are welcome — please use your own name and branding, and do not present a modified version as the official project.

Release history: [CHANGELOG.md](CHANGELOG.md). Security policy: [SECURITY.md](SECURITY.md).
