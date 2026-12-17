# Glider App Studio — Application Specification & Feature List

- **Display Name:** Glider App Studio
- **Tagline:** From idea to application
- **Core Studio Features:** Prompt Builder, Blueprints, and Workflows
- **Organization:** A product of Nexawaretech LLC
- **Copyright:** © 2026 Nexawaretech LLC. All rights reserved.
- **Version:** 1.0.0
- **Repository Path:** `c:\WorkSpace\Nexaware\GliderPromptStudio`
- **Last Updated:** 2026-12-12

---

## 1. Executive Summary

**Glider App Studio** (*From idea to application*) is a full-stack developer studio bringing together **Prompt Builder**, **Blueprints**, and **Workflows** to guide teams and individual engineers from initial project idea through stack selection, local workspace scaffolding, feature specification, token-optimized coding prompt generation, and formal implementation verification.

Every project exposes **two synchronized tabs** backed by a single canonical workflow document persisted in **MongoDB**:

1. **Interactive Workflow** — An editable, step-by-step workspace where users configure decisions, scaffold local project files, craft and optimize coding prompts, save drafts, export reusable templates, and record verification results.
2. **Workflow View** — A read-only visual pipeline map (`Project setup → Stack and architecture → Workspace and Git → Story or feature → Prompt → Verify results`) showing live statuses, decisions, blockers, missing information, and generated artifacts, with one-click navigation (**Open step**) directly into the matching interactive step.

Prompt generation and implementation verification are explicitly tracked as **separate milestones**. Verification is marked **Complete** only when the user records a passing verification result.

---

## 2. System Architecture & Tech Stack

GliderPromptStudio is structured as an npm workspaces TypeScript monorepo:

| Workspace | Package | Stack & Responsibility |
| --- | --- | --- |
| `shared/` | `@glider/shared` | Pure TypeScript domain types, stack presets, folder tree & Git script generators, prompt synthesizer, token estimator, Token Optimizer engine, and deterministic workflow status evaluator. Shared identically by frontend and backend. |
| `server/` | `@glider/server` | Node.js (v22+) + Express + Mongoose REST API. Manages MongoDB persistence (`project_workspaces` collection) with automatic local JSON fallback when `mongod` is offline, safe local filesystem scaffolding, `git init`, and Google Drive / OneDrive OAuth 2.0 template export. Serves the built React app in production. |
| `client/` | `@glider/client` | React 19 + Vite + TypeScript + Tailwind CSS v4 + Lucide icons. Provides the dual-tab Project Workspace, Token Optimizer UI, Workflow Help & Guide page, and WCAG 2.1 AA/AAA Dark & White themes. |

### High-Level Data Flow

```text
React Client (Interactive Workflow | Workflow View | Help Guide)
        │  Auto-sync (debounced PUT + immediate flush on tab/step switch)
        ▼
Express API (/api/projects, /api/cloud, /api/health)
        ├── @glider/shared (Evaluator, Prompt Generator, Token Optimizer)
        ├── Local Filesystem Scaffolder & git init (safe path-validated)
        ├── Cloud Export Service (Google Drive v3 / Microsoft Graph OneDrive)
        └── ProjectStore
              ├── Primary: MongoDB via Mongoose (MONGODB_URI)
              └── Fallback: server/data/projects-fallback.json (when offline)
```

---

## 3. Complete Feature List

### 3.1 Multi-Project Management & Workspace Shell
- **Multi-Project Sidebar:** Create, search/filter, switch between, and delete multiple projects.
- **Live Project Cards:** Display step completion ratio (`X/6 steps`), progress bar (color-coded for blockers/completion), and separate **Prompt** and **Verified** milestone pills.
- **Template Import:** Import previously exported GliderPromptStudio `.json` workflow templates directly into a new project.
- **Persistent Auto-Sync:** Automatically saves workflow edits, active step (`currentStepId`), and active tab (`activeTab`) to MongoDB so users resume exactly where they left off. Includes manual **Save / Synced** indicator and toast feedback.
- **Database Status Banner:** Displays live MongoDB connection state (`MongoDB Connected` vs. `MongoDB Offline (Fallback)`).

### 3.2 Tab 1 — Interactive Workflow (6-Step Workspace)
- **Non-Linear Stepper Bar:** Jump freely between all 6 steps, revisit earlier choices at any time, or step sequentially via Back/Next footer buttons.
- **Inline Missing Info & Blocker Indicators:** Every step pill shows live status (`Not Started`, `In Progress`, `Blocked`, `Complete`) plus missing-field or blocker counts; each step renders inline warning/blocker banners and a **Step Blockers** manager.

#### Step 1: Project setup
- Configure project name, auto-generated editable slug, local workspace directory path, description, goals/success outcomes, target environment (`fullstack`, `web`, `api`, `mobile`, `desktop`, `cli`, `library`), owner/team, and visibility (`private`, `internal`, `public`).
- Validates required identity and local path fields; flags missing local path downstream as a blocker in Step 3.

#### Step 2: Stack and architecture
- **Dual Configuration Modes:**
  - **Select Preset:** Curated templates (React + Express + MongoDB TS, Next.js + PostgreSQL + Prisma, React + FastAPI + PostgreSQL, Event-Driven Microservices, React Native Expo + Node API).
  - **Manual Configure:** Full custom control over every stack field (supports both datalist suggestions and freeform values).
- **Layer Configuration:** Frontend framework/language/styling/state management, backend runtime/language, API style, architecture pattern, authentication, testing strategy, deployment target, and architecture notes.
- **Multi-Database Manager:** Add/remove multiple databases with engine, role (`primary`, `cache`, `search`, `vector`, `queue`, `analytics`, `other`), ORM/driver, and purpose notes, or toggle **No database required (stateless project)**.

#### Step 3: Workspace and Git
- **Dynamic Folder Structure Preview:** Auto-generates directory and starter file trees (`README.md`, `.gitignore`, `.env.example`, `docs/ARCHITECTURE.md`, stack-aware client/server/shared/prisma/services folders) from Step 2 decisions.
- **Tree Customization & Starter Preview:** Add custom folders/files, hide/restore default paths, and click any starter file to preview its generated contents before writing to disk.
- **Safe Local Workspace Scaffolding:**
  - **Dry-Run Check** to inspect created/skipped paths without touching disk.
  - **Scaffold Local Workspace** creates folders and starter files at the configured local path with path-traversal protection, drive-root protection, optional **Overwrite existing files** toggle, and persisted scaffold history logs.
- **Git Setup Command Generator:** Generates copyable Git scripts (repository init, remote origin add, initial commit following Conventional/Ticket/Simple conventions, push, and feature/bugfix working branch derived from Step 4), plus one-click **Run `git init` Locally**.

#### Step 4: Story or feature
- **Multi-Item Work Tracker:** Create, switch between, and delete multiple work items per project, typed as **Story**, **Feature**, or **Bug Fix** with priority (`low`, `medium`, `high`, `critical`).
- **Structured Specification:** Capture title, description/problem statement, impacted modules/files, technical constraints, and non-goals (out of scope).
- **Acceptance Criteria Builder:** Add, inline-edit, check off, and remove measurable acceptance criteria that flow automatically into Step 5 (Prompt) and Step 6 (Verify results).

#### Step 5: Prompt *(Milestone 1: Prompt Generation)*
- **Workflow-Aware Prompt Synthesis:** Generates a structured coding prompt combining Steps 1–4 using selectable prompt styles (`Detailed End-to-End Implementation`, `Plan-First then Implement`, `Test-Driven Development`, `Root-Cause Bug Triage & Fix`), section inclusion toggles (folder structure, Git conventions, verification checklist), and custom instructions.
- **Stale-Prompt Detection:** Computes a deterministic fingerprint of Steps 1–4; if earlier decisions change after generation, displays an out-of-sync alert with one-click **Regenerate Now**.
- **Prompt Editor & Clipboard Copy:** Full manual editing with **Edited** badge, **Reset** to last generated prompt, and one-click **Copy Prompt**.
- **Live Token Estimator:** Displays real-time estimated tokens, word/character/line counts, and context window utilization bars for **32k**, **128k**, and **200k** models.
- **Token Optimizer & Prompt Rework Engine:**
  - Activates automatically once a prompt is generated (tokens > 0).
  - Scores prompt efficiency (`Grade A`–`D`) and lists actionable token-saving suggestions sorted by savings with **Impact** (`high`/`medium`/`low`) and **Safety** (`Lossless / Safe` vs. `Optional Trim`) tags:
    1. Compact folder structure into grouped inline paths
    2. Condense Project Context & Stack metadata into dense pipe-separated specs
    3. Strip conversational filler & verbose transitions
    4. Tighten verification boilerplate directive
    5. Deduplicate repeated lines & criteria
    6. Normalize excessive blank lines & spacing
    7. Optional trim of Git & branching section
  - Quick selectors (**Recommended (Safe)**, **Select All**, **Clear**), live before/after token delta bar, **Preview Reworked** viewer, **Apply Selected & Rework Prompt**, and **Undo Last Optimization**.
  - Records optimization history in MongoDB and reflects token savings in Workflow View.
- **Draft Versioning:** Save named prompt snapshots to MongoDB, restore any draft into the editor, and delete old drafts.
- **Template Export (Google Drive, OneDrive, Local):**
  - Export complete reusable workflow templates (`.json`) or prompt + Git guides (`.md`).
  - Direct OAuth 2.0 upload via **Google Drive API v3** and **Microsoft Graph OneDrive API** (`/GliderPromptStudio`) when configured in `.env` (plus optional temporary Bearer token override).
  - Automatic local file download fallback + portal links when OAuth is not configured, with persisted export history.

#### Step 6: Verify results *(Milestone 2: Implementation Verification)*
- **Strict Milestone Separation:** Explicitly separated from Prompt Generation; remains open even after a prompt is generated and copied.
- **Synced Acceptance Criteria Checklist:** Live checklist linked directly to Step 4's active work item.
- **Verification Result Recorder:** Capture outcome (`Passed`, `Passed w/ Notes`, `Failed`, `Blocked`), required result summary, tests/commands executed, commit/PR reference, verifier name, and evidence/follow-up notes.
- **Completion Rule Enforcement:** Marks Step 6 and Implementation Verification **Complete** *only* when a `Passed` or `Passed w/ Notes` result is explicitly recorded; recording `Failed` or `Blocked` marks the step **Blocked**.
- **Chronological Verification Audit Log:** Retains full history of verification runs across iterations.

### 3.3 Tab 2 — Workflow View (Read-Only Visual Map)
- **Connected 6-Stage Pipeline Map:** Displays `Project setup → Stack and architecture → Workspace and Git → Story or feature → Prompt → Verify results` with a visual **Handoff** bridge between Prompt and Verify results.
- **Dedicated Separate Milestone Cards:** Top-level independent trackers for **Milestone 1: Prompt Generation** and **Milestone 2: Verification**.
- **Status Visualization:** Clear color-coded badges and legend for `Not Started`, `In Progress`, `Blocked`, and `Complete`, plus per-node decision/blocker/missing counts.
- **Read-Only Step Summary Inspector:** Selecting any node displays:
  - Step status and description
  - All recorded **Decisions**
  - Active **Blockers** and **Missing Information**
  - **Generated Files, Git Scripts, Drafts, Exports, Prompts, and Verification Logs** with read-only code previews and one-click **Copy**
  - Prominent **Open step** button that switches directly to **Interactive Workflow** on that exact step.

### 3.4 Workflow Help & Guide Page
- Accessible from both the top workspace header (**Help**) and the sidebar footer (**Workflow Help & Guide**), even before a project exists.
- Includes clickable 6-step jump pills, dual-tab and separate milestone explainers, detailed per-step checklists/completion rules/tips with **Open Step N** buttons, a 4-stage recommended coding loop, WCAG theme overview with live **White / Dark** switcher, and an interactive FAQ accordion.

### 3.5 WCAG 2.1 AA/AAA Accessibility & Dark/White Themes
- **Dual Theme Support:** Switch between **White (Light) Mode** and **Dark Mode** from the workspace header, sidebar, or Help page. Persists in `localStorage` (`glider-theme`), honors OS `prefers-color-scheme`, and hydrates pre-render to avoid flash.
- **WCAG Contrast Compliance:**
  - Text contrast ≥ 7:1 (AAA) for primary/body text and ≥ 4.5:1 (AA) for secondary/placeholder text in both modes.
  - Non-text UI border/control contrast ≥ 3:1 (WCAG 1.4.11) and high-contrast status badges in both modes.
- **Keyboard & Screen Reader Support:** High-visibility `:focus-visible` outlines, skip-to-main-workspace link, `prefers-reduced-motion` support, semantic ARIA roles (`tablist`, `tab`, `alert`, `dialog`, `progressbar`, `status`), `aria-selected`, `aria-current="step"`, `aria-pressed`, `aria-expanded`, `aria-live="polite"`, and explicit form label associations.

### 3.6 Data Safety & Security Guardrails
- **Real-Time Secret & PII Scanner (Data Safety Shield):** Runs locally inside Step 5 (**Prompt**) and the shared workflow evaluator to detect:
  - Private cryptographic keys (`-----BEGIN ... PRIVATE KEY-----`)
  - Database URIs containing embedded credentials (`mongodb+srv://`, `postgres://`, `mysql://`, `redis://`, `amqp://`)
  - Cloud, AI, and Git API keys (`sk-...`, `AIza...`, `AKIA...`, `ghp_...`, `github_pat_...`, `xoxb-...`)
  - JSON Web Tokens (JWTs) and `Authorization: Bearer` tokens
  - Hardcoded `.env` secret assignments (`API_KEY=`, `CLIENT_SECRET=`, `PASSWORD=`, etc.)
  - Local user home paths (`C:\Users\...`, `/Users/...`, `/home/...`) and email addresses (PII)
- **One-Click Redaction & Undo:** Replaces flagged secrets with safe placeholders (`[REDACTED_API_KEY]`, `[REDACTED_DATABASE_URI]`, `[REDACTED_SECRET]`, `[LOCAL_USER_PATH]`) directly in the prompt editor, with instant **Undo Redaction** support.
- **Sanitized Cloud & Template Exports (Default-On):** Automatically redacts detected secrets and strips local filesystem paths (`./workspace`) before exporting `.json` or `.md` templates to Google Drive, OneDrive, or local files.
- **Full Workspace Backup & Non-Destructive Restore:** One-click JSON backup download of all projects from the sidebar (`GET /api/projects/backup/all`) and safe restore/merge (`POST /api/projects/backup/restore`) that preserves existing projects by default instead of overwriting them.
- **Safe Local Scaffolding & Defensive HTTP Headers:** Rejects empty targets, drive roots, and path traversal (`..`); skips existing files unless overwrite is explicitly opted in; sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer`; never persists temporary OAuth Bearer tokens to MongoDB.

### 3.7 Local Deployment & Tooling
- **`depoly_local.ps1` & `depoly_local.cmd`:** One-command Windows local deployment script checking Node/npm, bootstrapping `.env`, probing MongoDB, installing dependencies if missing, building all workspaces, optionally running tests (`-RunTests`), replacing existing port listeners, launching the production server, verifying `/api/health`, and supporting `-Background`, `-OpenBrowser`, `-SkipBuild`, `-Install`, and `-Port`.

---

## 4. Workflow Status & Milestone Rules

| Step | `Not Started` | `In Progress` | `Blocked` | `Complete` |
| --- | --- | --- | --- | --- |
| **1. Project setup** | No fields entered | Partial fields entered | Any blocker flagged | Name, description, and local path filled |
| **2. Stack & architecture** | No stack choices made | Partial stack/DB choices | Any blocker flagged | Frontend or backend + architecture pattern + DB (or stateless) |
| **3. Workspace & Git** | Not scaffolded & no Git config | Partial config / preview only | Missing Step 1 local path, scaffold error, or blocker | Local workspace scaffolded cleanly with no blockers |
| **4. Story or feature** | Active item empty | Missing title, summary, or AC | Any blocker flagged | Title + summary + ≥ 1 acceptance criterion |
| **5. Prompt** *(Milestone 1)* | No prompt & no drafts/custom notes | Prompt stale (Steps 1–4 changed) or drafts only | Any blocker flagged | Non-empty prompt generated and in sync with Steps 1–4 |
| **6. Verify results** *(Milestone 2)* | No result recorded & no draft input | Checklist/draft notes started, no recorded result | Latest recorded outcome is `Failed` or `Blocked`, or manual blocker | **Only** when latest recorded outcome is `Passed` or `Passed w/ Notes` |

---

## 5. Data Model (MongoDB)

Stored in collection `project_workspaces` via Mongoose (`ProjectModel`):

```json
{
  "projectId": "nexa-order-portal-m1x9k",
  "createdAt": "2026-12-10T01:00:00.000Z",
  "updatedAt": "2026-12-10T02:00:00.000Z",
  "workflow": {
    "currentStepId": "prompt",
    "activeTab": "interactive",
    "projectSetup": { "name": "...", "slug": "...", "description": "...", "goals": "...", "localWorkspacePath": "...", "owner": "...", "targetEnvironment": "fullstack", "visibility": "private", "blockers": [] },
    "stackArchitecture": { "mode": "preset", "presetId": "mern-ts", "frontend": "...", "backend": "...", "apiStyle": "...", "architecturePattern": "...", "databases": [], "noDatabaseRequired": false, "blockers": [] },
    "workspaceGit": { "customPaths": [], "excludedPaths": [], "gitRemoteUrl": "...", "defaultBranch": "main", "commitConvention": "conventional", "gitInitialized": false, "scaffoldStatus": "not_scaffolded", "lastScaffold": null, "blockers": [] },
    "storyFeature": { "items": [], "activeItemId": "...", "blockers": [] },
    "prompt": { "style": "detailed", "generatedPrompt": "...", "editedPrompt": "...", "tokenEstimate": 0, "sourceFingerprint": "...", "lastOptimization": null, "drafts": [], "exports": [], "blockers": [] },
    "verification": { "draftOutcome": "passed", "records": [], "latestRecord": null, "blockers": [] }
  }
}
```

---

## 6. REST API Specification

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health and storage mode (`mongodb` or `local-fallback`) |
| `GET` | `/api/projects` | List all projects with live `WorkflowEvaluation` |
| `POST` | `/api/projects` | Create a new blank project or import from workflow template |
| `GET` | `/api/projects/:id` | Fetch a single project with live evaluation |
| `PUT` | `/api/projects/:id/workflow` | Persist updated workflow state (syncs both tabs in MongoDB) |
| `DELETE` | `/api/projects/:id` | Delete a project workspace |
| `POST` | `/api/projects/:id/scaffold` | Dry-run or execute local workspace directory/file scaffolding |
| `POST` | `/api/projects/:id/git-init` | Run `git init -b <defaultBranch>` in the local workspace path |
| `POST` | `/api/projects/:id/drafts` | Save a named prompt draft snapshot |
| `DELETE` | `/api/projects/:id/drafts/:draftId` | Delete a saved prompt draft |
| `POST` | `/api/projects/:id/verification` | Record an implementation verification result (`passed`, `passed_with_notes`, `failed`, `blocked`) |
| `POST` | `/api/projects/:id/export` | Export `.json` or `.md` template to `google_drive`, `onedrive`, or `local` (sanitized by default) |
| `GET` | `/api/projects/backup/all` | Export full workspace JSON backup across all saved projects (optional `?sanitize=true`) |
| `POST` | `/api/projects/backup/restore` | Non-destructively restore/merge projects from a workspace JSON backup |
| `GET` | `/api/cloud/status` | Check Google Drive and OneDrive OAuth configuration & connection status |
| `GET` | `/api/cloud/google/auth` & `/callback` | Google Drive OAuth 2.0 authorization & token exchange |
| `GET` | `/api/cloud/onedrive/auth` & `/callback` | Microsoft OneDrive OAuth 2.0 authorization & token exchange |

---

## 7. Non-Functional Requirements

- **Synchronization Consistency:** Shared `@glider/shared` evaluator runs identically on client and server so Interactive Workflow and Workflow View never diverge.
- **Resilience:** Graceful fallback to `server/data/projects-fallback.json` when MongoDB is temporarily offline, preserving full usability without data loss.
- **Filesystem Safety:** Local scaffolder rejects empty paths, filesystem drive roots, and relative path traversal (`..`), and skips existing files unless overwrite is explicitly enabled.
- **Accessibility:** WCAG 2.1 AA/AAA color contrast in both Dark and White modes, keyboard-navigable controls, focus indicators, and ARIA landmarks.
- **Test Coverage:** Automated unit tests for workflow evaluation, milestone separation, stale prompt detection, and Token Optimizer rules (`shared/src/*.test.ts`), plus end-to-end API integration tests (`server/src/app.test.ts`).

---

## 8. Configuration & Deployment Reference

Environment variables (`.env`, copied from `.env.example`):
- `PORT` (default `4010`)
- `CLIENT_ORIGIN` (default `http://localhost:5173`)
- `MONGODB_URI` (default `mongodb://127.0.0.1:27017/glider_prompt_studio`)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (optional Google Drive OAuth)
- `ONEDRIVE_CLIENT_ID`, `ONEDRIVE_CLIENT_SECRET`, `ONEDRIVE_REDIRECT_URI`, `ONEDRIVE_TENANT` (optional OneDrive OAuth)

Local deployment commands:
```powershell
# Build and run in foreground on http://localhost:4010
.\depoly_local.ps1

# Run tests, deploy in background, and open browser
.\depoly_local.ps1 -RunTests -Background -OpenBrowser
```
