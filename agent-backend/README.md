# Mayur Mehta AI Agent Backend (Standalone)

Standalone **Level 1 Free Edition** AI Agent backend (`₹0` API cost) inside `frontend/agent-backend/`.
Implements the full pipeline from `Voice Assistant Documentation (2).pdf`:

- Rule-based **English / Roman Gujarati / Gujarati script** command parser (`Asia/Kolkata` date parsing)
- **Chat | Plan | Agent** modes
- Role-based **`VoicePermission`** enforcement (`OWNER` / `ADMIN` / `MEMBER`)
- Single-use, **5-minute `PendingAction`** preview/confirm workflow (re-checks permission on confirm)
- **Button-only** delete protection & **Undo** snapshots
- **`VoiceLog`** audit history with 90-day retention (JSON persisted in `data/agent-state.json`)
- Per-user rate limiting & CORS protection

## Quick Start

```bash
cd frontend/agent-backend
npm install
npm start
```

Server starts at **`http://localhost:5055`**.

For auto-reload during development:

```bash
npm run dev
```

## Environment Config

Copy `.env.example` to `.env` if you want to customize defaults:

```env
PORT=5055
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
PENDING_ACTION_TTL_MS=300000
LOG_RETENTION_DAYS=90
RATE_LIMIT_PER_MIN=45
```

## Context Headers

Send these headers from the frontend (or Postman/curl) to scope actions & permissions:

| Header | Example | Default |
|---|---|---|
| `x-user-role` | `OWNER`, `ADMIN`, `MEMBER` | `MEMBER` |
| `x-company-id` | `comp_123` | `default` |
| `x-user-id` | `user_456` | `anonymous` |

## API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Server health check |
| `POST` | `/api/assistant/text` | All | Parse & process a command (`{ text, mode, language }`) |
| `POST` | `/api/assistant/actions/:id/confirm` | Action Owner | Confirm a 5-min `PendingAction` (re-checks role) |
| `POST` | `/api/assistant/actions/:id/cancel` | Action Owner | Cancel a pending preview |
| `POST` | `/api/assistant/actions/:id/undo` | Action Owner | Undo a confirmed action |
| `GET` | `/api/assistant/history` | Scoped | Fetch `VoiceLog` entries (90-day retention) |
| `GET` | `/api/assistant/tools` | All | List approved tools & confirm modes |
| `GET` | `/api/assistant/access` | `OWNER`/`ADMIN` | Read `VoicePermission` matrix |
| `PUT` | `/api/assistant/access` | `OWNER` only | Update role tool permissions |
| `GET` | `/api/assistant/settings` | All | Read assistant settings |
| `PUT` | `/api/assistant/settings` | `OWNER`/`ADMIN` | Update assistant settings |

## PowerShell Smoke Test

```powershell
# Health check
Invoke-RestMethod http://localhost:5055/health

# Read command
Invoke-RestMethod -Method Post -Uri http://localhost:5055/api/assistant/text `
  -Headers @{ 'x-user-role' = 'OWNER'; 'x-company-id' = 'demo'; 'x-user-id' = 'u1' } `
  -ContentType 'application/json' `
  -Body '{"text":"Show my tasks today","mode":"agent","language":"en-IN"}'

# Create task preview (Agent mode)
Invoke-RestMethod -Method Post -Uri http://localhost:5055/api/assistant/text `
  -Headers @{ 'x-user-role' = 'OWNER'; 'x-company-id' = 'demo'; 'x-user-id' = 'u1' } `
  -ContentType 'application/json' `
  -Body '{"text":"Create task site visit for tomorrow","mode":"agent"}'
```
