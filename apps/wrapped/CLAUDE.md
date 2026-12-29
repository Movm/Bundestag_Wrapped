# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Start Vite dev server
npm run build        # TypeScript check + Vite build
npm run lint         # ESLint (jsx-a11y, react-hooks, typescript-eslint)
npm test             # Run Vitest tests once
npm run test:watch   # Run Vitest in watch mode
```

## Architecture Overview

This is a **static React app** that visualizes German Bundestag speech data in a Spotify Wrapped-style format. All data is **pre-generated JSON** served from `public/` - there is no backend.

### Tech Stack
- React 19 + TypeScript, Vite 7, TailwindCSS 4
- TanStack React Query for data fetching
- Motion for animations
- React Router for navigation

### Data Layer
Static JSON files in `public/`:
- `wrapped.json` - Main statistics (party data, tone analysis, quizzes)
- `speakers/*.json` - Individual speaker profiles (~700 files)
- `speeches_db.json` - Full speech database (20MB)
- `words_index.json` - Word search index

Data is loaded via React Query hooks in `src/hooks/useDataQueries.ts`. Types are defined in `src/data/wrapped.ts`.

### Core Components

**Pages** (`src/components/`):
- `MainWrappedPage` - Main scrollable experience with quiz/reveal slides
- `SpeakerWrappedPage` - Individual speaker profiles at `/wrapped/:slug`
- `SuchePage` - Speech search at `/suche`
- `WochePage` - Weekly summary at `/woche`
- `AbgeordnetePage` - All representatives view
- `DokumentationPage` - Methodology docs (light theme)

**Slide System** (`src/components/slides/`):
Modular slides following naming convention:
- `intro-*` - Section introductions
- `quiz-*` - Interactive quiz questions
- `info-*` - Educational context
- `reveal-*` - Answer/stats reveals
- `chart-*` - Bar chart comparisons

Shared slide components in `slides/shared/` (SlideContainer, SlideQuiz, SlideHeader, etc.)

Slide sequence defined in `src/components/main-wrapped/constants.ts`.

**Layouts** (`src/layouts/MainLayout.tsx`):
- `DarkLayout` - For main content pages
- `LightLayout` - For docs/legal pages

### Path Alias
`@/` maps to `src/` (configured in vite.config.ts)

### Sharepic System
Canvas-based image generation for social sharing in `src/lib/`:
- `share-canvas.ts` - General sharepic generation
- `speaker-share-canvas.ts` - Speaker-specific sharepics
- `sharepic-configs/` - Per-slide sharepic configurations

## Copy

- **No dashes in copy.** No Gedankenstrich (– or —, nor " - " used as one): use a comma, colon or full stop instead. Title separators use "·", ranges use "bis" (50k bis 200k). Hyphens inside compound words (Jugendwort-Auswahl) are spelling and stay. A lone "–" as a placeholder for a missing value is a symbol, not copy.
- **No "wir" form.** The app never speaks as "wir"/"uns"/"unser" (no "Wir analysieren …", "unsere Liste", "Lass uns …"). Address the reader with "du" or use neutral/passive phrasing ("Gesucht wurde …", "die Liste"). Exceptions: quoted speeches, word lists in the docs, and the legal pages (Datenschutz, Nutzungsbedingungen), where "wir" is the operator.

## Jumping to a Slide

`/<edition>#<slideId>` (e.g. `/2026#reveal-drama`) opens the story directly on that slide. `ScrollContainer` reads the hash once on mount, so it also works for the speaker story (`/<edition>/wrapped/<slug>#speaker-quiz`). An unknown id is ignored and the story starts normally.

Without a hash the story always opens on the cover. Saved progress (7 days) is never restored on its own: the cover then offers "Fortsetzen" and "Neu beginnen" (web `cover.ts`, native `CoverTitle.tsx`). The speaker story does the same (`SpeakerIntroSlide`).

- **Dev (`npm run dev`):** skips the intro and quiz gates, so any slide is reachable.
- **Production:** the gates stay. A link past an unanswered quiz (or the cover) stops at it (`boundedTarget`); slides you have already unlocked are reachable. The accessibility path that lifts all gates is the existing "Lesemodus" toggle in the slide navigation.

List the ids of the current plan (it depends on the edition):

```js
[...document.querySelectorAll('[data-slide-id]')].map(e => e.dataset.slideId)
```

This is the fast way to test or screenshot a late slide without clicking through every quiz.

## Weekly Page

`/woche` shows the latest summarised sitting week, `/woche/<Monday>` a specific one, with the list of all weeks below. It belongs to no edition. The data is `public/data/woche/<Monday>.json` plus `index.json`, both written by `noun-analysis weekly-summary --publish-to` (see `services/analysis/CLAUDE.md`). If you correct the title of a highlighted debate, change it in the index too. The texts are AI-generated: proofread a new week before merging it, because merging publishes it. Use `pnpm woche [YYYY-MM-DD]` from the repo root (`scripts/weekly-summary.sh`): it writes the week, the index and the sitemap, and keeps a week that already exists unless you pass `--force`. Deployed `nginx.conf` serves these files with `no-cache`.

## Data Source
Data is generated by the separate [bundestag-analysis](https://github.com/movm/bundestag-analysis) Python CLI and copied to `public/`.
