# GliderPromptStudio — Project Workspace

Dual-tab project workspace that keeps **Interactive Workflow** and **Workflow View** synchronized against a single workflow document saved in **MongoDB**.

## Features

- **Interactive Workflow (Tab 1)**:
  1. **Project setup** — Name, slug, description, goals, local workspace path, owner, visibility, and step blockers.
  2. **Stack and architecture** — Quick stack presets or full manual configuration for frontend, backend, API style, architecture pattern, and multiple databases.
  3. **Workspace and Git** — Dynamic folder structure preview with starter file previews, custom paths, real local workspace scaffolding (with dry-run and overwrite controls), and copyable Git setup commands (+ optional `git init`).
  4. **Story or feature** — Manage stories, features, and bug fixes with priorities, context, constraints, and acceptance criteria.
  5. **Prompt** *(Milestone 1: Prompt Generation)* — Synthesize, edit, and copy coding prompts with live token estimates, context budget bars, MongoDB-backed drafts, and JSON/Markdown template export to **Google Drive**, **OneDrive**, or local files.
  6. **Verify results** *(Milestone 2: Implementation Verification)* — Separate milestone from prompt generation; linked acceptance criteria checklist and verification result recorder. Marked **Complete** only when a passing result is recorded.
- **Workflow View (Tab 2)**:
  - Read-only visual map: `Project setup → Stack and architecture → Workspace and Git → Story or feature → Prompt → Verify results`.
  - Shows each step as **Not Started**, **In Progress**, **Blocked**, or **Complete**.
  - Selecting any step displays its decisions, blockers, missing info, and generated files or prompts, with an **Open step** button that jumps directly to that step in **Interactive Workflow**.

## Quick Start

1. Copy `.env.example` to `.env` and set `MONGODB_URI` (defaults to `mongodb://127.0.0.1:27017/glider_prompt_studio`; if MongoDB is not running locally, the server automatically falls back to `server/data/projects-fallback.json` and indicates offline mode in the sidebar).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run API and Web client together:
   ```bash
   npm run dev
   ```
   - Web UI: `http://localhost:5173`
   - API: `http://localhost:4010`
4. Run tests and production build:
   ```bash
   npm run build
   npm test
   ```
5. Deploy locally in production mode (serves both API and UI on `http://localhost:4010`):
   ```powershell
   .\depoly_local.ps1
   # Or run in background and open browser:
   .\depoly_local.ps1 -Background -OpenBrowser
   # Optional flags: -Install, -SkipBuild, -RunTests, -Port 4010
   ```
6. Deploy to a production server (`deploy_server`):
   ```powershell
   # Windows Server (validates .env & MongoDB, builds, runs tests, starts via PM2 or managed Node process, verifies health)
   .\deploy_server.ps1
   # Optional flags: -GitPull, -Install, -SkipBuild, -SkipTests, -AllowFallback, -Foreground, -NoPm2, -Port 4010
   ```
   ```bash
   # Linux Server
   chmod +x ./deploy_server.sh
   ./deploy_server.sh --git-pull --install
   ```

## Optional Cloud OAuth Export

Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (Google Drive API v3) and/or `ONEDRIVE_CLIENT_ID` / `ONEDRIVE_CLIENT_SECRET` (Microsoft Graph API) in `.env` to enable direct one-click OAuth uploads. When unconfigured, GliderPromptStudio downloads ready-to-upload `.json` or `.md` templates locally and provides quick links to Google Drive and OneDrive.
