<h1 align="center">
  <img src="./public/icon.svg" alt="" width="72"><br>
  FolioThread
</h1>

<p align="center">
  <strong>Turn the research questions you care about into daily reading plans.</strong><br>
  FolioThread is for people who want to explore unfamiliar fields or learn new skills systematically but don't know which book to start with. AI draws a reading map, builds a book list with you, and breaks the books into daily chapters you can finish every day.
</p>

<p align="center">
  <a href="https://github.com/kaili-works/folio-thread/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/kaili-works/folio-thread?label=release&amp;color=4f6a55"></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-4f6a55">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-4f6a55">
  <img alt="Self-hosted" src="https://img.shields.io/badge/deploy-self--hosted-4f6a55">
  <a href="https://kaili-works.github.io/folio-thread/"><img alt="Live demo" src="https://img.shields.io/badge/demo-live-4f6a55"></a>
</p>

<p align="center">
  <a href="https://kaili-works.github.io/folio-thread/"><strong>Live demo</strong></a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="#import-books">Import books</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="./docs/media/social-preview.png" alt="FolioThread: themes, reading maps, today's reading, and the reader" width="920">
</p>

## Why this exists

Whether you're getting into a new field, learning a new skill, or figuring out a specific question, what we lack is usually not a book list but a path we can actually finish: what to read first, in what order, and how much per day.

Existing tools each solve a slice of the problem — recommendations, immersive reading, time tracking, notes and review — but rarely connect them into one flow. FolioThread tries to complete that chain: **plan (reading map) → break down (daily pack) → read (reader) → review (domains and time)**.

> **This is a self-hosted project.** You need your own Supabase project and an LLM API key (DeepSeek or any OpenAI-compatible provider); a WeRead API key is optional. The Quick Start below gets you running in about five minutes.
>
> Just want a quick look? Open the [browser-only demo](https://kaili-works.github.io/folio-thread/) — no account or server, and data stays in your browser.

## Live demo

<https://kaili-works.github.io/folio-thread/>

A browser-only edition: no account, no server, no installation. Themes, books, notes, and settings stay in your browser; AI features use your own DeepSeek / OpenAI key (kept in the current tab only). The landing guide explains the flow. Source lives on the [`demo-static`](https://github.com/kaili-works/folio-thread/tree/demo-static) branch.

Unlike the self-hosted version below, the demo has no accounts or sync, no WeRead integration, and audio limited to the browser's built-in voice. It is a preview, not a hosted service — clearing site data erases everything. See the [demo README](https://github.com/kaili-works/folio-thread/blob/demo-static/demo/README.md) for a feature-by-feature comparison.

## Features

| | |
|---|---|
| **Reading maps** | Give it a theme and get three or four complementary routes, each with two or three books. Pick across routes; duplicates are removed automatically. |
| **Quick list** | Skip the routes and generate a single list ordered from introductory to advanced. |
| **List management** | Mark a list as priority or shelved, delete it, or reorder, swap, and shelve individual books; you can also switch back to the reading map and keep adding books. |
| **Discover** | Six built-in sample reading maps and curated lists. Adopt one as-is, or pick books across routes to start a new list. |
| **Private library** | Upload your own EPUBs; the library lists the books your lists are still missing. With a WeRead key, list items link straight to WeRead. |
| **Today's reading** | Slices today's chapters according to your daily budget and reading speed. Several lists can progress in parallel. |
| **Reader** | Chapter check-ins, paragraph translation, audio with optional background music, and notes. The PWA supports offline reading. |
| **Stats** | Groups all of your themes by domain, so you can see which fields you are exploring. The reader records foreground time in 30-second heartbeats; stats show today's time against your budget, a 30-day trend, and per-list completion. |

## How it works

```
Theme ──▶ Reading map ──▶ List ──▶ Today's pack ──▶ Reader / Stats
          (routes)        (picks / Quick list) (budget slicing) (check-ins & review)
```

Themes, lists, progress, and notes are written to your own Supabase project; the browser only keeps the session and PWA cache. AI is called only when you explicitly generate, translate, or classify.

## Quick start

### 1. Create the database

1. Create a new Supabase project.
2. Open **SQL Editor** and run [`database/init.sql`](database/init.sql) as one script (it consolidates every migration under `database/`; you don't need to run them one by one).
3. Open **Storage** and create a **private** bucket named exactly `shared`.
4. Open **Authentication → Providers → Email** and turn off **Confirm email** (otherwise new accounts cannot sign in right away).

<details>
<summary>Upgrading an existing install</summary>

Run any migrations under `database/` that you haven't applied yet, in numeric order:

- 0.3.x → 0.4.0: `0011`–`0014` (map fields, `entry_mode`, domain constraints, AI usage)
- 0.4.x → 0.5.0: `0015_ai_usage_quota_rpc.sql` (only required when `AI_DAILY_LIMIT_PER_USER` is set)

Then run `notify pgrst, 'reload schema';`. A fresh install only needs `init.sql`.
</details>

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

`NEXT_PUBLIC_SUPABASE_URL` must stop at the domain (`https://<ref>.supabase.co`); do not include `/rest/v1/`. All other variables are optional and degrade gracefully.

### 3. Run

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>, sign up, and create your first theme. For phone or tablet testing, see the LAN note under "Deploy".

### 4. Self-check

```bash
npm run doctor                          # env vars + core tables + key columns + quota function
curl "localhost:3000/api/health?db=1"   # run again while the app is up
```

`npm run doctor` tells you exactly which variable, table, column, or function is missing; rerun `init.sql` or apply the migration it points to.

## Deploy

| Option | Command | Notes |
|---|---|---|
| **Docker** | `docker compose up --build` | The image ships without Python, so the free edge-tts tier is off by default; set `WITH_EDGE_TTS=1` to enable it (about +70 MB). `NEXT_PUBLIC_*` values are inlined at build time, so changing them requires a rebuild. |
| **Local** | `npm ci && npm run build && npm start` | Listens on port 3000. For remote access, use a Tailscale domain; on a phone, add the page to the home screen to run it as a PWA. |

Both options expect `.env` / `.env.local` to be ready. The container health check calls `/api/health` and reports unhealthy when required variables are missing.

LAN debugging: add `DEV_ALLOWED_ORIGINS=<your-ip>` to `.env.local`; otherwise Next blocks cross-origin dev assets and the page stays blank.

## Import books

The repository contains **no book text or covers**. Imported EPUBs are written only to your own Supabase project and Storage.

- **From the UI**: the upload panel accepts multiple EPUBs through the file picker or drag and drop, uploads them one at a time, and reports the result.
- **From a folder**:

```bash
# Scan a folder recursively and import every EPUB
npm run import -- ./path/to/books <owner_user_id>

# Or look the account up by email
npm run import -- ./path/to/books --email you@example.com
```

The script skips hidden files and the `done/` folder, skips files that are already in the library (matched by file hash), and moves imported files into `done/` while keeping their relative paths. A Calibre library folder can be used directly.

## Optional integrations

| Variable | Behaviour when missing |
|---|---|
| `AI_API_KEY` / `DEEPSEEK_API_KEY` | Generating or regenerating a list returns **503** with no fallback; translation and theme classification are unavailable |
| `WEREAD_API_KEY` | No WeRead links or badges; the themes page asks you to configure the key |
| `AI_DAILY_LIMIT_PER_USER` | No per-account daily AI limit; when set, requests return 429 after the cap |
| `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` | Azure is skipped; speech tries edge-tts → Baidu → the browser voice |
| `EDGE_TTS_DISABLED=1` | Disables local edge-tts, still trying Azure / Baidu |

Text generation goes through the OpenAI-compatible `/chat/completions` API and defaults to DeepSeek. To switch providers, set:

```ini
AI_API_KEY=sk-...
AI_BASE_URL=https://api.deepseek.com/chat/completions
AI_MODEL=deepseek-flash
```

Qwen, GLM, Kimi, SiliconFlow, and local Ollama / vLLM work the same way: fill in the compatible URL and model name. The older `DEEPSEEK_*` variables still work.

## Project structure

```
src/app/          Pages and API routes
src/lib/          Reading maps, daily packs, quota, EPUB parsing
database/         Migrations and the consolidated init.sql
tests/            Unit tests and map evaluation
scripts/          Import, build, and self-check scripts
public/           Icons and PWA assets
```

## Known limitations

- Rate limiting is in-process and only effective for a single instance; multi-instance deployments need external storage.
- The app does not back up the database; backup and restore are the deployer's responsibility.
- AI-generated lists, translations, and key points may be wrong — use your own judgement.
- Local reading only supports EPUB; typography is not as polished as in dedicated readers, so it may disappoint if you care a lot about layout.
- No book files are bundled. Every book must be uploaded by you or opened through a WeRead link.

## How this was built

This is a vibe-coding project. The human side covered product direction, information architecture, visual design, copy, acceptance criteria, and real-device testing; the implementation — most of the TypeScript/React code, styles, bilingual copy, and the Playwright mock harness — was written with AI assistants under that direction.

Every change is checked with `tsc`, `next build`, unit tests, and the HTTP smoke suite. AI-assisted code can still hide bugs: if something looks off, please open an issue or a PR.

## License

Code is released under [MIT](LICENSE). Third-party background music is not included; sources and licences are in [NOTICE](NOTICE). The fallback audio in the repository is synthesized by `scripts/make_audio.py` and released under CC0.

The MIT licence covers the source code only. It does not grant rights to the "FolioThread" / "页脉研读" names, logo, or icons. Forks and modified versions are welcome — please use your own name and branding, and do not present a modified version as the official project.

Release history: [CHANGELOG.md](CHANGELOG.md). Security policy: [SECURITY.md](SECURITY.md).
