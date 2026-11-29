# PULSE: Production Architecture & Engineering Context (`context.md`)

> **Repository:** `Zaidmcuni/Pulse`
> **Stack:** Vite 6 + React 18 + TypeScript 7 (strict) + MediaPipe Tasks Vision + Web Audio + Web Bluetooth + Supabase (Postgres / Auth / RLS / Realtime) + Cloudflare Pages
> **Verified Baseline:** `225` source files in `src/` | `85` Vitest files (`84 passed, 1 skipped`; `891 passed, 3 skipped` of `894` tests) | `npm run typecheck` (`0` errors) | `npm run build` (`215` modules, code-split main + Supabase chunks)

---

## Table of Contents

1. [What PULSE Is & High-Level Architecture](#1-what-pulse-is--high-level-architecture)
2. [Quick Start, Environment Setup & Commands](#2-quick-start-environment-setup--commands)
3. ["Where Do I Look?" Task Routing Table](#3-where-do-i-look-task-routing-table)
4. [Repository Structure & Subsystem Reference](#4-repository-structure--subsystem-reference)
5. [End-to-End Runtime Data Flows (ASCII Diagrams)](#5-end-to-end-runtime-data-flows-ascii-diagrams)
6. [Route Map & Screen Guide](#6-route-map--screen-guide)
7. [Shared Data Contracts, Time Domains & Tuning Configuration](#7-shared-data-contracts-time-domains--tuning-configuration)
8. [Scoring Physiology & Math Reference](#8-scoring-physiology--math-reference)
9. [Database Schema, Privacy Architecture & Row-Level Security](#9-database-schema-privacy-architecture--row-level-security)
10. [Non-Negotiable Invariants & "Do Not Break" Traps](#10-non-negotiable-invariants--do-not-break-traps)
11. [Deployment, Static Assets & Content Pipeline Runbooks](#11-deployment-static-assets--content-pipeline-runbooks)
12. [Testing Strategy, Definition of Done & Known Limitations](#12-testing-strategy-definition-of-done--known-limitations)

---

## 1. What PULSE Is & High-Level Architecture

### 1.1 Product Overview
**PULSE** ("Strava for dance") is a browser-based social dance-fitness web application where standing and seated dancers work out to the same choreography, virtual 2.5D coach, songs, crews, and leaderboards.

- **Inclusive Dual-Posture Scoring (`FR-20`, `NFR-08`):** Every dance supports both **Standing** mode (9 full-body segments: arms, torso, thighs, shins) and **Seated** mode (5 upper-body segments: upper arms, forearms, torso, with an independently calibrated angular tolerance curve so wheelchair and chair dancers reach the same Gold and Superstar bands as standing dancers).
- **Physiological Effort + Pose Accuracy (`FR-27` to `FR-32`):** Combines real-time webcam pose matching (30 FPS local MediaPipe BlazePose) with optional Bluetooth Low Energy (BLE) heart-rate broadcasting (`0x180D` / `0x2A37`, such as WHOOP or Garmin) weighted via Banister TRIMP heart-rate reserve, or transparent **No Watch** scoring driven purely by movement accuracy.
- **Privacy-First Social Crews (`FR-02`, `FR-38` to `FR-44`, `NFR-05`):** Dancers share completed workouts to a live feed and crew leaderboards (`Friends`, `City`, `Dance type`). Raw webcam frames never leave the browser, raw body stats (`age`, `sex`, `weightKg`, `heightCm`, `restingHr`, `hrMaxOverride`) and raw heart-rate time series (`samples[]`) are locked behind owner-only Postgres Row-Level Security (RLS), and posts only display estimated calories or average BPM when the author explicitly opts in.

### 1.2 Technology Stack

| Layer | Technology | Version / Configuration |
| :--- | :--- | :--- |
| **Build & Bundler** | Vite + `@vitejs/plugin-react` | `^6.4.6` (`ES2022` target) |
| **UI & Routing** | React + React Router DOM | `^18.3.1` + `^7.18.6` (`BrowserRouter`, 22 routes) |
| **Language** | TypeScript | `^7.0.2` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) |
| **Computer Vision** | `@mediapipe/tasks-vision` | `^1.2.3` (local `/wasm/*` + `/models/pose_landmarker_lite.task`, GPU with CPU fallback) |
| **Audio & Timing** | Web Audio API | Shared `AudioContext`, `getOutputTimestamp()` latency-compensated master clock |
| **Wearable HR** | Web Bluetooth API | Standard GATT Heart Rate Service `0x180D`, Measurement `0x2A37` (8-bit & 16-bit) |
| **Backend & Auth** | Supabase (`@supabase/supabase-js`) | PostgreSQL 15+, Supabase Auth, Row-Level Security (RLS), Realtime (`feed_posts`, `post_kudos`) |
| **Hosting & CDN** | Cloudflare Pages | Automatic HTTPS, SPA routing (`public/_redirects`), 1-year immutable asset cache (`public/_headers`) |
| **Test Runner** | Vitest | `^4.1.12` (`environment: "node"`, deterministic SSR + pipeline mocks) |

### 1.3 Local Offline Media vs. Cloud Social Split & Dual-Mode Adapter
PULSE separates heavy static media from relational social state:

1. **Static Media on Cloudflare Pages CDN (`public/`, `NFR-04`):**
   - MediaPipe WASM binaries (`~30.0 MB` in `public/wasm/`), `pose_landmarker_lite.task` (`5.78 MB` in `public/models/`), and all dance packages (`public/dances/<id>.json`, `<id>.body.json`, `<id>.m4a`, `<id>.jpg`) live strictly as static files served from `public/` with `Cache-Control: public, max-age=31536000, immutable`.
   - Dance templates (~3,500 to 6,400 frames per song) are never stored in Postgres or `localStorage`. Both `createBrowserStore()` and `createSupabaseStore()` load `/dances/index.json` and `/dances/<id>.json` from static assets into process RAM during `store.init()`.
2. **Relational Social & Private Biometric State on Supabase (`src/lib/supabase.ts`):**
   - `isSupabaseConfigured()` in `src/lib/supabase.ts` checks whether `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured (and returns `false` automatically when `import.meta.env.MODE === "test"` unless a test injects a mock client via `setSupabaseClientForTest`).
   - **When configured (Production / `.env.local`):** `src/data/store.ts` exports `createSupabaseStore()` (a write-through in-memory cache backed by Supabase Postgres + Realtime) and `src/auth/accounts.ts` exports `createSupabaseAccounts()` (backed by Supabase Auth). `@supabase/supabase-js` is loaded via dynamic `import("@supabase/supabase-js")` so it is code-split into its own chunk.
   - **When unconfigured (Offline dev / CI / Vitest):** `src/data/store.ts` falls back to `createBrowserStore()` (seeded from `public/seed/*.json` into `localStorage`) and `src/auth/accounts.ts` falls back to `createAccounts()` (local SHA-256 demo auth with password `dance123`).

---

## 2. Quick Start, Environment Setup & Commands

### 2.1 Prerequisites
- **Node.js:** v20+ (v22 or v24 recommended) with `npm`.
- **Browser:** Desktop **Google Chrome** or **Microsoft Edge 120+** (or Android Chrome).
  - Must run on `http://localhost` (or `http://127.0.0.1`) or `https://` (`*.pages.dev`) so the browser enables `navigator.mediaDevices.getUserMedia` (webcam) and `navigator.bluetooth` (Web Bluetooth).
  - *iOS / Safari caveat:* Apple iOS browsers do not support Web Bluetooth; iOS/Safari users can dance in **No Watch** mode.

### 2.2 Running in Local Demo Mode vs. Supabase Cloud Mode

#### Mode A: Zero-Config Local Offline Mode (No `.env.local`)
When `.env.local` is absent (or its variables are blank), PULSE runs 100% locally using `public/seed/*.json` and `localStorage`:
```bash
npm ci
npm run dev
```
- Open `http://localhost:5173`.
- **Seeded Demo Accounts (`/who` or `/login`):** Every seeded profile uses email `<handle>@pulse.demo` (for example `theo-on-beat@pulse.demo` for Standing or `jules-grooves@pulse.demo` for Seated) and password **`dance123`**.
- You can also pick **Guest** (no password) or **New dancer** (quick start).

#### Mode B: Production / Cloud Supabase Mode (With `.env.local`)
Copy `.env.example` to `.env.local` (which is gitignored) and supply your Supabase project URL and publishable anon key:
```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```
- Run `npm run dev`.
- The app activates `createSupabaseStore()` and `createSupabaseAccounts()`: demo `@pulse.demo` password hints and the `"Reset demo data"` button are hidden, `/signup` and `/login` authenticate against Supabase Auth, session persistence restores across reloads via `supabase.auth.getSession()`, and **Guest** mode stays local-only in memory without writing to Postgres.

### 2.3 Developer Command Cheatsheet

```bash
# Install exact lockfile dependencies
npm ci

# Start local Vite dev server (http://localhost:5173)
npm run dev

# Strict TypeScript check across all 225 src/ files (0 errors required)
npm run typecheck

# Run all 85 Vitest suites in Node environment (ignores .env.local automatically)
npm test

# Run a single Vitest file during development
npx vitest run src/data/supabaseStore.test.ts

# Typecheck + production Vite bundle into dist/
npm run build

# Serve production build locally on port 4173 (use for Wi-Fi-off offline QA)
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort

# Optional: run offline Heavy pose scoring calibration suite (requires external NPZ/JSON dir)
PULSE_SCORING_CHECK_DIR=/path/to/scoring-check npx vitest run src/screens/dev/scoringCheck.heavy.test.ts --reporter=verbose
```

---

## 3. "Where Do I Look?" Task Routing Table

| Developer Task | Primary Files to Inspect | Key Exported Functions / Components | Primary Test Files |
| :--- | :--- | :--- | :--- |
| **Camera init, MediaPipe WASM, smoothing & passerby lock** | `src/vision/poseEngine.ts`, `src/vision/oneEuroFilter.ts`, `src/vision/backgroundLock.ts` | `initPoseLandmarker`, `startPose`, `createOneEuroSmoother`, `createBackgroundLock` | `src/vision/poseEngine.test.ts`, `src/vision/oneEuroFilter.test.ts`, `src/vision/backgroundLock.test.ts` |
| **2D segment vector math, mirroring & live skeleton overlay** | `src/vision/segments.ts`, `src/vision/SkeletonOverlay.tsx` | `extractSegments`, `computePoseFrame`, `SkeletonOverlay`, `LiveSkeleton` | `src/vision/segments.test.ts`, `src/vision/SkeletonOverlay.test.tsx`, `src/contracts/contracts.test.ts` |
| **Web Audio playback, latency clock & seeking** | `src/audio/songPlayer.ts`, `src/scoring/scoringClock.ts` | `createSongPlayer`, `heardSongTimeMs`, `songTimeMs`, `scoringTimeMs` | `src/audio/songPlayer.test.ts`, `src/scoring/scoringClock.test.ts` |
| **2.5D virtual coach geometry, head frame & sunset lounge** | `src/coach/CoachCanvas.tsx`, `src/coach/coachLoop.ts`, `src/coach/humanCoach.ts`, `src/coach/coach3d.ts`, `src/coach/figure.ts`, `src/coach/loftStage.ts`, `src/coach/bodyTrack.ts` | `CoachCanvas`, `createHumanCoachDraw`, `drawUpgradedCoachFrame`, `buildFigure`, `headFrame`, `drawFigure`, `loadBodyTrack` | `src/coach/coach3d.test.ts`, `src/coach/CoachCanvas.test.tsx`, `src/coach/bodyTrack.test.ts` |
| **Frame accuracy, seated curve, still gate & beat ratings** | `src/scoring/accuracy.ts`, `src/scoring/motion.ts`, `src/scoring/session.ts`, `src/config.ts` | `scoreFrame`, `bestMatchOffsetMs`, `rateBeat`, `accuracyLevel`, `dancerMotion`, `coachMotion`, `createDanceSession` | `src/scoring/accuracy.test.ts`, `src/scoring/motion.test.ts`, `src/scoring/session.test.ts` |
| **BLE heart-rate pairing, packet parsing & 10 s resting baseline** | `src/hr/heartRate.ts`, `src/hr/parseHeartRate.ts`, `src/hr/activeMonitor.ts`, `src/hr/baseline.ts`, `src/hr/useStartingHeartRate.ts` | `createBleMonitor`, `parseHeartRate`, `getActiveMonitor`, `createHrBaseline`, `useStartingHeartRate` | `src/hr/heartRate.test.ts`, `src/hr/parseHeartRate.test.ts`, `src/hr/baseline.test.ts`, `src/hr/startingHeartRate.test.ts` |
| **TRIMP effort, accuracy ramp & Keytel calories** | `src/scoring/effort.ts`, `src/health/intensity.ts` | `maxHeartRate`, `effortPerSecond`, `pointsDelta`, `accuracyRamp`, `kcalPerMinute`, `workoutIntensity` | `src/scoring/effort.test.ts`, `src/health/intensity.test.ts` |
| **Pre-dance framing, hands-up auto-start & live Dance HUD** | `src/screens/dance/GetReady.tsx`, `src/screens/dance/handsUpGesture.ts`, `src/screens/dance/DancePlay.tsx`, `src/screens/dance/danceHud.ts` | `GetReady`, `createHandsUpHold`, `DancePlay`, `createTrackingFeedback`, `resolveTransportShortcut` | `src/screens/dance/GetReady.test.tsx`, `src/screens/dance/handsUpGesture.test.ts`, `src/screens/dance/DancePlay.test.tsx`, `src/screens/dance/danceHud.test.ts` |
| **Highlight recording, 16:9 side-by-side replay & MP4/WebM export** | `src/clip/videoRecorder.ts`, `src/clip/highlightStore.ts`, `src/clip/bestWindow.ts`, `src/clip/ClipReplay.tsx`, `src/clip/clipExport.ts`, `src/clip/HighlightDownload.tsx` | `createHighlightVideoRecorder`, `saveHighlightClip`, `findBestWindowStartSec`, `ClipReplay`, `exportClip` | `src/clip/ClipReplay.test.tsx`, `src/clip/clipExport.test.ts`, `src/clip/videoRecorder.test.ts`, `src/clip/bestWindow.test.ts` |
| **Supabase client, Postgres store adapter & Realtime sync** | `src/lib/supabase.ts`, `src/data/store.ts`, `src/data/supabaseStore.ts`, `src/data/useStoreRevision.ts` | `isSupabaseConfigured`, `getSupabaseClient`, `ensureSupabaseClient`, `store`, `createSupabaseStore`, `useStoreRevision` | `src/data/supabaseStore.test.ts`, `src/data/store.test.ts` |
| **Supabase Auth, local demo accounts & `/who` switcher** | `src/auth/accounts.ts`, `src/auth/supabaseAccounts.ts`, `src/screens/setup/WhoIsDancing.tsx`, `src/screens/setup/LoginScreen.tsx`, `src/screens/setup/SignupScreen.tsx` | `accounts`, `createAccounts`, `createSupabaseAccounts`, `WhoIsDancing`, `LoginScreen`, `SignupScreen` | `src/auth/supabaseAccounts.test.ts`, `src/auth/accounts.test.ts`, `src/screens/setup/AuthScreens.test.tsx`, `src/screens/setup/WhoIsDancing.test.tsx` |
| **Postgres schema, RLS policies & starter group seed** | `supabase/migrations/001_initial_schema.sql`, `supabase/seed.sql` | 11 tables, `GRANT` rules, `ENABLE ROW LEVEL SECURITY`, `supabase_realtime` publication | `src/data/supabaseStore.test.ts` |
| **Feed posts, kudos, crews, leaderboards & badges** | `src/screens/social/Feed.tsx`, `src/screens/social/SocialPosts.tsx`, `src/screens/social/PostComposer.tsx`, `src/screens/social/Groups.tsx`, `src/screens/social/GroupDetail.tsx`, `src/data/leaderboard.ts`, `src/data/globalLeaderboard.ts`, `src/data/badges.ts` | `SocialPosts`, `PostCard`, `PostComposer`, `computeWeeklyLeaderboard`, `songLeaderboard`, `evaluateNewBadges` | `src/screens/social/Social.test.tsx`, `src/screens/social/PostComposer.test.tsx`, `src/screens/social/Groups.test.tsx`, `src/data/badges.test.ts` |
| **Adding or re-extracting a dance track** | `src/screens/dev/ExtractTool.tsx`, `src/screens/dev/extract.ts`, `dance-sources/tools/*.py`, `public/dances/index.json` | `ExtractTool`, `extractDanceFromVideo`, `parseDance` | `src/screens/dev/extract.test.tsx`, `src/tests/vision-audio/extractPipeline.integration.test.ts` |
| **Cloudflare Pages SPA routing, caching & deployment** | `public/_redirects`, `public/_headers`, `.env.example`, `docs/deploy.md` | SPA `/* /index.html 200` rule, `/wasm/*`, `/models/*`, `/dances/*` immutable cache headers | `npm run build` |

---

## 4. Repository Structure & Subsystem Reference

### 4.1 Top-Level Directory Tree

```text
Pulse/
├── .env.example                     # Template for VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
├── .gitignore                       # Ignores .env*, node_modules/, dist/, CURRENT-TASK.md
├── AGENTS.md                        # Engineering behavioral guidelines & verification workflow
├── LICENSE                          # MIT License
├── README.md                        # Clean-clone quickstart & offline walkthrough
├── RULES.md                         # Team ownership table, locked contracts & conventions
├── hr-test.html                     # Standalone Web Bluetooth 0x180D/0x2A37 hardware diagnostic page
├── index.html                       # App shell HTML with inline .pulse-boot animated splash
├── package.json                     # Scripts & dependencies (React 18, MediaPipe, Supabase, Vite 6, Vitest 4)
├── tsconfig.json                    # Strict ES2022 TypeScript configuration
├── vite.config.ts                   # Vite React plugin + Vitest node environment config
├── Details/                         # Original hackathon specifications (Description.md, requirements.md, Detailed-Tasks.md)
├── dance-sources/                   # Offline Python 3D Heavy pose extraction & scoring calibration scripts
│   ├── README.md
│   ├── scoring-check.md             # Calibrated standing & seated accuracy records across all 4 songs
│   └── tools/
│       ├── extract_body.py          # Runs MediaPipe Heavy landmarker on source MP4 -> .npz
│       ├── process_body.py          # Converts Heavy .npz -> 25-landmark 3D public/dances/<id>.body.json
│       ├── fill_template_arms.py    # Repairs low-visibility 2D template arm segments from Heavy track
│       └── export_scored_landmarks.py
├── docs/
│   ├── demo.md                      # Live presentation script & hardware fallback checklist
│   └── deploy.md                    # Step-by-step Supabase + Cloudflare Pages deployment runbook
├── public/                          # Static assets served directly by Vite / Cloudflare Pages CDN
│   ├── _headers                     # 1-year immutable Cache-Control for /wasm/*, /models/*, /dances/*
│   ├── _redirects                   # Cloudflare Pages SPA fallback (/* /index.html 200)
│   ├── dances/                      # 4 bundled dances: index.json + dance1..4.{json,body.json,m4a,jpg}
│   ├── models/                      # pose_landmarker_lite.task (5.78 MB)
│   ├── seed/                        # Local fallback fixtures: profiles, results, posts, groups, meetups, badges
│   └── wasm/                        # MediaPipe Tasks Vision WASM & JS loader (~30.0 MB)
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql   # 11 Postgres tables, indexes, GRANTs, RLS policies, Realtime publication
│   └── seed.sql                     # Idempotent starter groups seed (3 crews)
└── src/                             # 225 TypeScript/CSS files (140 implementation + 85 test files)
    ├── App.tsx                      # Top header, bottom nav & 22 React Router routes
    ├── config.ts                    # Locked CONFIG tuning constants, 12-point LM order & segment endpoints
    ├── index.css                    # Global design tokens, dark/coral theme & utility classes
    ├── main.tsx                     # bootstrap(): store.init() -> accounts.restoreSession() -> React root
    ├── vite-env.d.ts                # Vite client & Web Bluetooth ambient types
    ├── audio/                       # Web Audio API song player & latency clock
    ├── auth/                        # Dual-mode Accounts adapter (local demo + Supabase Auth)
    ├── badges/                      # 9-badge catalogue, progress math, SVG shield icons & gallery page
    ├── clip/                        # In-RAM video recorder, best 15s window, 16:9 ClipReplay & MP4/WebM export
    ├── coach/                       # 2.5D human coach geometry, head frame, sunset studio loft & loop
    ├── components/                  # Shared DanceCover artwork component with gradient fallback
    ├── contracts/                   # Runtime boundary validators, NotImplementedError & golden contract tests
    ├── data/                        # Dual-mode Store adapter (localStorage + Supabase), leaderboards & analytics
    ├── health/                      # 4-zone %HRmax intensity, Moves/Effort cards, Today ring & workout history
    ├── hr/                          # Web Bluetooth GATT monitor, packet parser & 10s resting HR baseline
    ├── lib/                         # Lazy Supabase client singleton (supabase.ts)
    ├── mocks/                       # Contract-verified fake dance, session, HR monitor, memoryStore & fixtures
    ├── scoring/                     # Frame accuracy, motion still gate, TRIMP effort, clock cap & session state machine
    ├── screens/                     # Route screens grouped by setup/, dance/, profile/, social/, dev/
    ├── shell/                       # App shell widgets: AvatarMenu, CrewTabs, MeSettings
    ├── tests/                       # Cross-module vision + audio integration test suites
    ├── types/                       # Shared domain types & module interfaces (pulse.ts)
    └── vision/                      # MediaPipe poseEngine, One Euro filter, background lock, segments & overlay
```

### 4.2 Detailed `src/` Subsystem Breakdown (`225` Files)

1. **`src/types/pulse.ts` & `src/config.ts` & `src/contracts/` (5 files):**
   - `pulse.ts`: Single source of truth for branded time types (`PerfTimeMs`, `SongTimeMs`), enums, domain objects (`Dance`, `PlayerProfile`, `SessionResult`, `FeedPost`, `Group`, `EarnedBadge`), and module interfaces (`Store`, `SongPlayer`, `HeartRateMonitor`, `LandmarkSmoother`, `BackgroundLock`, `PoseRecorder`).
   - `config.ts`: `CONFIG` tuning constants, `SCORED_LANDMARK_INDICES` (`12` body joints), `LM`, `LM_MIRROR`, `SEGMENT_ENDPOINTS` (`9` segments), `SEGMENT_MIRROR`, and `MODE_SEGMENTS` (`standing` vs. `seated`).
   - `validators.ts`: Runtime contract validators (`assertUnitVec`, `assertSegmentMap`, `assertLandmarks`, `assertRawPoseLandmarks`, `assertPoseFrame`, `parseDance`, `assertSessionResult`, `assertFeedPost`).
   - `contracts.test.ts`: 18 golden math and contract tests.

2. **`src/lib/` & `src/data/` (23 files):**
   - `src/lib/supabase.ts`: Exports `isSupabaseConfigured()`, `getSupabaseClient()`, `ensureSupabaseClient()`, and `setSupabaseClientForTest()`. Ignores `.env.local` when `import.meta.env.MODE === "test"` so unit tests run hermetically.
   - `src/data/store.ts`: Exports the active `store` singleton (`createSupabaseStore()` when configured, else `createBrowserStore()` in browser or `createPreviewStore()` in Node SSR), plus `saveResultHighlight` and `getResultHighlight`.
   - `src/data/supabaseStore.ts`: Write-through in-memory cache backed by Supabase Postgres and Realtime (`feed_posts`, `post_kudos`), enforcing public/private table splitting and optimistic updates with rollback on error.
   - `src/data/useStoreRevision.ts`: React hook (`useStoreRevision()`) subscribing components to `store.subscribe` so background Supabase hydration and Realtime events trigger clean re-renders.
   - Pure data modules: `badges.ts` (`evaluateNewBadges`), `leaderboard.ts` (`computeWeeklyLeaderboard`, Mon-Sun local week), `globalLeaderboard.ts` (`songLeaderboard`, `splitForViewer`), `forYou.ts` (`rankForYou`), `danceWorkoutMeta.ts` (`danceIntensity`, `estimatedKcalRange`), `heartRateTimeline.ts` (`buildHrTimeline`, `findAccuracyPeak`), `weeklySummary.ts` (`computeWeeklySummary`, 150 min goal), `postStats.ts` (`computeAvgBpm`), `postComposer.ts` (`postChoicesFromForm`).

3. **`src/auth/` (4 files):**
   - `accounts.ts`: Exports `accounts` singleton (`createSupabaseAccounts()` when Supabase is configured, else `createAccounts()`), email/password helpers (`isValidEmail`, `normalizeEmail`, `emailForHandle`, `hashPassword`), and types (`Accounts`, `LogInResult`, `SignUpResult`).
   - `supabaseAccounts.ts`: Maps Supabase Auth (`signUp`, `signInWithPassword`, `signOut`, `getSession`) to `public_profiles` + `private_biometrics`, handles email/handle conflicts, restores sessions on reload via `restoreSession()`, and isolates local `p-guest` sessions from Postgres.

4. **`src/vision/` (12 files):**
   - `poseEngine.ts`: Singleton `initPoseLandmarker()` (`/wasm` + `/models/pose_landmarker_lite.task`, GPU to CPU fallback, numeric visibility check) and `startPose(video, onRawFrame)` (`requestVideoFrameCallback` loop with monotonic timestamps, live-only `backgroundLock`, and `OneEuroSmoother`).
   - `oneEuroFilter.ts`: `createOneEuroSmoother()` per-landmark adaptive low-pass filter (`minCutoffHz: 1.5, beta: 40, dCutoffHz: 2.0`), resetting after `> 500 ms` gaps or `v <= 0`.
   - `backgroundLock.ts`: `createBackgroundLock()` rejecting passerby jumps `> 0.35 * width` and re-acquiring after `15` consecutive agreeing frames.
   - `segments.ts`: `extractSegments()` (pixel-space unit vectors) and `computePoseFrame()` (the **only** place in the codebase that mirrors live webcam coordinates: `x -> 1 - x` and swaps L/R via `LM_MIRROR`, zeroing lower-body joints in `seated` mode).
   - `poseRecorder.ts`: `createPoseRecorder()` capturing 12 FPS torso-centered, shoulder-width-normalized 2D silhouette samples.
   - `SkeletonOverlay.tsx`: `<SkeletonOverlay />` and `<LiveSkeleton />` rAF canvas renderer (cyan `"ok"` / amber `"uncertain"`, DPR capped at 2).

5. **`src/audio/` (2 files):**
   - `songPlayer.ts`: `createSongPlayer()` sharing a module-level `sharedAudioCtx`, exposing `load`, `start`, `pause`, `resume`, `seek`, `songTimeMs()`, `heardSongTimeMs(tFrameMs)`, and token-guarded `onEnd`.

6. **`src/coach/` (17 files):**
   - `CoachCanvas.tsx` + `coachLoop.ts`: `360x480` canvas driving the 60 FPS virtual coach from `getSongTimeMs()` and loading `/dances/<id>.body.json`.
   - `bodyTrack.ts`: Parses version-1 25-landmark 3D `.body.json` files (`BODY_TRACK_INDICES = [0, 7, 8, 11..32]`) and interpolates across frames (`<= 250 ms`).
   - `segmentsToBody.ts` + `sampleTemplate.ts`: Binary-search template sampler (`sampleTemplatePose`) and 2D-to-3D fallback (`bodyFromSegments`) when `.body.json` is absent.
   - `coach3d.ts` + `figure.ts` + `humanCoach.ts` + `loftStage.ts`: Perspective stage camera (`stageCamera` standing, `seatedCamera` upper-body), ear-axis front-hemisphere `headFrame` (`maxYawDeg: 75, maxPitchDeg: 25, maxRollDeg: 30`), line-of-sight space buns, depth-sorted convex-hull costume (`buildFigure`, `drawFigure`), and cached offscreen sunset studio lounge (`drawLoft`).
   - `silhouette.ts` + `humanContours.ts` + `recordingContext.ts`: Lightweight 2D silhouette renderer used for headless fallback and non-video highlight replay.

7. **`src/clip/` (12 files):**
   - `videoRecorder.ts`: `createHighlightVideoRecorder` (`MediaRecorder` at `1.5 Mbps`, video-only stream) + `createOverlayLandmarkRecorder` (12 FPS mirrored `[0..1]` landmarks).
   - `highlightStore.ts`: Volatile in-RAM `Map` (capped at `3` clips per tab session, evicting oldest) storing raw `videoBlob`, `videoStartSongMs`, `overlaySamples`, `poseSamples`, and `showLandmarks`.
   - `bestWindow.ts`: `findBestWindowStartSec()` sliding 15 s window maximizing total points (tie-breaking on mean accuracy).
   - `ClipReplay.tsx`: `960x540` 16:9 side-by-side (`YOU` left, `COACH` right) canvas replay with seek gate, `playbackRate` drift controller, zero-flash `lastVideoFrameCanvas` cache, landmark overlay toggle, and Web Audio sound toggle.
   - `clipExport.ts` + `HighlightDownload.tsx`: Mixes decoded song audio slice (`MediaStreamAudioDestinationNode`, silent from speakers) with `canvas.captureStream(60)` into downloadable `.mp4` or `.webm`.

8. **`src/scoring/`, `src/hr/` & `src/health/` (28 files):**
   - `scoring/`: `accuracy.ts` (`scoreFrame`, `rateBeat`, `accuracyLevel`), `motion.ts` (`dancerMotion`, `coachMotion`), `effort.ts` (`maxHeartRate`, `effortPerSecond`, `pointsDelta`, `accuracyRamp`, `kcalPerMinute`), `scoringClock.ts` (`scoringTimeMs`), `session.ts` (`createDanceSession`, `resultHasHeartRate`).
   - `hr/`: `heartRate.ts` (`createBleMonitor`), `parseHeartRate.ts` (`parseHeartRate`), `activeMonitor.ts` (`getActiveMonitor`, `setActiveMonitor`), `baseline.ts` (`createHrBaseline`), `useStartingHeartRate.ts`, `StartingHeartRatePanel.tsx`.
   - `health/`: `intensity.ts` (4 `%HRmax` zones), `MovesCard.tsx`, `EffortCard.tsx`, `HealthSummary.tsx` (`TodayRing`, `HealthToday`, `RecentWorkouts`, `WorkoutHistory`), `healthSummaryLogic.ts`.

9. **`src/badges/`, `src/shell/`, `src/components/` & `src/screens/` (76 files):**
   - `badges/`: `catalogue.ts` (9 badge definitions), `progress.ts`, `BadgeIcon.tsx`, `BadgeDetail.tsx`, `BadgesPage.tsx`.
   - `shell/` & `components/`: `AvatarMenu.tsx`, `CrewTabs.tsx`, `MeSettings.tsx`, `DanceCover.tsx`.
   - `screens/setup/`: `WhoIsDancing.tsx`, `LoginScreen.tsx`, `SignupScreen.tsx`, `ProfileSetup.tsx`, `ProfileForm.tsx`, `profileFormLogic.ts`, `AccountPage.tsx`, `WatchConnect.tsx`, `WatchConnectDialog.tsx`, `QuickSwitchDialog.tsx`, `RequireAuth.tsx`.
   - `screens/dance/`: `GetReady.tsx`, `getReadyCamera.ts`, `handsUpGesture.ts`, `DancePlay.tsx`, `danceHud.ts`.
   - `screens/social/`: `Catalogue.tsx`, `SongPage.tsx`, `RankingTable.tsx`, `Results.tsx`, `ResultsChart.tsx`, `PostComposer.tsx`, `SocialPosts.tsx`, `Feed.tsx`, `Groups.tsx`, `GroupDetail.tsx`, `ProfilePage.tsx`, `WeeklyGoalCard.tsx`.
   - `screens/profile/`: `DancerProfile.tsx`, `dancerSummary.ts`.
   - `screens/dev/`: `ExtractTool.tsx`, `extract.ts`, `Coach3dPreview.tsx`, `coach3dDraw.ts`, `scoringCheck.ts`.

---

## 5. End-to-End Runtime Data Flows (ASCII Diagrams)

### 5.1 Live Dance Pipeline (`GetReady` -> `DancePlay` -> `Results`)

```text
[/dance/:id/ready (GetReady.tsx)]
  ├─ getUserMedia(1280x720) -> <video scaleX(-1)> -> startPose() -> computePoseFrame(raw, mode)
  ├─ Framing feedback ("Step back..." / "We see you!") + unflipped <SkeletonOverlay />
  ├─ BLE Watch (optional): useStartingHeartRate() -> 10s median resting baseline [40 .. HRmax - 30]
  └─ Start trigger: Hands-up overhead 1.5s hold (createHandsUpHold) OR "I'm ready" button 1.0s hold
        │
        ▼ navigates to /dance/:id/play with router state { startBaseline, noWatch }
[/dance/:id/play (DancePlay.tsx)]
  ├─ Parallel init: getUserMedia() + initPoseLandmarker() (/wasm + /models) + songPlayer.load(dance)
  ├─ 3-2-1 countdown -> songPlayer.start() + HighlightVideoRecorder.start()
  │
  ├─ Per Video Frame (requestVideoFrameCallback in poseEngine.ts):
  │    video -> detectForVideo(monotonicTs) -> backgroundLock.accept() [live webcam only]
  │          -> OneEuroSmoother.smooth() -> RawPoseLandmarks (PerfTimeMs, unmirrored)
  │          -> computePoseFrame(raw, profile.mode) (PoseFrame, mirrored ONCE)
  │                ├─► LiveSkeleton rAF canvas overlay (unflipped)
  │                ├─► trackingFeedback.observe() ("waiting" | "tracked" | "uncertain" | "absent")
  │                └─► tSong = songPlayer.heardSongTimeMs(raw.tFrameMs) (SongTimeMs)
  │                      ├─► score = scoreFrame(frame, tSong, dance, mode) -> session.addFrameScore()
  │                      ├─► session.addPose(tSong, frame.points, width/height) [still detection]
  │                      └─► overlayRecorder.push() & poseRecorder.push() [when !practiceMode]
  │
  ├─ Per Animation Frame (rAF HUD loop in DancePlay.tsx):
  │    session.advance(scoringTimeMs(player, nowMs), nowMs)
  │      ├─ Emits 1s ScoreSample (Banister TRIMP effort w/ watch OR NO_WATCH_EFFORT = 0.8)
  │      ├─ Applies 2s rolling accuracy, 3s trackingHoldSec, 2s still-detection cutoff ("Keep moving!")
  │      └─ Evaluates beat windows -> popups ("Perfect!" / "Good!" / "OK" / "Keep going!") + xN streak
  │
  └─ Finish (Song onEnd, "Skip (demo only)" after 15s, or Quit early):
       ├─ Practice Mode (if user used -10s/+10s seek) -> discards recorders, navigates to /dances
       └─ Official Run -> session.finish() -> store.saveResult(result) + evaluateNewBadges()
                        -> saveResultHighlight() (15s 2D silhouette to localStorage + Supabase)
                        -> saveHighlightClip() (transient webcam Blob in RAM highlightStore, max 3)
                        -> navigates to /results/:resultId ({ state: { justFinished: true } })
```

### 5.2 2.5D Coach Rendering Loop (`CoachCanvas.tsx`)

```text
<CoachCanvas dance={dance} getSongTimeMs={...} mode={profile?.mode} /> (360x480 canvas)
  ├─ useEffect([dance.id]): loadBodyTrack(dance.id) fetches /dances/<id>.body.json -> parseBodyTrack()
  └─ startCoachLoop(ctx, canvas, getFrames, getSongTimeMs, requestAnimationFrame):
       ├─ Reads tSongMs = getSongTimeMs() once per rAF tick (stateless across play, pause, seek)
       ├─ sampleTemplatePose(dance.frames, tSongMs) -> binary search + shorter-arc 2D segment blend
       └─ createHumanCoachDraw(ctx, makeCanvas, getTrack, getMode):
            ├─ Caches 3 offscreen layers (stage, body, tint) keyed by canvas size + PosturalMode
            ├─ drawLoft(stage.ctx, cam, w, h) paints sunset studio lounge once per resize/mode change
            ├─ Pose source: sampleBodyTrack(track, tSongMs) ?? bodyFromSegments(sample.segments)
            ├─ Camera: stageCamera(w, h) [standing] OR seatedCamera(w, h) [seated, upperBodyOnly=true]
            ├─ buildFigure(pose, cam, seated):
            │    ├─ Projects 25 3D landmarks, builds organic limb outlines & convex-hull jacket/pelvis
            │    ├─ Computes ear-axis headFrame() clamped to front hemisphere (+-75 deg yaw)
            │    └─ Sorts parts far-to-near by horizontal stage Z depth
            └─ drawFigure() paints contact shadow, floor reflection, white glow halo, costume & face
```

### 5.3 Highlight Replay & Export (`ClipReplay.tsx` & `clipExport.ts`)

```text
[/results/:resultId or Feed <PostedHighlight />]
  ├─ RAM Video Clip (same tab session): getHighlightClip(resultId) -> { videoBlob, overlaySamples, ... }
  └─ Persisted 2D Silhouette (reload / other users' posts): getResultHighlight(resultId) -> { samples }
        │
        ▼
  <ClipReplay dance={dance} userVideoBlob={...} overlaySamples={...} showLandmarks={...} /> (960x540)
  ├─ Hidden <video> keyed strictly on [userVideoBlob] (toggling landmarks never reloads the video element)
  ├─ Seek Gate (awaitingSeek + 600ms timeout) freezes elapsedMs until video completes initial/loop seek
  ├─ Drift Controller (computeVideoSyncAction):
  │    ├─ Deadband <= 0.04s: playbackRate = 1.0
  │    ├─ Moderate drift < 0.75s: nudges playbackRate within [0.92 .. 1.08]
  │    └─ Hard drift >= 0.75s: issues hard currentTime seek (with 1500ms cooldown)
  ├─ Left Pane (YOU, 480x540):
  │    ├─ With videoBlob: draws mirrored cover-crop into lastVideoFrameCanvas (prevents silhouette flash)
  │    │                  + optional drawVideoOverlayLandmarks() when "Show body landmarks" is checked
  │    └─ Without videoBlob: renders 2D torso-centered silhouette from saved ResultHighlight.samples
  ├─ Right Pane (COACH, 480x540): drawUpgradedCoachFrame(dance, tSongMs, bodyTrack)
  └─ Export (<HighlightDownload /> -> exportClip in clipExport.ts):
       ├─ Fetches & decodes dance.audioUrl slice BEFORE calling onRecordingStart()
       ├─ Restarts ClipReplay at 0.00s in lockstep with silent MediaStreamAudioDestinationNode
       └─ Mixes canvas.captureStream(60) + audio track into MediaRecorder (.mp4 preferred, else .webm)
```

### 5.4 Cloud Auth, Write-Through Cache & Realtime Sync (`supabaseStore.ts`)

```text
[src/main.tsx bootstrap()]
  ├─ await store.init()
  │    ├─ Loads static /dances/index.json & /dances/<id>.json into RAM (never queries Postgres for dances)
  │    ├─ Parallel SELECTs from Supabase: public_profiles, groups, group_members, session_results,
  │    │  feed_posts, post_groups, post_kudos, earned_badges
  │    ├─ If signed in (supabase.auth.getSession()): SELECTs owner-only private_biometrics & session_private_data
  │    ├─ Hydrates in-memory state (other users get placeholder body stats; shared posts attach opted-in
  │    │  shared_calories_kcal and synthetic 1-sample BLE avg_bpm; every post passes assertFeedPost)
  │    └─ Subscribes to Supabase Realtime channel "pulse-social-realtime" (feed_posts & post_kudos)
  └─ await accounts.restoreSession() -> sets active profile ID -> renders <App />

[Synchronous UI Write (e.g. store.saveResult / createPost / toggleKudos / joinGroup)]
  ├─ 1. Validates input immediately via assertSessionResult() / assertFeedPost()
  ├─ 2. Applies optimistic update to in-memory CacheState & fires notify() -> useStoreRevision() re-renders UI
  └─ 3. Persists asynchronously to Supabase Postgres tables (splits public vs. private rows)
        ├─ On success: Realtime broadcasts feed_posts / post_kudos changes to other connected browsers
        └─ On failure: logs warning, reverts optimistic cache state, and notifies UI subscribers
```

---

## 6. Route Map & Screen Guide

All 22 routes are defined in `src/App.tsx`. The top navigation bar (`PULSE` brand link, `Me`, `Feed`, `Dance` tabs, and `AvatarMenu`) and mobile bottom navigation bar are hidden on auth routes (`/login`, `/signup`, `/who`) and active dance routes (`/dance/:id/ready`, `/dance/:id/play`).

| Route Path | Component (`src/...`) | Auth Gate | Nav Bars | Primary Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| `/login` | `screens/setup/LoginScreen.tsx` | Public | Hidden | Email + password login (`signInWithPassword` in Supabase mode; `dance123` hint shown only in local demo mode) + remembered account tiles. |
| `/signup` | `screens/setup/SignupScreen.tsx` | Public | Hidden | Account creation (email, password, confirm) wrapping `ProfileForm` (`mode="signup"`). Surfaces email-taken, handle-taken, or confirm-email errors. |
| `/who` | `screens/setup/WhoIsDancing.tsx` | Public | Hidden | Front door dancer switcher: 1-tap remembered tiles (green dot), password prompt for unremembered local accounts, **Guest** tile (`p-guest`), and **New dancer** tile. |
| `/` | `<Navigate to="/me" replace />` | `RequireAuth` | Redirect | Redirects authenticated visits to `/me` (unauthenticated visits bounce to `/who` via `RequireAuth`). |
| `/me` | `screens/social/ProfilePage.tsx` + `shell/MeSettings.tsx` | `RequireAuth` | Shown (`Me`) | Personal hub: `<HealthToday />` daily 300 kcal ring, coral **Start Workout** CTA, `<WeeklyGoalCard />` (150 min weekly goal + expandable Mon-Sun breakdown), `<RecentWorkouts />`, badges preview, own posts, settings, and local-only **Reset demo data**. |
| `/me/workouts` | `health/HealthSummary.tsx` (`WorkoutHistory`) | `RequireAuth` | Shown (`Me`) | Reverse-chronological personal workout log (includes both completed and quit-early runs, duration, private calories, and 4-zone intensity chip). |
| `/account` | `screens/setup/AccountPage.tsx` | `RequireAuth` | Shown (`Me`) | Opened from `AvatarMenu`: watch connection status row, inline open `ProfileForm` (`mode="edit"`), and **Log out** button. |
| `/profile/setup` | `screens/setup/ProfileSetup.tsx` | `RequireAuth` | Shown (`Me`) | Profile overview (`CurrentProfileCard`), `<ProfileSwitcher />`, and `?edit=1` full profile editor (`?new=1` logs out and redirects to `/signup`). |
| `/watch` | `screens/setup/WatchConnect.tsx` | `RequireAuth` | Shown (`Me`) | Web Bluetooth pairing (`0x180D` / `0x2A37`), live BPM readout, 1 s staleness poll, WHOOP/Garmin broadcast instructions on `NotFoundError`, Disconnect, and Continue to `/me`. |
| `/badges` | `badges/BadgesPage.tsx` | `RequireAuth` | Shown (`Me`) | Full 9-badge trophy shelf grouped by `Milestones`, `Points clubs`, and `Crew`, with `?badge=<id>` modal inspector (`BadgeDetail`). |
| `/dances` | `screens/social/Catalogue.tsx` | `RequireAuth` | Shown (`Dance`) | Standing/Seated mode switcher, difficulty filter chips (`All`, `Easy`, `Medium`, `Hard`), song cards with cover art, BPM, intensity badge (`Light`, `Steady`, `High-energy cardio`), and `"Seated · upper body"` badge. |
| `/dances/:id` | `screens/social/SongPage.tsx` | `RequireAuth` | Shown | Dedicated song page: cover, metadata, **Start dance** CTA -> `/dance/:id/ready`, rough `~min-max kcal est.` guide, and all-time top-5 + pinned viewer `RankingTable`. |
| `/dance/:id/ready` | `screens/dance/GetReady.tsx` | `RequireAuth` | Hidden | Pre-dance framing: mirrored webcam + `SkeletonOverlay`, `FramingGuideSvg`, `WatchConnectDialog`, `QuickSwitchDialog`, 10 s resting HR calibration, **hands-up 1.5 s** auto-start ring, and `I'm ready` button. |
| `/dance/:id/play` | `screens/dance/DancePlay.tsx` | `RequireAuth` | Hidden | Live workout stage: side-by-side `COACH` (`CoachCanvas`) and `YOU` (`<video>` + `LiveSkeleton`), score strip (`pts`, 4-dot `Moves` meter, pulsing 4-zone heart, timer), **"Skip (demo only)"** button (unlocks at 15 s), auto-hiding transport (`-10s`, `Pause`, `+10s`, `Restart`, `Quit`), Practice Mode banner, and pause/quit modals. |
| `/results/:resultId` | `screens/social/Results.tsx` | `RequireAuth` | Shown | Post-workout summary: animated `CountUp` points, duration, private estimated calories, `MovesCard`, `EffortCard`, inline SVG `ResultsChart` (4-zone HR curve or accuracy curve), `BadgeUnlock` modal on fresh completion, 16:9 `<ClipReplay />` + landmark checkbox + `<HighlightDownload />`, and `<PostComposer />` (**Share to Crew**). |
| `/feed` | `shell/CrewTabs.tsx` + `screens/social/Feed.tsx` | `RequireAuth` | Shown (`Feed`) | Segmented `Feed | Groups` header + newest-first `SocialPosts` (points, level medal, effort `♥` chip, opt-in calories & avg BPM, collapsible highlight replay, kudos toggle, and `"Try this dance"` link on others' posts). |
| `/groups` | `shell/CrewTabs.tsx` + `screens/social/Groups.tsx` | `RequireAuth` | Shown (`Feed`) | Category filters (`All`, `Friends`, `City`, `Dance type`), **"Your groups"** vs. **"Discover groups"**, member counts, and Join/Leave actions. |
| `/groups/:id` | `shell/CrewTabs.tsx` + `screens/social/GroupDetail.tsx` | `RequireAuth` | Shown (`Feed`) | Crew hub: weekly featured dance card (`"Friday Night Fun"` for McGill crew, `"This week's dance"` for others), Mon-Sun weekly leaderboard, and group-scoped feed posts. |
| `/u/:playerId` | `screens/profile/DancerProfile.tsx` | `RequireAuth` | Shown | Public dancer profile (redirects own ID to `/me`): display name, handle, mode badge, weekly/total points, completed count, shared groups (`"✓ You're in this too"`), earned badges, and public posts. Never exposes private biometrics, email, or unshared HR/calories. |
| `/u/:playerId/badges` | `badges/BadgesPage.tsx` | `RequireAuth` | Shown | Read-only badge gallery for another dancer. |
| `/dev/extract` | `screens/dev/ExtractTool.tsx` | Public | Shown | Developer tool to extract `public/dances/<id>.json` templates from choreography `.mp4` videos and preview the 2.5D coach (`Coach3dPreview`). |
| `*` | `<Navigate to="/dances" replace />` | `RequireAuth` | Redirect | Catch-all fallback to `/dances`. |

---

## 7. Shared Data Contracts, Time Domains & Tuning Configuration

### 7.1 Branded Time Domains (`src/types/pulse.ts`)
Never mix camera wall-clock timestamps with song playback timestamps. TypeScript enforces this at compile time via branded numbers:
- **`PerfTimeMs`** (`perfMs(n)`): `performance.now()` / `requestVideoFrameCallback` timestamp in milliseconds. Used for raw camera frames (`RawPoseLandmarks.tFrameMs`, `PoseFrame.tFrameMs`), One Euro smoothing, tracking loss timers, and BLE `HrReading.atMs`.
- **`SongTimeMs`** (`songMs(n)`): Milliseconds from `t = 0` of the audio file. Used for `Dance.beatsMs`, `TemplateFrame.tMs`, `RecordedPoseSample.tSongMs`, coach rendering, and `scoreFrame`.
- **Conversion:** Convert `PerfTimeMs` to `SongTimeMs` exclusively via `player.heardSongTimeMs(tFrameMs)` (for incoming video frames) or `scoringTimeMs(player, nowMs)` (for the 1 Hz session scoring loop).

### 7.2 Runtime Boundary Validators (`src/contracts/validators.ts`)
Every boundary crossing is checked at runtime:
- `assertUnitVec(v, where)`: Checks 2-element finite array with `|Math.hypot(v[0], v[1]) - 1| <= 1e-6`.
- `assertSegmentMap(m, allowed, where)`: Rejects unknown segment keys, `null`/`undefined` values (unusable segments must be omitted from the object, never `null` or `[0, 0]`), and non-unit vectors.
- `assertLandmarks(points, where)`: Checks length `=== 12`, finite `x, y, v`, and `0 <= v <= 1`.
- `assertPoseFrame(f, mode)`: Checks `usableRatio === Object.keys(f.segments).length / MODE_SEGMENTS[mode].length` and `tracking === (usableRatio < CONFIG.uncertainUsableRatio ? "uncertain" : "ok")`.
- `parseDance(json)`: Validates untrusted dance JSON on load. Enforces non-empty trimmed `artist` (if present), local-only `coverUrl` (rejects `http://`, `https://`, `//`), positive `aspectRatio`, and strictly increasing `beatsMs` and `frames[i].tMs`.
- `assertSessionResult(r)`: Enforces non-empty `id`, `playerId`, `danceId`, `0 <= accuracyPct <= 100`, **`!r.completed => r.totalPoints === 0`**, and array `samples`.
- `assertFeedPost(p)`: Strictly whitelists **`POST_KEYS = ["id", "authorId", "resultId", "showCalories", "showHeartRate", "hasClip", "groupIds", "kudosBy", "createdAtIso"]`**. Throws `Error("[contract] FeedPost: forbidden keys: ...")` if any extra property (such as `heartRate`, `avgBpm`, `caloriesKcal`, `weightKg`, `age`, or `samples`) is attached to a `FeedPost` object.

### 7.3 Shared Tuning Constants (`CONFIG` in `src/config.ts`)

All gameplay thresholds live in `src/config.ts`:

| `CONFIG` Key | Value | Meaning & Calibration Context |
| :--- | :--- | :--- |
| `visibilityMin` | `0.55` | Minimum landmark visibility `v` (`0..1`) required to use a joint in segments, motion, or hands-up start. |
| `uncertainUsableRatio` | `0.5` | Frame tracking becomes `"uncertain"` when fewer than half of the mode's segments are usable (`< 5/9` standing, `< 3/5` seated). |
| `fullScoreDeg` | `10` | Standing angular error (`<= 10 deg`) that earns a full `1.0` segment score. |
| `toleranceDeg` | `40` | Standing angular error (`>= 40 deg`) where segment score reaches `0.0` (linear ramp from `10 deg` to `40 deg`). |
| `seatedCurve` | `{ fullScoreDeg: 25, toleranceDeg: 60 }` | Seated angular error curve (`<= 25 deg` earns `1.0`, `>= 60 deg` earns `0.0`) calibrated for upper-body parity (`NFR-08`). |
| `matchWindowMs` | `{ before: 240, after: 120 }` | Template search window `[tSong - 240ms, tSong + 120ms]` around each camera frame. |
| `camDelaySec` | `0.045` | `45 ms` camera pipeline latency subtracted in `heardSongTimeMs` and `scoringTimeMs`. |
| `oneEuro` | `{ minCutoffHz: 1.5, beta: 40, dCutoffHz: 2.0 }` | One Euro smoother parameters tuned for normalized `0..1` coordinates at 30 FPS. |
| `backgroundJump` | `0.35` | Max single-frame horizontal torso jump (`35%` of frame width) before `backgroundLock` rejects a passerby. |
| `backgroundReacquireFrames` | `15` | Consecutive frames (`~0.5 s` at 30 FPS) agreeing on a new position required to move the background lock anchor. |
| `rating` | `{ perfect: 0.85, good: 0.65, ok: 0.40 }` | Beat rating thresholds compared against the mean of the best half of frame scores in that beat interval. |
| `level` | `{ superstar: 85, gold: 70, silver: 66 }` | Final session `accuracyPct` medal cutoffs (`< 66%` is `"bronze"`). |
| `accRollingSec` | `2` | `2 s` rolling window for live HUD accuracy and per-second points. |
| `trackingHoldSec` | `3` | Holds last confident accuracy for up to `3 s` during brief tracking loss before dropping accuracy and points to `0`. |
| `pointsScale` | `10` | Base multiplier for per-second points (`max 10 pts/s` with watch at `effort = 1.0, acc >= 0.85`). |
| `pointsAccFloor` | `0.2` | Minimum accuracy weight factor (`0.2 + 0.8 * ramp(acc)`) when dancing with a live watch. |
| `pointsAccRamp` | `{ from: 0.45, to: 0.85 }` | Linear ramp range mapping rolling accuracy `0.45..0.85` to `0..1`. |
| `still` | `{ dancerMin: 0.5, coachMin: 10, holdSec: 2 }` | Anti-farming gate: if dancer moves `< 0.5` shoulder-widths/s while coach moves `>= 10 deg/s` for `2 s`, status locks to `"still"` (`0 pts`). |
| `restingHrDefault` | `65` | Default resting heart rate (BPM) when left blank on profile setup. |
| `hrDropHoldSec` | `10` | Holds the last live BLE heart-rate reading for `10 s` after a packet drop before zeroing effort. |
| `clipLengthSec` / `clipFps` | `15` / `12` | Highlight clip duration (`15 s`, also minimum play time to unlock `"Skip (demo only)"`) and pose capture FPS (`12`). |
| `forYou` | `{ lookback: 3, upPct: 80, downPct: 66 }` | Adaptive recommendation thresholds over last 3 completed dances (`src/data/forYou.ts`). |
| `badges` | `{ streakDays: 3, podiumPlaces: 3, clubPoints: { 1k: 1000, 3k: 3000, 5k: 5000, 10k: 10000 } }` | Unlock thresholds for `on_fire`, `podium`, and cumulative point clubs. |

### 7.4 Important Module-Local Constants
- **Pre-Dance HR Baseline (`src/hr/baseline.ts`):** `BASELINE_WINDOW_SEC = 10`, `BASELINE_TIMEOUT_SEC = 15`, `BASELINE_MIN_READINGS = 3`, `BASELINE_MIN_BPM = 40`, `BASELINE_HEADROOM_BPM = 30`.
- **Session Scoring (`src/scoring/session.ts`):** `HR_LIVE_SEC = 3`, `NO_WATCH_EFFORT = 0.8`.
- **Hands-Up Start (`src/screens/dance/handsUpGesture.ts`):** `HANDS_UP_START_MS = 1500`, `OVERHEAD_MARGIN_OF_SHOULDER_SPAN = 0.75`.
- **Dance Play HUD (`src/screens/dance/DancePlay.tsx`):** `HUD_UPDATE_MS = 100`, `CANT_SEE_MS = 2000`, `CONTROLS_HIDE_MS = 3000`, `STREAK_MIN = 3`, `SEEK_STEP_MS = 10_000`, `POPUP_MS = 600`.
- **Coach 3D Head Clamp (`src/coach/coach3d.ts`):** `LOOK.head = { rx: 0.09, ry: 0.116, maxYawDeg: 75, maxPitchDeg: 25, maxRollDeg: 30 }`.
- **Workout Intensity & Goals (`src/health/intensity.ts`, `src/health/healthSummaryLogic.ts`, `src/data/weeklySummary.ts`):** `ZONE_BOUNDS = { moderate: 0.60, hard: 0.70, max: 0.85 }`, `MIN_MEASURED_SEC = 10`, `DAILY_KCAL_GOAL = 300`, `WEEKLY_MOVEMENT_GOAL_MIN = 150`.
- **ClipReplay Sync (`src/clip/ClipReplay.tsx`):** `VIDEO_DRIFT_DEADBAND_SEC = 0.04`, `VIDEO_DRIFT_HARD_SEEK_SEC = 0.75`, `VIDEO_HARD_SEEK_COOLDOWN_MS = 1500`, `VIDEO_RATE_MIN = 0.92`, `VIDEO_RATE_MAX = 1.08`, `VIDEO_SEEK_GATE_TIMEOUT_MS = 600`.

---

## 8. Scoring Physiology & Math Reference

### 8.1 Pixel-Space 2D Segment Vectors (`src/vision/segments.ts`)
1. MediaPipe emits normalized `0..1` coordinates `(x, y)` with `y` pointing down.
2. For `computePoseFrame(raw, mode)` (live webcam), landmarks are mirrored **once**: `x_m = 1 - x` and left/right indices are swapped via `LM_MIRROR = [1, 0, 3, 2, 5, 4, 7, 6, 9, 8, 11, 10]`. In `"seated"` mode, knee and ankle visibilities (`indices 8..11`) are zeroed (`v = 0`).
3. For each segment in `MODE_SEGMENTS[mode]`, if all endpoint landmarks have `v >= 0.55`, the direction vector from the mean of `from` to the mean of `to` is scaled into **pixel space** before normalization so aspect ratio (`width x height`) never distorts limb angles:
   $$\Delta x = (x_{\text{to}} - x_{\text{from}}) \cdot \text{width}, \quad \Delta y = (y_{\text{to}} - y_{\text{from}}) \cdot \text{height}, \quad \vec{u} = \frac{(\Delta x, \Delta y)}{\sqrt{\Delta x^2 + \Delta y^2}}$$

### 8.2 Frame Accuracy & `maxShared` Normalization (`src/scoring/accuracy.ts`)
1. If `frame.tracking === "uncertain"`, `scoreFrame` returns `null`.
2. Candidate template frames are binary-searched within `[tSong - 240ms, tSong + 120ms]`.
3. A template candidate is eligible only if it shares at least `ceil(MODE_SEGMENTS[mode].length * 0.5)` usable segments with the dancer (`>= 5` standing, `>= 3` seated).
4. For each shared segment with unit vectors $\vec{a}, \vec{b}$, the angular error in degrees is $\theta = \arccos(\text{clamp}(\vec{a}\cdot\vec{b}, -1, 1)) \cdot \frac{180}{\pi}$, and the segment score is:
   $$s(\theta) = \begin{cases} 1 & \theta \le F \\ \max\left(0, 1 - \frac{\theta - F}{T - F}\right) & \theta > F \end{cases}$$
   where Standing uses $(F = 10^\circ, T = 40^\circ)$ and Seated uses $(F = 25^\circ, T = 60^\circ)$.
5. To prevent a sparse template frame (having fewer visible segments) from out-scoring a complete template frame, each candidate's summed segment score is divided by **`maxShared`** (the maximum number of shared segments across all eligible candidates in the time window), and `scoreFrame` returns the highest candidate score in `0..1`.

### 8.3 Still-Detection Anti-Farming Gate (`src/scoring/motion.ts` & `session.ts`)
- Over each 1-second window, `dancerMotion` computes the mean path speed of visible limb joints (`lElbow..rWrist`, `lKnee..rAnkle`) in pixel-aspect coordinates divided by median shoulder width (units: **shoulder-widths/sec**).
- `coachMotion` computes the mean angular velocity of the template's segments (units: **deg/sec**).
- If `dancerMotion < 0.5` while `coachMotion >= 10` for `2` consecutive seconds (`CONFIG.still.holdSec`), session status enters **`"still"`**:
  - `stillThroughMs` discards prior moving frames from the rolling accuracy buffer.
  - Emitted seconds receive `accuracy = 0` and `points = 0`.
  - Beats occurring while `"still"` record a score of `0` without showing rating pop-ups, and the HUD displays `"Keep moving!"`.

### 8.4 Beat Ratings & Final Accuracy Medal (`src/scoring/accuracy.ts` & `session.ts`)
- For each beat interval $[b_i, b_{i+1})$, non-null frame scores are sorted descending and the **best half** ($\lceil n / 2 \rceil$) are averaged to produce `beatScore`:
  - `beatScore >= 0.85` -> `"perfect"` (HUD popup: `"Perfect!"`)
  - `beatScore >= 0.65` -> `"good"` (HUD popup: `"Good!"`)
  - `beatScore >= 0.40` -> `"ok"` (HUD popup: `"OK"`)
  - `beatScore < 0.40` -> `"miss"` (HUD popup: `"Keep going!"`, resets streak)
- Final `SessionResult.accuracyPct` is the mean of all rated beat scores $\times 100$ (or mean rolling accuracy $\times 100$ if a short test run had no beat boundaries).
  - `>= 85%`: `"superstar"` | `>= 70%`: `"gold"` | `>= 66%`: `"silver"` | `< 66%`: `"bronze"`.

### 8.5 Heart-Rate Reserve, Banister TRIMP, Points & Keytel Calories (`src/scoring/effort.ts`)
1. **Max Heart Rate (Tanaka et al., 2001):**
   $$HR_{\max} = \text{profile.hrMaxOverride} ?? \text{round}(208 - 0.7 \times \text{age})$$
2. **Pre-Dance Resting Baseline (`src/hr/baseline.ts`):**
   - Collects live BLE readings on `/dance/:id/ready` over a `10 s` window. Once `>= 3` readings arrive, takes the **median** BPM, clamped to $[40,\ \max(40, HR_{\max} - 30)]$. Falls back to `profile.restingHr` (clamped to the same range) if no watch is ready within `15 s`.
3. **Banister TRIMP Effort Factor (`effortPerSecond`):**
   $$x = \text{clamp}\left(\frac{\text{bpm} - HR_{\text{rest}}}{HR_{\max} - HR_{\text{rest}}}, 0, 1\right), \quad E = x \cdot a \cdot e^{b x}$$
   where $(a, b) = (0.64, 1.92)$ for `"male"`, $(0.86, 1.67)$ for `"female"`, and their average $(0.75, 1.795)$ for `"other"`.
4. **Accuracy Ramp & Per-Second Points (`pointsDelta`):**
   $$\text{ramp}(acc) = \text{clamp}\left(\frac{acc - 0.45}{0.85 - 0.45}, 0, 1\right)$$
   - **With Watch (`noWatch = false`):** $\Delta P = 10 \cdot E \cdot (0.2 + 0.8 \cdot \text{ramp}(acc))$ when `status === "dancing"`, else `0`.
   - **Without Watch (`noWatch = true`, `NO_WATCH_EFFORT = 0.8`):** $\Delta P = 10 \cdot 0.8 \cdot \text{ramp}(acc) = 8 \cdot \text{ramp}(acc)$ when `status === "dancing"`, else `0` (max `8 pts/s`).
5. **Gross Calorie Rate (`kcalPerMinute`, Keytel et al., 2005):**
   - Only accrued on watch-connected runs while a valid BLE reading is held (`<= 10 s` old); returns `0` when `bpm <= 0` or in No-Watch mode:
     - Male: $\max(0, (-55.0969 + 0.6309 \cdot \text{bpm} + 0.1988 \cdot \text{kg} + 0.2017 \cdot \text{age}) / 4.184)$
     - Female: $\max(0, (-20.4022 + 0.4472 \cdot \text{bpm} - 0.1263 \cdot \text{kg} + 0.074 \cdot \text{age}) / 4.184)$
     - Other: arithmetic mean of the male and female rates.

---

## 9. Database Schema, Privacy Architecture & Row-Level Security

### 9.1 Supabase PostgreSQL Tables (`supabase/migrations/001_initial_schema.sql`)

Every table in `public` has `ENABLE ROW LEVEL SECURITY` turned on, explicit least-privilege `GRANT` statements for `anon` and `authenticated`, and `auth.uid()` policies:

| Table | Primary Key & Foreign Keys | Columns | RLS Policy Summary |
| :--- | :--- | :--- | :--- |
| **`public_profiles`** | `id uuid PK -> auth.users(id) cascade` | `handle text unique` (`^[a-z0-9_-]{3,20}$`), `display_name text` (`1..40`), `mode text` (`standing`\|`seated`), `created_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). `INSERT/UPDATE`: `authenticated` where `auth.uid() = id`. |
| **`private_biometrics`** | `user_id uuid PK -> public_profiles(id) cascade` | `age int` (`13..100`), `sex text` (`male`\|`female`\|`other`), `weight_kg numeric` (`30..250`), `height_cm numeric` (`100..230`), `resting_hr int` (`30..120`), `hr_max_override int null`, `updated_at timestamptz` | **Strictly owner-only** (`anon` has zero `GRANT`; `authenticated` `SELECT/INSERT/UPDATE/DELETE` requires `auth.uid() = user_id`). |
| **`groups`** | `id text PK` | `name text`, `kind text` (`friends`\|`city`\|`dance_type`), `group_dance_ids text[]`, `created_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). Seeded via `supabase/seed.sql`. |
| **`group_members`** | `(group_id, user_id) PK` | `group_id -> groups(id)`, `user_id -> public_profiles(id)`, `joined_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). `INSERT/DELETE`: `authenticated` where `auth.uid() = user_id`. |
| **`session_results`** | `id text PK` | `player_id uuid -> public_profiles(id)`, `dance_id text`, `completed boolean`, `total_points int`, `accuracy_pct numeric`, `level text`, `duration_sec int`, `best_window_start_sec numeric`, `has_heart_rate boolean`, `avg_bpm int null`, `created_at timestamptz` | `SELECT`: `completed = true or auth.uid() = player_id` (quit-early runs are invisible to other users). `INSERT/UPDATE`: `auth.uid() = player_id`. |
| **`session_private_data`** | `result_id text PK -> session_results(id) cascade` | `player_id uuid -> public_profiles(id)`, `calories_kcal numeric`, `samples jsonb` (`ScoreSample[]`) | **Strictly owner-only** (`anon` has zero `GRANT`; `authenticated` `SELECT/INSERT/UPDATE/DELETE` requires `auth.uid() = player_id`). |
| **`feed_posts`** | `id text PK` | `author_id uuid -> public_profiles(id)`, `result_id text -> session_results(id)`, `show_calories boolean`, `show_heart_rate boolean`, `has_clip boolean`, `shared_calories_kcal numeric null`, `shared_avg_bpm int null`, `created_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). `INSERT/DELETE`: `authenticated` where `auth.uid() = author_id`. Added to `supabase_realtime`. |
| **`post_groups`** | `(post_id, group_id) PK` | `post_id -> feed_posts(id)`, `group_id -> groups(id)` | `SELECT`: `anon, authenticated` (`true`). `INSERT`: `authenticated` only if user owns `feed_posts.author_id`. |
| **`post_kudos`** | `(post_id, user_id) PK` | `post_id -> feed_posts(id)`, `user_id -> public_profiles(id)`, `created_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). `INSERT/DELETE`: `authenticated` where `auth.uid() = user_id`. Added to `supabase_realtime`. |
| **`earned_badges`** | `(badge_id, player_id) PK` | `badge_id text`, `player_id uuid -> public_profiles(id)`, `earned_at timestamptz` | `SELECT`: `anon, authenticated` (`true`). `INSERT`: `authenticated` where `auth.uid() = player_id`. |
| **`result_highlights`** | `result_id text PK -> session_results(id) cascade` | `player_id uuid -> public_profiles(id)`, `start_sec numeric`, `duration_sec numeric`, `samples jsonb` (`RecordedPoseSample[]`) | `SELECT`: `auth.uid() = player_id` OR `exists (select 1 from feed_posts fp where fp.result_id = result_highlights.result_id and fp.has_clip = true)`. `INSERT/UPDATE`: `auth.uid() = player_id`. |

**Database Indexes:**
- `idx_session_results_player_created` on `session_results (player_id, created_at desc)`
- `idx_session_results_dance_leaderboard` on `session_results (dance_id, completed, total_points desc)`
- `idx_feed_posts_created` on `feed_posts (created_at desc)`
- `idx_post_groups_group` on `post_groups (group_id)`
- `idx_group_members_user` on `group_members (user_id)`

### 9.2 How Public/Private Hydration Preserves `assertFeedPost`
1. In TypeScript, `FeedPost` is forbidden from carrying `caloriesKcal`, `avgBpm`, or `samples` (`assertFeedPost` enforces `POST_KEYS`).
2. Instead, `PostCard` in `src/screens/social/SocialPosts.tsx` looks up `sharedResult = store.getResult(post.resultId)` and renders:
   - `sharedResult.caloriesKcal` only when `post.showCalories === true` and `resultHasHeartRate(sharedResult)` is true.
   - `computeAvgBpm(sharedResult)` only when `post.showHeartRate === true`.
3. When `supabaseStore.ts` writes a post (`createPost`), it populates `shared_calories_kcal` on the `feed_posts` database row **only** if `post.showCalories` is true, and `shared_avg_bpm` **only** if `post.showHeartRate` is true (leaving them `null` otherwise).
4. When `supabaseStore.ts` hydrates `SessionResult` rows for **other users** (whose `session_private_data` row is blocked by RLS):
   - It constructs the in-memory `FeedPost` with strictly the 9 allowed `POST_KEYS` and validates it via `assertFeedPost(post)`.
   - On the corresponding in-memory `SessionResult`, it attaches `caloriesKcal = Number(postRow.shared_calories_kcal)` if `postRow.show_calories` is true (else `0`), and attaches a single synthetic BLE sample `[{ tSec: 1, heartRate: Math.round(Number(postRow.shared_avg_bpm)), hrSource: "ble", effort: 1, accuracy: accuracyPct / 100, points: 0 }]` if `postRow.show_heart_rate` is true (or a synthetic `"simulated"` sample with `heartRate: 1` when only calories are shared so `resultHasHeartRate` passes without exposing BPM).

### 9.3 Browser Storage Keys (Local Fallback & Supabase Modes)

| Storage | Key | Mode | Purpose |
| :--- | :--- | :--- | :--- |
| `localStorage` | `pulse:store` | Local Mode | Full serialized `SavedState` (`activeId`, `profiles`, `results`, `posts`, `groups`, `meetups`, `badges`, `resetSeed`). |
| `localStorage` | `pulse:store:highlight:<resultId>` | Both | Local cache of 15 s torso-centered 2D `ResultHighlight` (`startSec`, `durationSec`, `samples`). |
| `localStorage` | `pulse:registered-accounts` | Local Mode | Map of normalized email to `{ profileId, passwordHash }` (SHA-256). |
| `localStorage` | `pulse:remembered-dancers` | Local Mode | Array of profile IDs remembered for 1-tap switching on `/who`. |
| `sessionStorage` | `pulse:accounts` | Local Mode | Per-tab `{ signedInProfileId }`. |
| `localStorage` | `pulse:supabase:emails` | Supabase Mode | Cached map of `profileId -> email` for display on local account cards. |
| `localStorage` | `pulse:supabase:remembered` | Supabase Mode | Array of profile IDs remembered on this device. |
| `sessionStorage` | `pulse:supabase:session` | Supabase Mode | Per-tab `{ signedInProfileId }` (synced with `supabase.auth.getSession()`). |
| Process RAM | `highlightStore` (`Map`, cap 3) | Both | Transient webcam `videoBlob`, `videoStartSongMs`, `overlaySamples`, `poseSamples`, `showLandmarks`. Never persisted to disk or network. |

---

## 10. Non-Negotiable Invariants & "Do Not Break" Traps

### 10.1 Single-Mirror Coordinate Invariant
- The live `<video>` element in `GetReady.tsx` and `DancePlay.tsx` is visually mirrored with CSS (`transform: scaleX(-1)`).
- `computePoseFrame` (`src/vision/segments.ts`) mirrors landmark coordinates in software (`x -> 1 - x` and swaps left/right joints via `LM_MIRROR`).
- **Trap:** Never add CSS `scaleX(-1)` to `<SkeletonOverlay />` / `<LiveSkeleton />`, and never pass `mirror: true` when extracting template dances (`ExtractTool` passes `mirror: false`). Mirroring twice inverts the dancer's left and right limbs.

### 10.2 Web Audio Master Clock & Latency Guardrails
- `songPlayer.ts` is the single master clock for choreography, coach rendering, and scoring. Never drive beat or frame timing from `setTimeout` or `setInterval`.
- **Cold-start `getOutputTimestamp()` guard:** On Windows and macOS Chrome, `AudioContext.getOutputTimestamp().contextTime` can return `0` for the first several frames after `start()`. `heardSongTimeMs` explicitly detects `ts.contextTime <= 0` and falls back to `ctx.currentTime` until the audio hardware clock warms up.
- **Token guards (`loadToken` & `playToken`):** `AudioBufferSourceNode.onended` fires asynchronously even when a node is stopped manually for `pause()` or `seek()`. Always guard `onended` callbacks with `token === playToken && myLoadToken === loadToken` so pausing or seeking never triggers end-of-song completion.
- **Shared `AudioContext`:** `songPlayer.ts` reuses a module-level `sharedAudioCtx` because browsers enforce a hard limit on concurrent `AudioContext` instances across back-to-back dances.

### 10.3 MediaPipe Offline Runtime, Monotonic Timestamps & Passerby Lock
- Never load MediaPipe WASM or `.task` models from `cdn.jsdelivr.net` or `storage.googleapis.com`. `poseEngine.ts` loads `${import.meta.env.BASE_URL}wasm` and `${import.meta.env.BASE_URL}models/pose_landmarker_lite.task`.
- `poseEngine.ts` enforces strictly increasing integer timestamps (`detectTsMs = rawTsMs > lastDetectTimestampMs ? rawTsMs : lastDetectTimestampMs + 1`) before calling `landmarker.detectForVideo(video, detectTsMs)`. Passing a duplicate or backward timestamp (for example when seeking a video in `/dev/extract` or restarting a dance) crashes MediaPipe WASM with an abort exception.
- `backgroundLock` (`createBackgroundLock`) is attached **only** when `video.srcObject !== null` (live camera stream). File-backed `<video src="...">` extraction in `/dev/extract` bypasses `backgroundLock` so camera cuts or dancer travel across the stage are not rejected.

### 10.4 Pause-Safe HR Rebaselining & Practice Mode Seek Isolation
- When a dancer pauses mid-song, `session.setPaused(true, nowMs)` records `pauseAnchorMs`. On resume, `session.setPaused(false, nowMs)` shifts `latestHr.atMs` forward by the exact paused duration (`nowMs - pauseAnchorMs`). Without this rebaseline, pausing for more than `10 s` (`CONFIG.hrDropHoldSec`) would falsely expire the watch reading and drop effort to `0` on resume.
- Using `-10s` or `+10s` seek in `DancePlay.tsx` permanently switches the run into **Practice Mode** (`session.seek(targetMs)` sets `practiceMode = true`, zeroes `totalPoints`, and discards `videoRecorder`, `poseRecorder`, and `overlayRecorder`). Practice runs never save a `SessionResult` to history; the dancer must click **Restart** (`session.reset()`) to record an official score.
- By contrast, the **"Skip (demo only)"** button (enabled after `15 s` in non-practice mode) calls `finish(true, true)`: it closes the session without penalizing unplayed future beats, marks `completed: true`, sums earned sample points, sets `bestWindowStartSec = 0`, and saves a real completed result and 15 s highlight clip for fast live demos.

### 10.5 Chromium WebM `Infinity` Duration & Zero-Flash Highlight Replay
- Chromium's live `MediaRecorder` produces WebM blobs without duration metadata (`video.duration === Infinity` or `NaN`). In `ClipReplay.tsx`, always check `Number.isFinite(video.duration) && video.duration > 0` before clamping seek targets.
- Keep the hidden `<video>` setup effect in `ClipReplay.tsx` keyed strictly on `[userVideoBlob]`. Never include `showLandmarks` or `overlaySamples` in that effect's dependency array, or toggling `"Show body landmarks on my video"` will recreate the video element and reset playback to `0:00`.
- Every decoded video frame in `ClipReplay.tsx` is cached into `lastVideoFrameCanvas`. During loop wraps or scrubs while `video.seeking` is true, `ClipReplay` blits `lastVideoFrameCanvas` instead of falling through to the 2D silhouette renderer.

### 10.6 Product, Tone & Privacy Guardrails
- **Tone (`NFR-09`):** UI copy must remain encouraging and non-shaming. Beat ratings below `0.40` display **`"Keep going!"`** in the HUD (never `"Miss"`), and tracking hints say **`"Step back so we can see your whole body"`** or **`"Keep moving!"`**.
- **Honest Hardware & Calorie Labels (`NFR-09`, `FR-32`):** Always label calories as **`"estimated"`** (`"Estimated and private"` on Results, `"estimated"` on Feed posts). When no BLE watch was connected, display **`"-- · No watch"`** (or **`"-- kcal · No watch"`**) rather than `0 kcal` or simulated BPM.
- **Spec Evolution (Do Not Re-Introduce Cut Features):**
  - *Simulated HR in live UI (`FR-08`):* Cut in PR `#121`. Live workouts use a real BLE watch or honest `"No watch"` (`NO_WATCH_EFFORT = 0.8`). `createFakeHeartRateMonitor` in `src/mocks/` is for automated tests only.
  - *Pause hand gesture (`FR-34`):* Removed in PR `#134` because raising hands during choreography triggered false pauses. Hands-up is used **only** on `GetReady` to start the dance; pausing in `DancePlay` uses `Space`/`K` or the `Pause` button.
  - *Group Meetups & RSVP (`FR-45`):* Cut from `GroupDetail.tsx` UI in PR `#159` and replaced by the weekly featured dance card (`"Friday Night Fun"` / `"This week's dance"`). `listMeetups` and `toggleRsvp` remain on the `Store` interface solely for contract compatibility.
  - *IBM Bob Widget:* Scratched and completely removed from the repository. Never re-add `src/bob/` or any external LLM middleware.

---

## 11. Deployment, Static Assets & Content Pipeline Runbooks

### 11.1 Bundled Dance Catalogue (`public/dances/index.json`)

| Dance ID | Title | Artist | Difficulty | Genre | Length (s) | BPM | Beats | 2D Frames (`.json`) | 3D Frames (`.body.json`) | Audio & Art |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| `dance1` | On The Floor | Jennifer Lopez feat. Pitbull | `medium` | Dance Pop | `269.247` | 130 | 583 | 5,623 | 6,456 (`4.05 MB`) | `dance1.m4a` (`4.36 MB`), `dance1.jpg` |
| `dance2` | Don't Call Me Up | Mabel | `medium` | Pop | `179.797` | 99 | 291 | 3,494 | 4,311 (`2.71 MB`) | `dance2.m4a` (`2.91 MB`), `dance2.jpg` |
| `dance3` | Give Me Everything | Pitbull feat. Ne-Yo, Afrojack & Nayer | `hard` | Dance Pop | `243.976` | 129 | 522 | 5,005 | 6,064 (`3.81 MB`) | `dance3.m4a` (`3.95 MB`), `dance3.jpg` |
| `dance4` | Tip Toe | Jason Derulo feat. French Montana | `easy` | Pop / R&B | `186.360` | 98 | 305 | 3,871 | 4,468 (`2.80 MB`) | `dance4.m4a` (`3.02 MB`), `dance4.jpg` |

### 11.2 How to Add a New Dance Song
1. **Extract Audio & Cover Art:**
   - Keep the source `.mp4` video outside `public/` (for example in `dance-sources/<id>.mp4`) so raw source videos are not deployed to the CDN.
   - Extract the audio track without re-encoding drift so `t = 0` matches the video:
     ```bash
     ffmpeg -i dance-sources/<id>.mp4 -map 0:a:0 -c:a copy public/dances/<id>.m4a
     ```
   - Save a square cover image at `public/dances/<id>.jpg`.
2. **Generate the 2D Scoring Template (`public/dances/<id>.json`):**
   - Start `npm run dev` and open `http://localhost:5173/dev/extract`.
   - Enter the metadata (`id`, `title`, `artist`, `genre`, `difficulty`, `bpm`, `firstBeatMs`, `audioUrl: "/dances/<id>.m4a"`, `coverUrl: "/dances/<id>.jpg"`).
   - Select the source `.mp4` file and run extraction. The tool runs `startPose` + `extractSegments(..., { mirror: false, mode: "standing" })`, validates the output with `parseDance`, and downloads `<id>.json`. Place it in `public/dances/<id>.json`.
3. **Generate the 3D Coach Sidecar (`public/dances/<id>.body.json`, Optional but Recommended):**
   ```bash
   python dance-sources/tools/extract_body.py dance-sources/<id>.mp4 /path/to/pose_landmarker_heavy.task <id>_heavy.npz
   python dance-sources/tools/process_body.py <id>_heavy.npz <id> public/dances/<id>.body.json
   python dance-sources/tools/fill_template_arms.py public/dances/<id>.json <id>_heavy.npz <id>_full.npz
   ```
4. **Register in Catalogue:**
   - Add `"<id>"` to `public/dances/index.json` and run `npm test` to verify `parseDance` and catalogue loading.

### 11.3 Supabase & Cloudflare Pages Deployment Summary
Full step-by-step instructions live in `docs/deploy.md`:
1. **Supabase Setup:**
   - Run `supabase/migrations/001_initial_schema.sql` and `supabase/seed.sql` in the Supabase SQL Editor.
   - Under **Authentication -> Providers -> Email**, toggle **Confirm email** to **OFF** for instant beta sign-ups (or configure custom SMTP).
2. **Cloudflare Pages Configuration:**
   - **Framework preset:** `None` (or `Vite`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables:** `NODE_VERSION=20`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
   - `public/_redirects` (`/* /index.html 200`) and `public/_headers` (1-year immutable caching for `/wasm/*`, `/models/*`, `/dances/*`) are copied into `dist/` automatically by Vite.

### 11.4 Standalone BLE Watch Diagnostic (`hr-test.html`)
- Open `http://localhost:5173/hr-test.html` (or `/hr-test.html` on the deployed site) in desktop Chrome to test Web Bluetooth GATT Heart Rate Service (`0x180D` / `0x2A37`) pairing, 8-bit vs. 16-bit packet parsing, time-to-first-BPM (`<= 20 s`), and 60-second packet gap stability (`<= 5 s`) independently of the React app.

---

## 12. Testing Strategy, Definition of Done & Known Limitations

### 12.1 Automated Testing Architecture (`85` Test Files, `894` Tests)
- **Fast Node Environment (`vite.config.ts`):** Vitest runs with `environment: "node"`. React screens and components are verified deterministically via `react-dom/server` `renderToStaticMarkup` wrapped in `StaticRouter` or `MemoryRouter`, avoiding brittle JSDOM timers while asserting exact HTML structure, accessibility attributes (`aria-*`, `role`, label-input associations), and privacy invariants (verifying no body stats or unshared BPM/kcal appear in rendered markup).
- **Interactive Hook & Pipeline Tests:** Stateful browser loops (`DancePlay.test.tsx`, `GetReady.test.tsx`, `ClipReplay.test.tsx`, `Results.test.tsx`, `poseEngine.test.ts`, `songPlayer.test.ts`, `liveDancePipeline.integration.test.ts`) inject deterministic mocks for `requestAnimationFrame`, `requestVideoFrameCallback`, `AudioContext`, `MediaRecorder`, `CanvasRenderingContext2D`, and `@mediapipe/tasks-vision`.
- **Golden Math & Contract Suite (`src/contracts/contracts.test.ts`):** 18 tests verifying `extractSegments`, `computePoseFrame` (standing, seated, aspect ratio, invisible frames), `scoreFrame`, `rateBeat`, `accuracyLevel`, `pointsDelta`, `parseHeartRate`, `parseDance`, `assertSessionResult`, and `assertFeedPost`.
- **Supabase Adapter Suites (`src/data/supabaseStore.test.ts` & `src/auth/supabaseAccounts.test.ts`):** 13 tests verifying public/private table splitting, RLS-safe hydration, opt-in post sharing, optimistic kudos/group writes, 2D highlight persistence, `signUp`/`logIn`/`logOut`/`restoreSession`, and Guest mode isolation.
- **Verified Baseline Numbers:**
  - `npm run typecheck`: `0` errors.
  - `npm test`: `84 passed | 1 skipped (85 test files)`, `891 passed | 3 skipped (894 total tests)`. (The 1 skipped file / 3 skipped tests are `src/screens/dev/scoringCheck.heavy.test.ts`, which runs only when `PULSE_SCORING_CHECK_DIR` points to external Heavy landmark files).
  - `npm run build`: `215 modules` transformed; outputs `dist/index.html` (`2.67 kB`), `dist/assets/index-*.css` (`77.02 kB`), `dist/assets/index-*.js` (`629.41 kB`), and code-split Supabase chunk `dist/assets/dist-*.js` (`231.60 kB`).

### 12.2 Definition of Done Checklist for Contributors
Before committing or opening a PR:
1. `npm run typecheck` passes with `0` errors (`strict: true`, no `any`, no `@ts-ignore`).
2. `npm test` passes across all `85` suites (`0` failures, `src/contracts/contracts.test.ts` 18/18 green).
3. `npm run build` succeeds cleanly.
4. Every value crossing a module boundary is validated with `src/contracts/validators.ts` (`parseDance`, `assertPoseFrame`, `assertSessionResult`, `assertFeedPost`).
5. No thresholds are hard-coded when they belong in `CONFIG` (`src/config.ts`).
6. Privacy check: no query, component, or post leaks `age`, `sex`, `weightKg`, `heightCm`, `restingHr`, `hrMaxOverride`, unshared `caloriesKcal`, raw `samples[]`, or raw webcam video.
7. For changes touching camera, coach, audio, BLE, or highlight export: test interactively in desktop Chrome (`npm run dev` or `npm run preview`).

### 12.3 Known Limitations & Next Opportunities
1. **Main JS Bundle Chunk Size (`~629 kB` minified / `~202 kB` gzip):**
   - `@supabase/supabase-js` (`231.60 kB`) is already code-split into a separate dynamic chunk, but the main React app and 2.5D coach/replay modules currently bundle into a single entry chunk. Adding route-level `React.lazy()` on `/dev/extract`, `/badges`, and `/results/:resultId` will bring the initial chunk well below Vite's `500 kB` warning threshold.
2. **Resolved Coach Head Orientation (`#156` & `#168`, Fixed in PR `#171`):**
   - Older handoff notes listed `#156` (coach head 180-degree flips on forward lean) as open. This was resolved in `src/coach/coach3d.ts` (`headFrame` ear-to-ear axis basis, front-hemisphere yaw clamp `+-75 deg`, pitch clamp `+-25 deg`, roll clamp `+-30 deg`, and camera line-of-sight space-bun depth test).
3. **2D Landmarks in `public/dances/dance1..4.json`:**
   - The 4 bundled `dance1..4.json` files store `segments` only (no 2D `TemplateFrame.landmarks`), because live playback and highlight replay render the coach from the 25-landmark 3D sidecars (`public/dances/dance1..4.body.json`) with automatic fallback to `bodyFromSegments(sample.segments)`.
4. **Supabase Free-Tier Operational Notes:**
   - Supabase Free Tier pauses databases after 7 consecutive days of zero API activity (unpausable in 1 click from the Supabase dashboard, or prevented by a lightweight weekly ping).
   - Built-in Supabase Auth email sending is rate-limited (~2-4 emails/hour); keep **Confirm email** disabled under **Authentication -> Providers -> Email** during demos/beta, or connect a free custom SMTP provider (such as Resend) before enabling email verification.
5. **Local Demo Seed Leaderboard Dates (Local Mode Only):**
   - When running without Supabase (`.env.local` unset), `public/seed/results.json` contains timestamps from Nov 16-20, 2026. Because `computeWeeklyLeaderboard` scopes rankings to the caller's current Monday-Sunday local week, local-mode weekly leaderboards start empty in subsequent weeks until a new dance is completed.
