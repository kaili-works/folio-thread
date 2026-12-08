# Changelog

All notable changes to FolioThread are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.6.0] - 2026-12-06

Less friction getting books in.

### Added

- **Batch library upload**: the upload panel accepts multiple EPUBs through the file picker or drag and drop, uploads them one at a time with progress, and reports imported / skipped duplicates / failed at the end. A single failure does not stop the batch, and each upload request times out after 120 seconds.
- **Folder import**: `npm run import` now scans directories recursively, so it can point straight at a Calibre library. A new `--email` flag looks up the owner by account email, so you no longer need to copy the Supabase user id by hand. Imported files are archived under `done/` with their relative paths preserved, and repeat runs skip files already in the library by file hash.

### Changed

- The "Bring your own books" section in both READMEs now documents folder import, including recursion, deduplication, archiving, and Calibre.

## [0.5.0] - 2026-12-06

A baseline for testing, quota correctness, and observability.

### Added

- **Unit tests**: Vitest now covers the pure reading-map functions (`parseJsonReply`, `collectExtras`), API error messages, and the AI quota fallback branches. CI has a dedicated `unit` job.
- **Structured logs**: every `/api/*` request gets a `requestId`, returned in the `x-request-id` response header. Each request records method, route, status, duration, and a hashed user id; every API error emits one JSON log line.
- **Health check**: `/api/health` returns the version and commit. `?db=1` also checks key columns plus AI / WeRead configuration state; missing columns are reported as `warnings` and no longer mark the container unhealthy.
- **Evaluation harness in the repo**: map evaluation and review export moved to `tests/eval/`, with new `npm run eval` and `npm run eval:review` scripts. `EVAL_DRY=1` validates the evaluation set without calling a model.

### Fixed

- **AI daily quota race**: the previous "read the count, then write it back" flow could under-count or over-admit concurrent requests. It now uses an atomic database function, `consume_ai_quota` (new `0015_ai_usage_quota_rpc.sql`).
- **Deployment self-check**: `npm run doctor` now probes for the quota function and fails clearly when `AI_DAILY_LIMIT_PER_USER` is set but the migration is missing.

### Upgrade

- Existing 0.4.x deployments that use `AI_DAILY_LIMIT_PER_USER` should run `database/0015_ai_usage_quota_rpc.sql`, then `notify pgrst, 'reload schema';`. Deployments without a daily limit can skip it; the app will allow requests and log a warning.

## [0.4.0] - 2026-12-06

Reading maps, two inspiration-map modes, and unified list terminology.

### Added

- **Reading maps**: creating a theme can start from a reading map — several complementary routes plus further reading, with books picked per route. Supports adding books across routes, showing the map once generation finishes, and automatic replanning when a route has too few books. Map generation and replanning are rate-limited separately (2 and 3 requests per minute).
- **Inspiration maps · Sample maps**: six built-in sample reading maps (embodied AI, fiction writing, career choice, and more). Details are viewed per route, and books can be picked across routes.
- **Inspiration maps · Curated lists**: switch between reading maps and curated lists. Ten preset lists can be cloned into a theme and draft list in one click.
- **Global candidate pool and further reading**: maps pick from a theme-level candidate pool; relevant books that no route selected go to "further reading" and can still be added to the list.
- **Database**: new `0011_themes_entry_map.sql` (`entry_map` / `entry_route_ids` / `map_lang`), `0012_themes_entry_mode.sql` (`entry_mode`), and `0014_ai_usage_daily.sql` (daily AI usage).
- **AI daily limit**: `AI_DAILY_LIMIT_PER_USER` caps theme classification, reading-map generation and replanning, and translation per account per day (0 means unlimited). Requests return 429 once the cap is reached, and the account page shows today's usage.

### Changed

- **Terminology**: the Chinese UI now uses 书单 consistently instead of 清单; the page is titled 主题与书单. English still uses "list".
- **New theme**: the generation mode is chosen in a modal after clicking "Create theme", with "build a reading map first, then pick books" and "generate a list in one step" as the two options. The choice is stored in `entry_mode` and can be switched later.
- **Inspiration maps**: cards and details were rebuilt to match the browser demo, with per-route views and cross-route selection. The "Fiction writing" sample now uses the new skill template (get through the process / fundamentals and technique / learn from examples / advanced and troubleshooting). The English page header reads "Sample maps / lists".
- **First-use hints**: the themes page shows one-time hints for creating a theme, choosing a generation mode, and picking books from a route; they disappear after the action or when dismissed.
- **Card heights**: theme rail items, list rows, and compact map cards share a consistent height, with short content aligned to the top and extra space left below.
- **List and map handoff**: after generating or extending a list, the full map above collapses automatically; the compact map in the list area can be collapsed; a new "extend list" section at the bottom lets you keep picking books, and the map can be regenerated once every book has been added.
- **Guide**: the modal now has a fixed height with an independently scrolling body, so paging no longer makes it jump.
- **Guide and onboarding copy** was rewritten for the reading map / quick list flow.
- **README**: updated core features in both languages, upgrade notes, and twelve demo GIFs.

### Fixed

- Clicking several "generate map" entries in a row sent duplicate requests and triggered "too many map generations"; only one round is sent at a time now.
- Restored WeRead reading links in lists: copying a list from inspiration maps now queries and stores the link immediately, and opening an existing list backfills it once. Books with no source show "not on WeRead", missing keys or gateway errors show the corresponding message, and books checked without a hit are not queried again for 24 hours.
- Returning from WeRead to today's reading now syncs progress immediately: the page forces a fresh cumulative duration and recomputes today's progress instead of waiting for the ten-minute list sync interval.
- The "AI classify" button on the stats page moved next to the "domain baskets" heading and shows when unclassified themes exist, instead of hiding in the page header.
- Domain constraints now accept both English keys and historical Chinese labels (new `0013_theme_domain_keys.sql`), so AI classification no longer fails to write on a fresh `init.sql` database.
- Book-title alias deduplication (bracketed original titles, colon subtitles) and a cross-route duplicate fallback.
- Two-book route threshold, out-of-pool fill, and second-round replanning for reading maps.
- On tablet and desktop, inspiration-map route details now sit after the full row of routes instead of pushing route neighbours onto the next line; on phones the single column still follows the selected route.
- Empty-state cards in the library are top-aligned.
- Added mobile and tablet (portrait / landscape) responsive checks for reading maps, inspiration-map details, curated lists, the list-item binding dropdown, WeRead status, the guide, and onboarding.

## [0.3.1] - 2026-12-02

Chapter titles in today's reading, and manually binding a local book to a list item.

### Added

- **Today's reading · chapter titles**: each card lists the chapters scheduled for today under the book title (up to five, then "and N more"), and each title jumps to that chapter. WeRead items are unchanged. Packs generated by older versions fall back to the previous chapter-range chip.
- **List · bind a local book**: when automatic matching fails or is wrong, each list item on the themes page can be bound to a book from your own library (or unbound / rebound). A bound item becomes readable immediately and can enter today's reading. New `PATCH /api/lists/items/[id]` only allows operating on your own list items and books.

## [0.3.0] - 2026-12-01

English audio, a Docker voice switch, and mobile layout fixes.

### Added

- **Audio · English voices**: edge-tts and Azure each gained four English voices (Aria / Jenny / Guy / Sonia), and the voice list is filtered by the book's language. Browser voices match the system voice by book language, so English books are no longer read with a Chinese voice.

### Changed

- **Docker**: the image still ships without Python and skips local edge-tts by default. A new build flag, `WITH_EDGE_TTS=1`, installs Python 3 and edge-tts to enable the free tier (about +70 MB).
- **Voice probing**: `/api/tts` now checks whether Python can `import edge_tts` (cached for five minutes), so unavailable edge voices are no longer listed.
- **Baidu speech** is now a Chinese-only fallback: it no longer appears in the voice picker and is not used for English.
- **Translation**: the reader now shows paragraphs incrementally (ten per batch, two concurrent batches) instead of waiting for the whole chapter. The `/api/translate` limit increased from 20 to 40 requests per minute.
- **Library**: restored the side-by-side "to add + library" layout. On phones the library uses a cover grid, and "to add" collapses into a row above the library.
- **Mobile tab bar**: labels were added under the icons (list market / new theme / today's reading), with a consistent dark colour and the active item distinguished by weight.
- **Themes page**: the create-form copy was shortened to two or three lines.

### Fixed

- On phones, the Chinese header's extra "页脉研读" subtitle pushed the account icon off-screen; it now matches the English layout.
- The mobile library header was centred and sat to the right of the content; it is left-aligned again.
- A failed list query no longer shows an empty list silently; it reports the error and offers "retry".
- `npm run doctor` now checks key columns (`list_items.lang`, `reading_daily.source`) and points to the matching migration when one is missing.

## [0.2.0] - 2026-11-27

Stats upgrade, reading-time tracking, and tablet support.

### Added

- **Reading-time tracking**: the reader reports an increment every 30 seconds and only counts time when the page is visible and interacting. Switching away or five minutes of inactivity stops the clock. Data is aggregated per day and capped on the server.
- **Stats · reading time**: today's actual time against the daily budget and the gap, a 30-day bar trend, and a per-book breakdown. Audio time is tracked separately and does not count toward the budget gap.
- **Stats · list completion**: completed chapters vs total chapters per list.
- **Stats · empty state**: new accounts get direct entries for "create a theme" and "import books".
- **Reader**: completed chapters show a check mark in the sidebar table of contents.

### Changed

- **Responsive layout**: the phone breakpoint moved from 768 to 640, and the bottom tab bar is now phone-only; tablets (≥768) use top navigation.
- **Reader**: at ≥768 the table-of-contents sidebar is always visible (208px at 768–1023, 236px at 1024–1279); at ≥1024 the text column is centred; the narrow sidebar hides the "reading" badge.
- **Today's reading**: on tablets the pack fills the row, and reading preferences and shortcuts move into two bottom columns.
- **Themes and lists**: tablets keep the left theme rail instead of falling back to a "my themes" dropdown.
- **Stats**: domain baskets are two columns again on tablets; each theme only counts its latest list, avoiding duplicate rows and inflated item counts after regenerating.

### Fixed

- A failed reading-time query no longer silently returns all zeros; the stats page reports the missing migration.

### Upgrade

- Existing deployments should run `database/0010_reading_daily.sql` before deploying this version. `npm run doctor` now checks 14 tables. Without the migration, the reading-time module reports that it is unavailable; other features are unaffected.

## [0.1.0] - 2026-11-22

First public release.

### Added

- **Themes and lists**: describe a research question in one sentence, and AI generates five or six books ordered from introductory to advanced. Supports one-sentence adjustments, swapping a book, locking, priority / shelving, and manual ordering.
- **Today's reading**: splits the chapters due today by each list's daily budget and reading speed, and rolls over automatically. When priority lists exist, only those are scheduled.
- **Reader**: EPUB import and parsing, chapter navigation, font size and theme preferences, and paragraph-level progress; paragraph translation is cached.
- **Audio**: whole-chapter playback with background sound. The voice chain is Azure → local edge-tts → Baidu → the browser's built-in voice.
- **Notes and stats**: paragraph-level notes and a notes list; stats group reading by domain and show list, book, and word-count progress.
- **List market**: nine preset list templates in Chinese and English, clonable into your own theme and list, plus AI-generated random topics.
- **Bilingual UI**: the interface, AI output, and date/duration formats follow the selected language. The language is stored in a cookie and rendered on the first server response.
- **Account**: an avatar menu and `/account` page to view the signed-in email and delete the account (including books, notes, progress, and Storage files).
- **PWA**: installable to the home screen and runs in a standalone window; when the server is unavailable, the last cached today's pack is used.

### Deployment

- `database/init.sql` consolidates nine migrations, creates 13 tables, and enables RLS.
- `npm run doctor` checks environment variables and core tables; `npm run verify:full` runs type checking, the build, and the HTTP smoke suite.
- Includes a Dockerfile and `docker-compose.yml`; GitHub Actions has `verify` and `docker` jobs.
- Background music is not shipped; when missing, the app falls back to CC0 synthetic loops. Sources and licences are in `NOTICE`.

### Known limitations

- Rate limiting is in-process and breaks under multi-instance deployments.
- Without `DEEPSEEK_API_KEY`, generating or regenerating a list returns 503; there is no fallback list.
- The app does not back up the database; backup and restore are the deployer's responsibility.
- Inactive free Supabase projects are paused.
