# LogicLab — Database Schema Specification

LogicLab models 10 focused NoSQL document collections (compatible with MongoDB/Mongoose, Firestore, and the built-in atomic document store in `server/store.ts`).

| # | Collection | Purpose | Owner Scoping |
|---|---|---|---|
| 1 | `users` | Registered & guest user accounts, salted `scrypt` password hashes, display name, theme/editor preferences. | Self (`id === req.user.id`) |
| 2 | `projects` | Independent programming learning projects: title, problem statement, description, type, status (`active`, `completed`, `archived`), completion checklist flags, timestamps. | `ownerId` |
| 3 | `logicPlans` | Primary logic plan per project: free-form explanation, current version, version snapshot history, AI readiness recommendation, separate manual approval status (`draft`, `submitted_for_review`, `reviewing`, `needs_improvement`, `ready_for_user_approval`, `approved_by_user`, `revisions_required`), approval notes & timestamp. | `ownerId` + `projectId` |
| 4 | `logicSteps` | Structured problem-solving steps linked to a logic plan: order index, title, stepType (`input`, `processing`, `decision`, `loop`, `output`, `validation`, `storage`, `custom`), explanation, condition, inputReq, expectedOutput, dependencies (`stepId[]`), linkedNote, completed flag. | `ownerId` + `projectId` + `planId` |
| 5 | `logicReviews` | Versioned AI logic review records: reviewVersion, summary, checks matrix (12 criteria), readinessRecommendation, individual `LogicIssue[]` with resolution state, resolved-vs-previous diff IDs, timestamps. | `ownerId` + `projectId` |
| 6 | `pseudocodeDocuments` | Pseudocode source document per project: content, current version, version snapshot history, optional `StepCodeMapping[]` linking logic steps to line ranges, save timestamps. | `ownerId` + `projectId` |
| 7 | `testCases` | Custom user-defined test cases per project: name, stdin lines array, expectedOutput, description, lastRunStatus (`untested`, `passed`, `failed`, `error`), lastActualOutput. | `ownerId` + `projectId` |
| 8 | `executionResults` | Deterministic interpreter run history: mode (`manual`, `test_suite`), status (`success`, `syntax_error`, `semantic_error`, `runtime_error`, `missing_input`, `limit_exceeded`), outputs, errors with line/column, variable snapshot, stepCount, loopIterations, durationMs, testSummary. | `ownerId` + `projectId` |
| 9 | `hintHistory` | Individual progressive hints generated for specific issues (`scope: 'pseudocode' | 'logic'`, `issueId`, `level: 1 | 2 | 3 | 4`, `title`, `content`, `guidingQuestion`, `createdAt`). Strictly isolates logic hints from pseudocode hints. | `ownerId` + `projectId` |
| 10 | `progressHistory` | Chronological learning event stream & metrics (`project_created`, `logic_saved`, `logic_reviewed`, `logic_approved`, `logic_rejected`, `code_saved`, `code_executed`, `tests_run`, `code_reviewed`, `hint_viewed`, `issue_resolved`, `project_completed`). | `ownerId` + `projectId` |

Additionally, `pseudocodeReviews` stores versioned AI + deterministic pseudocode review reports linked to `projectId` and `ownerId`, with each `PseudocodeIssue` containing a stable `id` referenced by `hintHistory`.

## Relationships
- `users (1) ── (N) projects`
- `projects (1) ── (1) logicPlans` (with embedded bounded `versions[]`)
- `logicPlans (1) ── (N) logicSteps` (ordered by `order`)
- `projects (1) ── (N) logicReviews` (ordered by `reviewVersion desc`)
- `projects (1) ── (1) pseudocodeDocuments` (with embedded bounded `versions[]` and `stepMappings[]`)
- `projects (1) ── (N) testCases`
- `projects (1) ── (N) executionResults`
- `projects (1) ── (N) pseudocodeReviews`
- `projects (1) ── (N) hintHistory` (indexed by `scope` + `issueId` + `level`)
- `users (1) ── (N) progressHistory`
