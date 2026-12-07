# LOGICLAB
## MASTER PROJECT DEVELOPMENT & CONTINUITY DOCUMENT

**Document Purpose:** Persistent project memory, development tracking, and session recovery.

**Project Name:** LogicLab

**Project Type:** AI-Powered Pseudocode IDE & Logic Building Platform

**Document Version:** 1.0

**Last Updated:** 2026-12-07 02:53 PST

---

# SECTION 1 — PROJECT OVERVIEW

## Project Vision

LogicLab is an AI-powered learning platform that helps users develop problem-solving skills through structured logic building, pseudocode writing, execution, testing, and progressive AI hints.

## Main Systems

1. Pseudocode IDE & Interpreter
2. Logic Builder & Plan Approval
3. AI Review & Progressive Hint System
4. Project Management
5. Learning Progress Tracking

## Technology Stack

Frontend: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `motion` (installed), custom lexer-powered Pseudocode Editor (`src/components/ide/PseudocodeEditor.tsx`), SPA routing via History API (`src/App.tsx`).

Backend: Node.js, Express 4 (`server.ts`), TypeScript (`tsx` in dev, `node server.ts` configured for `start`), `zod` request & AI response validation, `dotenv`.

Database: Atomic file-backed JSON document store (`server/store.ts` writing `data/logiclab-db.json` via temp-file rename) modeling all 10 NoSQL collections + `pseudocodeReviews`. *(Firebase setup was requested in Session 1 but Terms of Service were not accepted; MongoDB is not provisioned in this container. Repository layer in `server/store.ts` is isolated for future migration.)*

AI Provider: Google Gemini API via `@google/genai` (`^3.7.0`), server-side only (`server/ai/geminiClient.ts`), model `gemini-4-hydrogen` with structured JSON `responseSchema` and Zod runtime validation.

Authentication: Salted `crypto.scryptSync` password hashing with `crypto.timingSafeEqual` verification, HMAC-SHA256 signed JWT Bearer tokens held strictly in React/JS memory (`src/lib/api.ts`, never persisted to `localStorage`/`sessionStorage`), plus isolated per-session guest workspace creation (`POST /api/auth/guest`).

Deployment: Google AI Studio Build / Cloud Run container serving Express + Vite dev middleware on port `3000` (static `dist/` serving in `NODE_ENV=production`).

---

# SECTION 2 — DEVELOPMENT ROADMAP

| Phase | Name | Status |
|---|---|---|
| 0 | Architecture & Planning | COMPLETED |
| 1 | Project Setup & Design System | COMPLETED |
| 2 | Dashboard & Project Management | TESTING |
| 3 | Pseudocode IDE | IMPLEMENTED |
| 4 | Pseudocode Interpreter | COMPLETED |
| 5 | Pseudocode AI Review & Hints | IMPLEMENTED |
| 6 | Logic Builder | IMPLEMENTED |
| 7 | AI Logic Review & Approval | IMPLEMENTED |
| 8 | System Integration & Progress | IMPLEMENTED |
| 9 | Final QA & Production Readiness | IN PROGRESS |

Status distinctions strictly follow:
- `IMPLEMENTED`: Code is written, compiles with Vite, and passes `tsc --noEmit`, awaiting full interactive/live verification.
- `TESTING`: Core API routes verified via automated smoke tests; remaining CRUD/UI interaction checks pending.
- `IN PROGRESS`: Active phase containing completed baseline checks and remaining verification tasks.
- `COMPLETED`: Implementation AND required verification have passed with recorded evidence.

---

# SECTION 3 — COMPLETED FEATURES

### Feature 1: Project Architecture & Formal Language Specification
- **Feature Name:** Phase 0 Documentation Suite
- **Phase:** 0 — Architecture & Planning
- **Description:** Documented full system architecture, 10-collection NoSQL schema, REST API specification, formal EBNF pseudocode grammar, executable keywords, safety bounds, and roadmap.
- **Frontend Status:** N/A
- **Backend Status:** N/A
- **Database Status:** Schema documented (`docs/DATABASE_SCHEMA.md`)
- **API Status:** Endpoints documented (`docs/API_SPECIFICATION.md`)
- **Validation Status:** Verified against actual implemented files
- **Testing Status:** Reviewed
- **Test Results:** PASS (all 5 docs present on disk and aligned with implementation)
- **Files Created:** `docs/PROJECT_ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_SPECIFICATION.md`, `docs/PSEUDOCODE_LANGUAGE_SPECIFICATION.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **Files Modified:** `metadata.json`, `.env.example`
- **Completion Date:** 2026-12-07
- **Evidence of Completion:** Verified on disk via workspace file listing; grammar rules implemented 1-to-1 in `src/interpreter/`.

### Feature 2: Application Foundation, Auth & Design System
- **Feature Name:** Express + Vite Full-Stack Shell, Auth & Reusable UI Primitives
- **Phase:** 1 — Project Setup & Design System
- **Description:** Full-stack Express server mounting Vite dev middleware on port 3000, centralized JSON error handling, security headers, scrypt + HMAC-SHA256 Bearer auth (`register`, `login`, `guest`, `me`, `preferences`), atomic JSON persistence store, dark/light theme system (`@custom-variant dark`), Plus Jakarta Sans / DM Sans / JetBrains Mono typography, reusable UI primitives, collapsible sidebar + breadcrumb `AppShell`, and 2-column `AuthScreen`.
- **Frontend Status:** Built & verified (`vite build`, `tsc --noEmit`)
- **Backend Status:** Running on port 3000 (`tsx server.ts`)
- **Database Status:** Persisting atomically to `data/logiclab-db.json`
- **API Status:** Live (`/api/health`, `/api/auth/*`)
- **Validation Status:** Zod schemas on all auth/preferences inputs
- **Testing Status:** Automated HTTP smoke check + build + type-check + static security scan + dependency audit
- **Test Results:** PASS (`GET /api/health` → `200 { ok: true }`; `GET /` includes `LogicLab` title; unauthenticated `GET /api/projects` → `401`; `POST /api/auth/guest` → `201`; `bun audit` → `0 vulnerabilities` across 262 packages)
- **Files Created:** `server.ts`, `server/config.ts`, `server/auth.ts`, `server/store.ts`, `server/routes/authRoutes.ts`, `src/types/domain.ts`, `src/lib/api.ts`, `src/lib/format.ts`, `src/context/ThemeContext.tsx`, `src/context/ToastContext.tsx`, `src/context/AuthContext.tsx`, `src/components/ui/Primitives.tsx`, `src/components/layout/AppShell.tsx`, `src/components/auth/AuthScreen.tsx`
- **Files Modified:** `package.json`, `index.html`, `src/index.css`, `src/App.tsx`, `.gitignore`
- **Completion Date:** 2026-12-07
- **Evidence of Completion:** `vite build` exit 0, `tsc --noEmit` exit 0, live HTTP smoke test verified `health.ok === true`, `hasTitle === true`, `unauthStatus === 401`.

### Feature 3: Deterministic Pseudocode Interpreter & Test Runner Engine
- **Feature Name:** Custom Lexer, Recursive-Descent Parser, AST, Semantic Validator & Tree-Walking Interpreter
- **Phase:** 4 — Pseudocode Interpreter
- **Description:** Fully deterministic execution pipeline (`Source → Lexer → Tokens → Parser → AST → Semantic Validation → Interpreter → ExecutionResult`) supporting Groups A–E (`INPUT`, `OUTPUT`/`PRINT`, `SET`, `ARRAY`, arithmetic, `MOD`, comparisons, short-circuit `AND`/`OR`/`NOT`, nested `IF`/`ELSE IF`/`ELSE`/`END IF`, `FOR`/`TO`/`STEP`/`END FOR`, `WHILE`/`DO`/`END WHILE`, `BREAK`, `CONTINUE`, 1D arrays, `FUNCTION`/`RETURN`/`END FUNCTION`, `CALL`, recursion, 14 pure built-in functions), strict execution limits (`maxSteps: 10000`, `maxLoopIterations: 2500`, `maxExecutionMs: 1500`, `maxOutputChars: 16000`, `maxCallDepth: 64`, `maxArrayLength: 1000`, `maxInputCount: 500`), missing-input detection, line/column diagnostics, and batch test suite comparison. Zero `eval()` / `new Function()` / LLM execution.
- **Frontend Status:** Integrated in `src/components/ide/PseudocodeEditor.tsx` and `src/pages/PseudocodeIdePage.tsx`
- **Backend Status:** Integrated in `server/routes/pseudocodeRoutes.ts` (`POST /api/projects/:id/pseudocode/execute`, `POST /api/projects/:id/tests/run`)
- **Database Status:** Persists runs in `executionResults` and pass/fail status in `testCases`
- **API Status:** Live & verified
- **Validation Status:** Zod validation on `code`, `inputs`, and test case payloads
- **Testing Status:** Automated unit test suite + live API test runner verification
- **Test Results:** PASS — `npx tsx tests/interpreter.test.ts`: **22 passed, 0 failed**. Live `POST /api/projects/:id/tests/run` on starter project "Prime Number Verifier": **4/4 passed**.
- **Files Created:** `src/interpreter/tokens.ts`, `src/interpreter/lexer.ts`, `src/interpreter/ast.ts`, `src/interpreter/parser.ts`, `src/interpreter/semantic.ts`, `src/interpreter/runtime.ts`, `src/interpreter/interpreter.ts`, `src/interpreter/index.ts`, `tests/interpreter.test.ts`
- **Files Modified:** None
- **Completion Date:** 2026-12-07
- **Evidence of Completion:** Full 22-test suite run passed after adding explicit `SEM_CONST_DIV_ZERO` test; live endpoint executed all 4 Prime Number Verifier test cases and returned `4/4 passed`.

*(Note: Features in Phases 2, 3, 5, 6, 7, and 8 are fully implemented in code and pass `tsc --noEmit` + `vite build`, but are intentionally NOT listed in Section 3 until their end-to-end interactive and live Gemini API verification tests are executed.)*

---

# SECTION 4 — CURRENT DEVELOPMENT STATE

- **CURRENT PHASE:** Phase 9 — Final QA & Production Readiness (verifying Phases 2, 3, 5, 6, 7, 8 end-to-end)
- **CURRENT SUBMODULE:** Persistent Continuity Documentation & Verification Planning
- **CURRENT TASK:** Populate `docs/PROJECT_CONTINUITY.md` accurately and queue end-to-end verification tests for Phases 2–8
- **TASK STATUS:** IN PROGRESS
- **LAST COMPLETED ACTION:** Created `docs/PROJECT_CONTINUITY.md` and synchronized `docs/DEVELOPMENT_ROADMAP.md` statuses with actual verification evidence.
- **CURRENT IMPLEMENTATION STATUS:** Full-stack codebase for Phases 0–8 is implemented, compiles cleanly (`vite build`), passes TypeScript strict check (`tsc --noEmit`), and runs live on port 3000 via `tsx server.ts`.
- **FILES CURRENTLY BEING MODIFIED:** `docs/PROJECT_CONTINUITY.md`, `docs/DEVELOPMENT_ROADMAP.md`
- **RELATED COMPONENTS:** `src/App.tsx`, `src/pages/DashboardPage.tsx`, `src/pages/ProjectsPage.tsx`, `src/pages/LogicBuilderPage.tsx`, `src/pages/PseudocodeIdePage.tsx`, `src/pages/ProgressPage.tsx`, `src/pages/SettingsPage.tsx`, `src/components/ide/PseudocodeEditor.tsx`, `src/components/logic/LogicFlowCanvas.tsx`, `src/components/shared/ProgressiveHintDrawer.tsx`
- **RELATED API ENDPOINTS:** `/api/health`, `/api/auth/*`, `/api/projects/*`, `/api/projects/:id/logic/*`, `/api/projects/:id/pseudocode/*`, `/api/projects/:id/tests/*`, `/api/progress`
- **RELATED DATABASE COLLECTIONS:** `users`, `projects`, `logicPlans`, `logicSteps`, `logicReviews`, `pseudocodeDocuments`, `testCases`, `executionResults`, `pseudocodeReviews`, `hintHistory`, `progressHistory` (in `server/store.ts` → `data/logiclab-db.json`)
- **DEPENDENCIES:** `@google/genai@^3.7.0`, `zod`, `express@^4.21.2`, `react@^19.0.1`, `vite@^8.3.0`, `tailwindcss@^4.3.3`, `lucide-react@^0.546.0`, `dotenv@^17.2.3`, `tsx@^4.21.0`, `typescript@^7.0.2`
- **CURRENT BLOCKERS:**
  1. Cloud database (Firebase Firestore) setup was not accepted by the user; app currently uses local atomic JSON persistence (`data/logiclab-db.json`).
  2. Live Gemini API review & progressive hint calls have not yet been executed against a configured `GEMINI_API_KEY` test run.
  3. No external Google Docs document ID/link was supplied; continuity record is stored in-repo at `docs/PROJECT_CONTINUITY.md`.
- **LATEST TEST RESULTS:**
  - `npx tsx tests/interpreter.test.ts`: **22 passed, 0 failed**
  - `npm run lint` (`tsc --noEmit`): **0 errors**
  - `npm run build` (`vite build`): **Succeeded**
  - `bun audit --audit-level=high`: **0 vulnerabilities (262 packages)**
  - Live HTTP smoke test: `health.ok=true`, `unauth=401`, `crossUser=404`, `primeTests=4/4 passed`

---

# SECTION 5 — PENDING TASKS

### Task T-01: Full Project & Logic Lifecycle API Integration Tests
- **Task ID:** T-01
- **Task Name:** Automated API integration tests for Auth, Projects CRUD, Logic snapshots/approval, Test CRUD, and Progress
- **Related Phase:** Phases 2, 6, 8, 9
- **Description:** Add and execute `tests/api.test.ts` verifying `register`, `login`, invalid password `401`, project create/update/archive/delete, cross-user `404` checks across logic/pseudocode/test routes, logic version snapshot/restore, manual approval vs reset, step-to-line mappings, and completion checklist enforcement.
- **Required Changes:** Create `tests/api.test.ts` and add `"test:api"` script in `package.json`.
- **Dependencies:** Running Express server on port 3000.
- **Acceptance Criteria:** All CRUD, authorization, snapshot restore, and completion gate assertions pass with zero errors.
- **Priority:** High
- **Status:** NOT STARTED

### Task T-02: Live Gemini AI Review & Progressive Hint Verification
- **Task ID:** T-02
- **Task Name:** Verify live Gemini structured JSON services & progressive hint isolation
- **Related Phase:** Phases 5, 7, 9
- **Description:** Run `POST /api/projects/:id/logic/review` and `POST /api/projects/:id/pseudocode/review` on the starter "Class Score Average & Pass Count" project (which intentionally lacks the `N <= 0` guard and uses `>` instead of `>= 60`). Verify progressive unlocking enforcement (requesting Level 2 before Level 1 returns `400`), separate hint histories per `issueId` and `scope`, re-review diff fields (`resolvedFromPrevious` / `remainingFromPrevious`), and that original user code/steps are never modified.
- **Required Changes:** None unless schema or prompt adjustment is surfaced by testing.
- **Dependencies:** Valid `GEMINI_API_KEY` injected in environment.
- **Acceptance Criteria:** Both review services return valid Zod-checked JSON, AI never auto-approves logic plan, hints unlock 1→4 sequentially per issue.
- **Priority:** High
- **Status:** NOT STARTED

### Task T-03: Interactive Browser & Responsive UI Audit
- **Task ID:** T-03
- **Task Name:** Manual/automated UI verification across Desktop (1440px) and Mobile viewports
- **Related Phase:** Phases 3, 6, 8, 9
- **Description:** Verify Dark & Light theme contrast on all 6 pages, drag-and-drop step reordering, SVG `LogicFlowCanvas` node selection, `PseudocodeEditor` auto-indent/Tab/Shift+Tab/bracket-close/Find & Replace/scroll alignment, resizable IDE right pane drag handle, missing-input append-and-run banner, and keyboard shortcuts (`Ctrl+Enter`, `Ctrl+S`, `Ctrl+F`).
- **Required Changes:** Fix any layout, alignment, or contrast defect discovered.
- **Dependencies:** Dev server running on port 3000.
- **Acceptance Criteria:** Zero clipped controls, zero console errors, accurate editor caret-to-highlight alignment across zoom/font sizes.
- **Priority:** Medium
- **Status:** NOT STARTED

### Task T-04: Phase 9 Final Deliverable Reports
- **Task ID:** T-04
- **Task Name:** Create Phase 9 QA & operations documentation
- **Related Phase:** Phase 9
- **Description:** Author `docs/FINAL_QA_REPORT.md`, `docs/KNOWN_ISSUES.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/USER_GUIDE.md` *(created 2026-12-07 + paired with in-app `/guide` page)*, and `docs/FINAL_PROJECT_STATUS.md` backed by real test logs.
- **Required Changes:** Create the remaining 4 markdown files in `docs/` (`USER_GUIDE.md` is complete).
- **Dependencies:** T-01, T-02, T-03.
- **Acceptance Criteria:** Every claim backed by test results; no failed test marked passed.
- **Priority:** Medium
- **Status:** IN PROGRESS (`docs/USER_GUIDE.md` completed; 4 QA/ops docs pending)

### Task T-05: Optional Cloud Database Migration (Firebase Firestore or MongoDB)
- **Task ID:** T-05
- **Task Name:** Migrate persistence from local JSON store to managed cloud database (optional)
- **Related Phase:** Phase 1 / Production Readiness
- **Description:** Replace `server/store.ts` atomic JSON file storage with Firebase Firestore + Auth (requires user approving Firebase ToS) or external MongoDB/Mongoose connection string via `process.env.MONGODB_URI` so user data survives container rebuilds.
- **Required Changes:** Swap repository implementation behind `server/store.ts` (or Firestore client SDK + `firestore.rules`).
- **Dependencies:** User decision on cloud database provider.
- **Acceptance Criteria:** Data persists across container restarts with strict per-user authorization rules.
- **Priority:** Low (Optional until user confirms provider)
- **Status:** BLOCKED (awaiting user decision / Firebase ToS acceptance)

---

# SECTION 6 — FILE CHANGE LOG

| File Path | Action | Purpose | Status |
|---|---|---|---|
| `metadata.json` | MODIFIED | Set app name `"LogicLab"` and description; kept `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` | VERIFIED |
| `package.json` | MODIFIED | Added `@google/genai@^3.7.0`, `zod`; configured `dev`, `start`, and `test:interpreter` scripts | VERIFIED |
| `index.html` | MODIFIED | Synced title/meta tags, loaded Plus Jakarta Sans / DM Sans / JetBrains Mono, set default `dark` class | VERIFIED |
| `.env.example` | MODIFIED | Documented `GEMINI_API_KEY` and `APP_URL` placeholders | VERIFIED |
| `.gitignore` | MODIFIED | Excluded `data/` database directory and build artifacts | VERIFIED |
| `docs/PROJECT_ARCHITECTURE.md` | CREATED | System architecture, module map, auth/security boundaries, UI architecture | VERIFIED |
| `docs/DATABASE_SCHEMA.md` | CREATED | 10-collection NoSQL schema & relationship specification | VERIFIED |
| `docs/API_SPECIFICATION.md` | CREATED | Complete REST API endpoint contract | VERIFIED |
| `docs/PSEUDOCODE_LANGUAGE_SPECIFICATION.md` | CREATED | Formal EBNF grammar, executable keywords, builtins, limits, error categories | VERIFIED |
| `docs/DEVELOPMENT_ROADMAP.md` | CREATED / MODIFIED | Phase-by-phase roadmap synced with evidence-based statuses | VERIFIED |
| `docs/PROJECT_CONTINUITY.md` | CREATED / MODIFIED | Master persistent project memory & continuity record | VERIFIED |
| `docs/USER_GUIDE.md` | CREATED | Beginner-friendly step-by-step user guide, cheat sheet, mini tutorial & FAQ | VERIFIED |
| `src/interpreter/tokens.ts` | CREATED | Token types, source spans, executable keyword table, language reference docs | VERIFIED |
| `src/interpreter/lexer.ts` | CREATED | Deterministic tokenizer with multi-word keyword folding & lexical diagnostics | VERIFIED |
| `src/interpreter/ast.ts` | CREATED | AST node TypeScript interfaces | VERIFIED |
| `src/interpreter/parser.ts` | CREATED | Recursive-descent parser with operator precedence & error recovery | VERIFIED |
| `src/interpreter/semantic.ts` | CREATED | Static semantic validator (control flow, arity, constant div-by-zero, undefined vars) | VERIFIED |
| `src/interpreter/runtime.ts` | CREATED | Scoped environment, I/O managers, 14 pure builtins, safety limits | VERIFIED |
| `src/interpreter/interpreter.ts` | CREATED | Tree-walking AST evaluator + deterministic batch test suite runner | VERIFIED |
| `src/interpreter/index.ts` | CREATED | Public barrel exports for interpreter modules | VERIFIED |
| `tests/interpreter.test.ts` | CREATED / MODIFIED | 22 automated tests covering lexer, parser, semantics, Groups A–E, errors, limits, test runner | VERIFIED (22/22 PASS) |
| `src/types/domain.ts` | CREATED / MODIFIED | Shared TypeScript interfaces matching all database collections & DTOs | VERIFIED |
| `server.ts` | CREATED | Express + Vite dev middleware / static prod server on port 3000 | VERIFIED |
| `server/config.ts` | CREATED | Port, data directory, ephemeral JWT signing fallback, Gemini model constant | VERIFIED |
| `server/auth.ts` | CREATED | Salted `scrypt` password hashing, HMAC-SHA256 JWT issue/verify, `requireAuth` middleware | VERIFIED |
| `server/store.ts` | CREATED / MODIFIED | Atomic JSON repository (`data/logiclab-db.json`), starter project seeding, analytics aggregation | VERIFIED |
| `server/ai/geminiClient.ts` | CREATED | Shared server-side `@google/genai` client (`gemini-4-hydrogen`), retry logic, error classification | IMPLEMENTED |
| `server/ai/pseudocodeReviewService.ts` | CREATED | Isolated Pseudocode Review service combining deterministic diagnostics + Gemini JSON + Zod | IMPLEMENTED |
| `server/ai/logicReviewService.ts` | CREATED | Independent 12-criteria Logic Review service + prior review diffing + Zod | IMPLEMENTED |
| `server/ai/hintService.ts` | CREATED | Separate 4-level progressive hint generators for pseudocode vs logic issues | IMPLEMENTED |
| `server/routes/authRoutes.ts` | CREATED | Auth & preferences endpoints (`/api/auth/*`) | VERIFIED |
| `server/routes/projectRoutes.ts` | CREATED | Ownership-isolated project CRUD, archive, filter/sort, completion endpoint | TESTING |
| `server/routes/logicRoutes.ts` | CREATED | Logic save, version restore, AI review, logic hints, resolve, separate manual approval | IMPLEMENTED |
| `server/routes/pseudocodeRoutes.ts` | CREATED | Code save, version restore, AST execution, test CRUD/run, AI review, code hints, resolve | TESTING |
| `server/routes/progressRoutes.ts` | CREATED | Learning progress analytics endpoint (`/api/progress`) | IMPLEMENTED |
| `src/index.css` | MODIFIED | Tailwind v4 `@custom-variant dark`, font theme tokens, reduced-motion & scrollbar rules | VERIFIED |
| `src/lib/api.ts` | CREATED | Typed REST API client with in-memory Bearer token | VERIFIED |
| `src/lib/format.ts` | CREATED | Label maps, semantic tone classes, relative/short date formatters | VERIFIED |
| `src/context/ThemeContext.tsx` | CREATED | Dark/Light theme provider syncing `.dark` on `<html>` | VERIFIED |
| `src/context/ToastContext.tsx` | CREATED | Accessible toast notification system | VERIFIED |
| `src/context/AuthContext.tsx` | CREATED | In-memory auth session state & preference syncing | VERIFIED |
| `src/components/ui/Primitives.tsx` | CREATED | Reusable Button, Input, Textarea, Select, FieldLabel, Dialog, ConfirmDialog, SegmentedTabs, EmptyState, ErrorState, SkeletonRows | VERIFIED |
| `src/components/layout/AppShell.tsx` | CREATED | Collapsible 240px sidebar, project switcher, minimal breadcrumb top bar | VERIFIED |
| `src/components/auth/AuthScreen.tsx` | CREATED | 2-column sign-in, registration, and instant private guest workspace launch screen | VERIFIED |
| `src/components/projects/ProjectFormDialog.tsx` | CREATED | Create/Edit project modal dialog | IMPLEMENTED |
| `src/components/shared/ProgressiveHintDrawer.tsx` | CREATED | Issue detail + sequential 4-level progressive hint unlock modal | IMPLEMENTED |
| `src/components/logic/LogicFlowCanvas.tsx` | CREATED | Live SVG flowchart built from saved steps & non-adjacent dependency arcs | IMPLEMENTED |
| `src/components/ide/PseudocodeEditor.tsx` | CREATED | Lexer-highlighted editor (safe React nodes), auto-indent, bracket close, Find/Replace, gutter markers | IMPLEMENTED |
| `src/pages/DashboardPage.tsx` | CREATED | KPI strip, recently opened projects, learning summary, recent activity | IMPLEMENTED |
| `src/pages/ProjectsPage.tsx` | CREATED | Search, segmented status filter, category filter, sort, CRUD/archive table | IMPLEMENTED |
| `src/pages/LogicBuilderPage.tsx` | CREATED | Combined/Steps/Free Writing/Canvas modes, DnD reorder, undo/redo, versions, 12-check AI review, approval workflow | IMPLEMENTED |
| `src/pages/PseudocodeIdePage.tsx` | CREATED | 3-area resizable IDE, side-by-side approved logic + step-to-line mapping, console, tests, AI review & hints, completion checklist | IMPLEMENTED |
| `src/pages/ProgressPage.tsx` | CREATED | Analytics KPIs, 7-day activity chart, hint level breakdown, issue categories, revision log | IMPLEMENTED |
| `src/pages/UserGuidePage.tsx` | CREATED | Interactive in-app Beginner User Guide (`/guide`) with live AST-executed examples | VERIFIED |
| `src/pages/SettingsPage.tsx` | CREATED | Profile, theme, editor defaults, interpreter safety limits, full language reference | IMPLEMENTED |
| `src/App.tsx` | MODIFIED | ErrorBoundary, providers, History API SPA router (incl. `/guide`), project/workspace orchestration | VERIFIED |

---

# SECTION 7 — TESTING RECORDS

### Test Record #1 — Interpreter Unit Suite (Run 1)
- **Test Date:** 2026-12-07 02:24 PST
- **Feature:** Deterministic Pseudocode Interpreter (`src/interpreter/*`)
- **Test Type:** Automated Unit Test (`npx tsx tests/interpreter.test.ts`)
- **Test Scenario:** 21 tests covering Lexer, Groups A–E, syntax/semantic/runtime errors, missing input, safety limits, test suite runner.
- **Expected Result:** All 21 pass.
- **Actual Result:** 20 passed, 1 failed (`Group B`: `FALSE AND (1 / 0 = 0)` returned `semantic_error` instead of `success`).
- **Status:** FAIL
- **Error Details:** Static semantic validator intentionally blocked literal `1 / 0` (`SEM_CONST_DIV_ZERO`) before runtime short-circuiting.
- **Fix Applied:** Updated Group B test to use variable `SET zero = 0` to verify runtime short-circuit evaluation, and added dedicated test verifying literal `10 / 0` triggers `SEM_CONST_DIV_ZERO`.
- **Retest Result:** PASS (22 passed, 0 failed).

### Test Record #2 — TypeScript Static Check (Run 1)
- **Test Date:** 2026-12-07 02:24 PST
- **Feature:** Full Codebase Types
- **Test Type:** Static Type Check (`npm run lint` → `tsc --noEmit`)
- **Test Scenario:** Compile-time validation across `server.ts`, `server/**`, `src/**`, `tests/**`.
- **Expected Result:** Exit 0, zero TS errors.
- **Actual Result:** Exit 1 — `server/store.ts(721,5): TS2741` missing `lastRunAt` on seeded test case `Larger prime (97)`.
- **Status:** FAIL
- **Error Details:** Omitted `lastRunAt: null` on the 4th seeded test case in `seedStarterProjects`.
- **Fix Applied:** Added `lastRunAt: null` at `server/store.ts:732`.
- **Retest Result:** PASS (Exit 0, 0 errors).

### Test Record #3 — Combined Build, Lint, Interpreter & Security Scan (Run 2)
- **Test Date:** 2026-12-07 02:25 PST
- **Feature:** Full Application Build + Interpreter + Dependency Security
- **Test Type:** Unit + Build + Static Analysis + Dependency Audit
- **Test Scenario:** `npx tsx tests/interpreter.test.ts`, `vite build`, `tsc --noEmit`, regex scan of `src/` for unsafe sinks/secrets, `bun audit --audit-level=high`.
- **Expected Result:** All checks green.
- **Actual Result:**
  - Interpreter suite: `22 passed, 0 failed`
  - `vite build`: succeeded
  - `tsc --noEmit`: succeeded (0 errors)
  - `src/` security scan: clean (matches were comments/docs only; zero `eval()`, `new Function()`, `innerHTML`, `dangerouslySetInnerHTML`, `localStorage`, `sessionStorage`, or client `@google/genai`)
  - `bun audit`: `No vulnerabilities found (checked 262 packages)`
- **Status:** PASS
- **Error Details:** None
- **Fix Applied:** N/A
- **Retest Result:** N/A

### Test Record #4 — Live Server HTTP Smoke & Authorization Check
- **Test Date:** 2026-12-07 02:25 PST
- **Feature:** Express Server, Auth Gate, Cross-User Isolation, Deterministic Test Runner API
- **Test Type:** Live Integration Smoke Test against `http://127.0.0.1:3000`
- **Test Scenario:** Query `/api/health`, `/`, unauthenticated `/api/projects`, create two guest users A & B via `POST /api/auth/guest`, attempt reading A's project with B's Bearer token, run all tests on A's Prime Number Verifier project.
- **Expected Result:** `health.ok=true`, HTML contains `LogicLab`, unauth `401`, cross-user `404`, `4/4 passed`.
- **Actual Result:** `{"health":{"ok":true},"hasTitle":true,"unauthStatus":401,"userAProjects":2,"crossUserStatus":404,"primeTests":"4/4 passed"}`.
- **Status:** PASS
- **Error Details:** None
- **Fix Applied:** N/A
- **Retest Result:** N/A

### Test Record #5 — Live Gemini API Review & Progressive Hint Endpoints
- **Test Date:** Not yet run
- **Feature:** `POST /api/projects/:id/logic/review`, `POST /api/projects/:id/pseudocode/review`, progressive hint endpoints
- **Test Type:** End-to-End API Test
- **Test Scenario:** Trigger logic review, pseudocode review, and sequential hint unlocking (levels 1–4) with live `GEMINI_API_KEY`.
- **Expected Result:** Zod-validated structured JSON issues and progressive hints saved to `logicReviews`, `pseudocodeReviews`, and `hintHistory`.
- **Actual Result:** N/A
- **Status:** NOT TESTED

---

# SECTION 8 — KNOWN ISSUES & BUGS

### Issue KI-01
- **Issue ID:** KI-01
- **Issue Title:** Smoke-test `rm -f data/logiclab-db.json` leaves in-memory guest records until server restart
- **Description:** In `server/store.ts`, `state` is loaded once at boot into memory and flushed atomically on subsequent mutations. Removing `data/logiclab-db.json` on disk without restarting the server causes the two temporary smoke-test guest users to be re-persisted on the next write (non-breaking, completely isolated from real user accounts).
- **Affected Files:** `server/store.ts`, `data/logiclab-db.json`
- **Severity:** Low
- **Reproduction Steps:** Delete `data/logiclab-db.json` while Express is running, then create a new account.
- **Expected Behavior:** Disk database only contains active accounts.
- **Actual Behavior:** In-memory state re-writes cleanly to disk on next mutation.
- **Current Status:** Open (harmless operational note; resolved on next server restart if file is deleted before boot).
- **Possible Cause:** Single-process write-through cache in `server/store.ts`.

### Issue KI-02
- **Issue Title:** In-memory Bearer token resets on hard browser refresh
- **Issue ID:** KI-02
- **Description:** By security design (`src/lib/api.ts`), session Bearer tokens are kept strictly in React/JS memory and never written to `localStorage` or `sessionStorage`. SPA navigation preserves the session seamlessly, while a full browser reload returns the user to `AuthScreen` (registered users sign back in to access their persisted projects; guest users start a fresh workspace).
- **Affected Files:** `src/lib/api.ts`, `src/context/AuthContext.tsx`
- **Severity:** Low (Intentional security trade-off)
- **Reproduction Steps:** Sign in, press F5 / browser reload.
- **Expected Behavior:** If refresh-persistent sessions are desired later, move to `HttpOnly; Secure; SameSite=None; Partitioned` cookies with `Origin` verification.
- **Actual Behavior:** Token clears from memory on full reload.
- **Current Status:** Open / By Design.
- **Possible Cause:** Avoiding browser storage for session tokens.

### Issue KI-03
- **Issue ID:** KI-03
- **Issue Title:** Local file persistence is container-local until a cloud DB is attached
- **Description:** `data/logiclab-db.json` persists across server restarts in the same container, but will not replicate across stateless Cloud Run instances without migrating to Firebase Firestore or MongoDB.
- **Affected Files:** `server/store.ts`
- **Severity:** Medium (for multi-instance production deployment)
- **Reproduction Steps:** Deploy to ephemeral stateless container and recycle instance.
- **Expected Behavior:** User accounts and projects persist across container redeploys.
- **Actual Behavior:** Ephemeral container filesystem resets unless backed by cloud DB or mounted volume.
- **Current Status:** Open (awaiting user decision on Firestore vs MongoDB).
- **Possible Cause:** Firebase ToS not accepted during initial setup; no external MongoDB URI configured.

---

# SECTION 9 — IMPORTANT TECHNICAL DECISIONS

### Decision D-01: Custom Lexer-Powered Pseudocode Editor instead of CDN Monaco
- **Date:** 2026-12-07
- **Reason:** `@monaco-editor/react` loads workers from external CDNs that can fail or hang in hermetic/sandboxed preview iframes, and static keyword lists can drift out of sync with the actual interpreter.
- **Alternatives Considered:** `@monaco-editor/react`, CodeMirror 6.
- **Chosen Solution:** Custom `PseudocodeEditor` (`src/components/ide/PseudocodeEditor.tsx`) backed directly by `tokenize()` from `src/interpreter/lexer.ts`, rendering highlighted React `<span>` nodes safely (no `innerHTML`).
- **Affected Modules:** `src/components/ide/PseudocodeEditor.tsx`, `src/interpreter/lexer.ts`
- **Consequences:** Zero external CDN risk, instant load, guaranteed 1-to-1 sync between highlighted keywords and executable grammar. Trade-off: no code-folding gutter arrows yet.

### Decision D-02: Atomic JSON Document Store (`server/store.ts`) as Interim Repository
- **Date:** 2026-12-07
- **Reason:** Firebase setup prompt was presented in Session 1, but `GetFirebaseTos` returned `{}` (not accepted). No MongoDB server or URI is present in the workspace.
- **Alternatives Considered:** Blocking indefinitely on Firebase modal; native SQLite (`better-sqlite3`).
- **Chosen Solution:** Zero-dependency atomic write-temp-and-rename JSON document store modeling all 10 NoSQL collections + `pseudocodeReviews`.
- **Affected Modules:** `server/store.ts`, `server/config.ts`
- **Consequences:** Works immediately out of the box with zero native compilation issues; cleanly swappable to Firestore or MongoDB later.

### Decision D-03: Gemini Model `gemini-4-hydrogen` with Isolated Services
- **Date:** 2026-12-07
- **Reason:** Master instructions require separate review and hint services with strict JSON schemas, server-side key isolation, and no deprecated models.
- **Alternatives Considered:** `gemini-4-neon` (requires paid API key flow).
- **Chosen Solution:** Upgraded `@google/genai` to `^3.7.0`, initialized with `'User-Agent': 'aistudio-build'`, using `gemini-4-hydrogen` (free-tier compatible), `responseSchema` via `Type`, plus Zod validation in 3 separate modules (`pseudocodeReviewService.ts`, `logicReviewService.ts`, `hintService.ts`).
- **Affected Modules:** `server/ai/*`
- **Consequences:** Fast structured JSON responses; honest HTTP error propagation on missing key / quota errors (no fake fallback outputs).

### Decision D-04: Node `crypto.scryptSync` + HMAC-SHA256 In-Memory Bearer Tokens
- **Date:** 2026-12-07
- **Reason:** Needed secure password hashing and JWT verification with zero extra native dependencies and safe iframe compatibility.
- **Alternatives Considered:** `bcrypt` + `jsonwebtoken` + `localStorage`.
- **Chosen Solution:** Built-in `crypto.scryptSync` (16-byte random salt, 64-byte key) + `crypto.timingSafeEqual` + HMAC-SHA256 JWT stored only in JS memory (`src/lib/api.ts`).
- **Affected Modules:** `server/auth.ts`, `src/lib/api.ts`, `src/context/AuthContext.tsx`
- **Consequences:** Zero native build risk, strong resistance to XSS token theft via web storage; full page reload clears session token (see KI-02).

### Decision D-05: Deterministic Type-Stripping Safe TypeScript Style on Server
- **Date:** 2026-12-07
- **Reason:** `package.json` uses `"start": "node server.ts"` and `"dev": "tsx server.ts"`.
- **Alternatives Considered:** Compiled `dist-server` build step.
- **Chosen Solution:** Used explicit `.ts` extensions in server & interpreter imports, `import type` for type-only imports, and string-literal unions instead of custom TS `enum`s.
- **Affected Modules:** `server.ts`, `server/**/*.ts`, `src/interpreter/**/*.ts`
- **Consequences:** Compatible with both `tsx` and Node native TypeScript execution as well as Vite bundler.

---

# SECTION 10 — SESSION HISTORY

## Session 1
- **Date:** 2026-12-07 (01:54 – 02:31 PST)
- **Phase:** Phases 0–8 Implementation + Baseline Phase 9 Verification
- **Objective:** Inspect starter template, initialize LogicLab identity, author Phase 0 docs, and build the complete working LogicLab platform with deterministic AST interpreter, Express API, auth, Logic Builder, Pseudocode IDE, AI review & progressive hints, and Progress analytics.
- **Completed Work:**
  - Presented Firebase setup UI on first turn (`GetFirebaseTos` returned `{}` on resume; did not provision Firebase).
  - Authored all 5 Phase 0 architecture/spec documents under `docs/`.
  - Implemented deterministic 7-module pseudocode interpreter (`src/interpreter/*`) + 22-test unit suite (`tests/interpreter.test.ts`).
  - Implemented Express backend (`server.ts`), auth (`scrypt` + HMAC JWT), 10-collection atomic repository (`server/store.ts`), 4 isolated Gemini AI services (`server/ai/*`), and 5 route modules (`server/routes/*`).
  - Implemented React frontend: design system (`Primitives.tsx`), Dark/Light dual theme (`@custom-variant dark`), `AppShell`, `AuthScreen`, `DashboardPage`, `ProjectsPage`, `LogicBuilderPage` + `LogicFlowCanvas`, `PseudocodeIdePage` + `PseudocodeEditor`, `ProgressiveHintDrawer`, `ProgressPage`, `SettingsPage`.
  - Restarted dev server with `tsx server.ts` on port 3000 and verified live HTTP smoke tests.
  - Created `docs/PROJECT_CONTINUITY.md` (this document).
- **Files Created:** 39 new files across `docs/`, `src/interpreter/`, `server/`, `src/components/`, `src/context/`, `src/lib/`, `src/pages/`, `src/types/`, and `tests/` (full table in Section 6).
- **Files Modified:** `metadata.json`, `package.json`, `index.html`, `.env.example`, `.gitignore`, `src/index.css`, `src/App.tsx`.
- **Tests Performed:** Interpreter unit suite, `tsc --noEmit`, `vite build`, static security scan, `bun audit`, live HTTP smoke test.
- **Test Results:** 22/22 interpreter tests passed; `tsc` 0 errors; `vite build` succeeded; `bun audit` 0 vulnerabilities; HTTP smoke test passed (`401` unauth, `404` cross-user, `4/4` Prime tests).
- **Problems Encountered:**
  1. `Group B` short-circuit test hit static `SEM_CONST_DIV_ZERO` error on literal `1 / 0`.
  2. Missing `lastRunAt: null` on 4th seeded test case in `server/store.ts` caused `TS2741`.
- **Solutions Applied:**
  1. Switched short-circuit test to variable `zero = 0` and added explicit `SEM_CONST_DIV_ZERO` test case.
  2. Added `lastRunAt: null` in `server/store.ts:732`.
- **Incomplete Work:** Tasks T-01 through T-05 (full CRUD API integration test script, live Gemini API review/hint test run, browser E2E/responsive audit, Phase 9 final QA reports, optional cloud DB migration).
- **Next Action:** Execute Task T-01 (write and run `tests/api.test.ts` covering full auth/project/logic/pseudocode/test lifecycle and cross-user isolation).

---

# SECTION 11 — EXACT RESUME INSTRUCTIONS

- **CURRENT RESUME POINT:** Task **T-01** — End-to-end API integration testing (Phase 9 QA verification of Phases 2, 6, 7, 8).
- **LAST VERIFIED WORKING STATE:** Full-stack Express + Vite app running on port `3000`, `tsc --noEmit` passing with 0 errors, `vite build` passing, 22/22 deterministic interpreter tests passing, `bun audit` 0 vulnerabilities, live `/api/health`, `/api/auth/guest`, `401` auth guard, `404` cross-user isolation, and `4/4` Prime Number Verifier test suite verified.
- **UNFINISHED WORK:**
  1. `tests/api.test.ts` for full CRUD, snapshot restore, manual approval, step mapping, and completion gate checks (T-01).
  2. Live Gemini API verification of Logic Review, Pseudocode Review, and sequential 4-level hint unlocking with isolation checks (T-02).
  3. Browser interactive/responsive/dark-light contrast audit across all 6 pages (T-03).
  4. Phase 9 final QA deliverable reports (`FINAL_QA_REPORT.md`, `KNOWN_ISSUES.md`, `DEPLOYMENT_GUIDE.md`, `USER_GUIDE.md`, `FINAL_PROJECT_STATUS.md`) (T-04).
- **FILES TO INSPECT FIRST:**
  1. `docs/PROJECT_CONTINUITY.md`
  2. `server/routes/projectRoutes.ts`
  3. `server/routes/logicRoutes.ts`
  4. `server/routes/pseudocodeRoutes.ts`
  5. `server/ai/geminiClient.ts`
- **NEXT IMPLEMENTATION ACTION:** Create `tests/api.test.ts` exercising register/login, project create/edit/archive/delete, cross-user `404` checks on logic/pseudocode/test endpoints, logic save/snapshot/restore/approval, pseudocode save/snapshot/restore/execute, test CRUD, and completion checklist gate, then run it against `http://127.0.0.1:3000`.
- **EXPECTED RESULT:** Every endpoint assertion passes, promoting Phase 2 (and non-AI portions of Phases 6 & 8) from `TESTING`/`IMPLEMENTED` to `COMPLETED` in Section 2 & Section 3.
- **REQUIRED TESTS:**
  - `npx tsx tests/interpreter.test.ts`
  - `npx tsx tests/api.test.ts` (once created)
  - Live AI endpoint checks for `/logic/review`, `/pseudocode/review`, `/logic/issues/:id/hint`, and `/pseudocode/issues/:id/hint`
  - `npm run lint` (`tsc --noEmit`) & `npm run build` (`vite build`)
- **DO NOT:**
  - Do NOT replace the deterministic AST interpreter (`src/interpreter/*`) with `eval()`, `new Function()`, or an LLM.
  - Do NOT provision or implement Firebase unless the user explicitly accepts Firebase Terms of Service (`GetFirebaseTos` returns `{"accepted": true}`).
  - Do NOT move `GEMINI_API_KEY` or `@google/genai` into client-side `src/` code.
  - Do NOT store session Bearer tokens in `localStorage` or `sessionStorage`.
  - Do NOT allow AI review endpoints to automatically set `logicPlan.status = 'approved_by_user'` or overwrite user code/steps.
  - Do NOT rewrite working modules (`src/interpreter/*`, `PseudocodeEditor.tsx`, `AppShell.tsx`) unnecessarily.
- **NEXT PHASE:** None after Phase 9 completion; optional post-QA milestone is Task T-05 (cloud DB migration to Firestore or MongoDB).

---

# SECTION 12 — DEVELOPMENT CONTINUITY RULES

1. Always inspect this document before continuing development.
2. Inspect the actual project files before assuming anything is implemented.
3. Trust verified source code and test results over unverified status claims.
4. Never rebuild an existing working feature unnecessarily.
5. Never repeat completed tasks without a specific reason.
6. Continue from the exact unfinished task.
7. Preserve all existing project data.
8. Test every newly implemented feature.
9. Update this document after meaningful progress.
10. Record the next exact action before ending a session.

END OF PROJECT CONTINUITY DOCUMENT.
