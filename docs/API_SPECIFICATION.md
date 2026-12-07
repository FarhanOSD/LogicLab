# LogicLab — REST API Specification

All endpoints return JSON. Every route except `/api/auth/register`, `/api/auth/login`, `/api/auth/guest`, and `/api/health` requires `Authorization: Bearer <token>`. Every project-scoped route enforces `project.ownerId === req.user.id`.

## Health
- `GET /api/health` — Returns `{ ok: true }`.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — `{ name, email, password }` → creates account with salted scrypt hash + optional starter projects, returns `{ token, user }`.
- `POST /api/auth/login` — `{ email, password }` → verifies credentials, returns `{ token, user }`.
- `POST /api/auth/guest` — Creates an isolated instant guest user workspace seeded with 2 starter learning projects, returns `{ token, user }`.
- `GET /api/auth/me` — Returns current authenticated `{ user }`.
- `PATCH /api/auth/preferences` — Updates `{ name?, theme?, editorFontSize?, autosaveEnabled?, wordWrap? }`.

## Projects (`/api/projects`)
- `GET /api/projects?search=&status=&type=&sort=` — Lists authenticated user's projects with computed summary counts (step count, logic status, test pass counts, open issues).
- `POST /api/projects` — Creates a new project with initialized empty `logicPlan` and starter `pseudocodeDocument`.
- `GET /api/projects/:id` — Returns full project workspace bundle (project, logicPlan, logicSteps, latest & past logicReviews, pseudocodeDocument, testCases, recent executionResults, latest & past pseudocodeReviews, hintHistory).
- `PATCH /api/projects/:id` — Updates project title, description, problemStatement, type, status (`active` | `archived`), or marks `lastOpenedAt`.
- `DELETE /api/projects/:id` — Permanently deletes project and cascades across all child collections.
- `POST /api/projects/:id/complete` — Validates explicit completion checklist requirements and marks project `completed` (or reopens to `active`).

## Logic Builder & Approval (`/api/projects/:id/logic`)
- `PUT /api/projects/:id/logic` — Saves structured steps, free-form writing, optional `createSnapshot: true`, `snapshotLabel`.
- `POST /api/projects/:id/logic/versions/:version/restore` — Restores a prior logic plan version snapshot (saving a new snapshot first so no work is lost).
- `POST /api/projects/:id/logic/review` — Runs the dedicated **Logic Review AI Service** (12 reasoning checks) and diffs against the previous review version. Never alters the user's steps.
- `POST /api/projects/:id/logic/issues/:issueId/hint` — Generates or retrieves a progressive Logic Hint (`level: 1..4`) strictly scoped to `issueId`.
- `PATCH /api/projects/:id/logic/issues/:issueId/resolve` — Toggles `resolved` status on a logic issue.
- `POST /api/projects/:id/logic/approval` — Explicit manual user decision (`decision: 'approve' | 'reject' | 'reset_draft'`, optional `note`). Separate from AI recommendation.

## Pseudocode IDE, Interpreter & Reviews (`/api/projects/:id/pseudocode` & `/tests`)
- `PUT /api/projects/:id/pseudocode` — Saves pseudocode content, `stepMappings[]`, optional `createSnapshot: true`.
- `POST /api/projects/:id/pseudocode/versions/:version/restore` — Restores a previous pseudocode version snapshot.
- `POST /api/projects/:id/pseudocode/execute` — Runs the **deterministic AST interpreter** with `{ code?, inputs: string[] }`. Saves result in `executionResults` and logs progress.
- `POST /api/projects/:id/pseudocode/review` — Runs deterministic lexer/parser/semantic checks + latest execution/test results + dedicated **Pseudocode Review AI Service**. Never overwrites user code.
- `POST /api/projects/:id/pseudocode/issues/:issueId/hint` — Generates or retrieves a progressive Pseudocode Hint (`level: 1..4`) strictly scoped to `issueId`.
- `PATCH /api/projects/:id/pseudocode/issues/:issueId/resolve` — Toggles `resolved` status on a pseudocode issue.
- `POST /api/projects/:id/tests` — Creates a custom test case `{ name, inputs, expectedOutput, description? }`.
- `PATCH /api/projects/:id/tests/:testId` — Updates a test case.
- `DELETE /api/projects/:id/tests/:testId` — Deletes a test case.
- `POST /api/projects/:id/tests/run` — Executes current pseudocode deterministically against all saved test cases (or a single `testId`), persists pass/fail status and `ExecutionResultRecord`.

## Progress & Analytics (`/api/progress`)
- `GET /api/progress` — Returns aggregated dashboard & learning analytics (project counts, plans reviewed/approved, executions, test pass rate, issues detected/resolved, hint counts by level L1–L4, daily activity series, recent events).
