# FolioThread Demo

English · [简体中文](README.zh-CN.md)

A browser-only preview of [FolioThread](https://github.com/kaili-works/folio-thread): no account,
no server, no installation. Open <https://kaili-works.github.io/folio-thread/>.

Everything you create stays in this browser. AI actions — adjusting a book list, translating a
chapter — use your own DeepSeek or OpenAI key, kept in the current tab only. The first visit opens in
English with a short guide. Themes start empty: open one of the six maps in Discover and pick books
along its routes. The demo deliberately keeps the reading-map flow only; the full version also offers
Quick list, which returns a book list in one step. Uploaded EPUBs are matched to list books by title
and can be bound manually. Only *The Man of the Crowd* ships with sample text; other books need your
own EPUB.

## What's different from the full version

| | This demo | Full version |
| --- | --- | --- |
| Where data lives | IndexedDB in this browser | Your own Supabase project, per account |
| Sign-in and sync | None | Email sign-in, multi-device |
| AI calls | Browser → DeepSeek / OpenAI directly, with your key | Server-side key, all calls through API routes |
| Book-list generation | Reading map only: routes → pick books | Reading map, or Quick list in one step |
| Recommendation pipeline | Each route picks 3 books directly from a 5-book shelf; no auto-replan or further reading | Books are chosen from a 10–12 book global pool; 2–3 per route; alias dedupe, auto-replan and further reading |
| WeRead | Not included | Optional integration |
| Audio | Browser speech synthesis only | Azure → local edge-tts → Baidu → browser |
| Statistics | Progress and notes from local data | Reading time, budget gap, 30-day trend |
| Domain review | Not included | Domain baskets across lists |
| PWA / offline | Not included | Installable, offline shell |
| EPUB size | 20 MB per book | No such limit |
| Persistence | Clearing site data erases everything | Stored in your database |

Because the recommendation pipeline differs, the same theme can produce a different map and book
list in the demo and the full version.

If you want accounts, sync, WeRead links or server-side audio, self-host the full version:
<https://github.com/kaili-works/folio-thread> (default branch `open-source`). Its README covers the
five-minute setup.

## Source and branches

This folder lives on the `demo-static` branch, cut from `v0.3.0` and never merged back. The rest of
the tree on this branch is the frozen v0.3.0 application, kept because the demo reuses a few of its
modules read-only through the `@` alias: `src/app/globals.css`, `src/components/Icon.tsx`,
`src/lib/epub/parser.ts`, `src/lib/ai-locale.ts` and `src/i18n/locale.ts`. Page components, the data
layer and the demo copy are its own. Fixes to the shared modules land on `open-source` first and have
to be rebased or cherry-picked into this branch.

To run it locally, install dependencies in the repository root as well as in `demo/`: the reused
modules resolve their own dependencies from the root `node_modules`. Pushing to `demo-static` makes
[`pages.yml`](../.github/workflows/pages.yml) build `demo/` and publish it to GitHub Pages.

## Storage and keys

Three IndexedDB databases hold the demo's data: `ft_demo_books` (books and parsed text),
`ft_demo_content` (themes, list items, progress) and `ft_demo_ai` (translations and notes). The AI
key goes to `sessionStorage` only and disappears when the tab closes; provider, model, locale and
reader preferences use `localStorage`. Quotas are limited, and tighter in Safari — large books may
fail to save.

## Security

The build injects a `<meta>` CSP that allows same-origin assets and connections to
`api.deepseek.com` / `api.openai.com` only. There are no third-party scripts, EPUB content is
sanitised against a whitelist, and external links must be `http(s)` and open in a new tab.

A key entered in a static page is never truly hidden from that page. The demo lowers exposure with
the CSP and by keeping the key in memory, but do not reuse a key you care about. GitHub Pages cannot
send response headers, so directives such as `frame-ancestors` do not work from `<meta>`.
