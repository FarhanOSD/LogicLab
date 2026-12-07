# LogicLab — Software Architecture

## 1. Purpose & Core Philosophy
LogicLab is a structured problem-solving and programming learning platform composed of two independent yet connected systems:
- **System A — Pseudocode IDE**: Dedicated code editor with syntax highlighting synced to the executable grammar, deterministic AST interpreter (never LLM-executed), custom test suite runner, execution inspector, and AI-powered logical review with individual 4-level progressive hints.
- **System B — Logic Builder & Plan Approval**: Structured step breakdown, free-form reasoning notes, real visual flow canvas derived directly from saved steps, version snapshots, independent AI logic review across 12 reasoning checks, individual 4-level logic hints, and explicit manual user approval separated from AI readiness recommendation.

Educational invariants:
1. Never execute pseudocode with an LLM, `eval()`, or `new Function()`.
2. Never overwrite user pseudocode or logic plans automatically.
3. Keep AI readiness recommendations separate from user final approval.
4. Keep Syntax/Semantic validation, Execution/Test results, and AI Reasoning clearly distinguished.
5. Maintain separate progressive hint histories per individual issue.

## 2. Application Structure
```
/
├── server.ts                          # Express + Vite middleware entrypoint (port 3000)
├── server/
│   ├── config.ts                      # Runtime environment configuration
│   ├── store.ts                       # Atomic file-backed document repository (10 collections)
│   ├── auth.ts                        # scrypt password hashing + HMAC-SHA256 Bearer tokens
│   ├── ai/
│   │   ├── geminiClient.ts            # Shared server-side @google/genai client (gemini-4-hydrogen)
│   │   ├── pseudocodeReviewService.ts # Isolated Pseudocode Review AI service + Zod validation
│   │   ├── logicReviewService.ts      # Isolated Logic Review AI service (12 criteria) + diffing
│   │   └── hintService.ts             # Separate progressive 4-level Hint services (code vs logic)
│   └── routes/
│       ├── authRoutes.ts
│       ├── projectRoutes.ts
│       ├── logicRoutes.ts
│       ├── pseudocodeRoutes.ts
│       └── progressRoutes.ts
├── src/
│   ├── interpreter/                   # Deterministic shared interpreter pipeline
│   │   ├── tokens.ts                  # Token kinds & executable keyword catalog
│   │   ├── lexer.ts                   # Tokenizer with multi-word keyword support & spans
│   │   ├── ast.ts                     # AST node discriminated unions
│   │   ├── parser.ts                  # Recursive-descent parser with error recovery
│   │   ├── semantic.ts                # Static semantic validator
│   │   ├── runtime.ts                 # Scoped env, pure builtins, resource caps, I/O managers
│   │   ├── interpreter.ts             # Tree-walking AST evaluator + test suite runner
│   │   └── index.ts                   # Public interpreter API
│   ├── types/domain.ts                # Shared TypeScript interfaces matching all 10 collections
│   ├── lib/api.ts                     # Typed API client with in-memory Bearer token
│   ├── context/                       # AuthContext, ThemeContext, ToastContext
│   ├── components/                    # Reusable UI primitives, AppShell, AuthScreen, Editor, Canvas
│   └── pages/                         # Dashboard, Projects, LogicBuilder, PseudocodeIDE, Progress, Settings
├── tests/interpreter.test.ts          # Automated deterministic interpreter verification suite
└── docs/                              # Architecture, Schema, API, Grammar, and Roadmap docs
```

## 3. Authentication & Security Boundaries
- Passwords hashed with Node `crypto.scryptSync` + per-user 16-byte random salt; compared via `crypto.timingSafeEqual`.
- Session tokens are HMAC-SHA256 signed JWT-format Bearer tokens kept strictly in React memory (never persisted to `localStorage` or `sessionStorage`). Signing secret reads `process.env.JWT_SECRET` with an ephemeral `crypto.randomBytes(32)` fallback.
- Every project/logic/pseudocode/test/review/hint/progress route enforces `requireAuth` and verifies `project.ownerId === req.user.id`.
- `GEMINI_API_KEY` stays strictly server-side in `server/ai/geminiClient.ts`. All AI responses use Gemini structured JSON `responseSchema` and are re-validated with `zod` before storage or response delivery.
- User inputs across all endpoints are validated with `zod` with explicit length and size caps.

## 4. Database Storage Decision
The repository layer (`server/store.ts`) implements an atomic JSON document store (`data/logiclab-db.json` written via temp-file rename) mirroring the 10-collection NoSQL document model specified in `DATABASE_SCHEMA.md`. Because it uses a clean repository interface, it runs zero-dependency out of the box and can be swapped to MongoDB/Mongoose or Firebase Firestore without modifying route or UI layers.

## 5. UI/UX Architecture
- **Theme**: Cool dark slate primary theme (`#0B0E14` canvas, `#11161F` sidebar/panels, `#222B3B` hairline borders) with optional light drafting-paper theme (`#F6F7F9` canvas, `#FFFFFF` surfaces). Single high-intent blue accent (`#3B82F6` / `#2563EB`).
- **Typography**: `Plus Jakarta Sans` (display/headings), `DM Sans` (body/UI), `JetBrains Mono` (code, line numbers, tabular metrics).
- **Navigation**: Collapsible 240px sidebar (`Dashboard`, `My Projects`, `Logic Builder`, `Pseudocode IDE`, `Progress`, `Settings`) + active project switcher + minimal top breadcrumb bar with one primary contextual action.
