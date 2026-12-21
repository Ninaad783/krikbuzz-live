# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A mobile-first, ultra-low-latency live cricket match centre built for **India AI Open Round 2**.
Delivers sub-second ball-by-ball updates to concurrent fans via WebSockets, guarantees zero-missed-ball reconnection replay (`?since=<seq>`), supports live over predictions + leaderboard, rate-limited & AI-moderated fan chat, data-grounded "Ask the Match" Q&A (with voice input), non-blocking AI commentary, innings summaries, and offline PWA + wicket push notifications.

---

## Quick Start

### 1. Prerequisites
- **Node.js 22+** (tested on Node 24.13.0 — uses built-in `node:sqlite` for zero-config local storage, or PostgreSQL via `DATABASE_URL`)
- Optional: **Redis** (`REDIS_URL`) for multi-instance WebSocket pub/sub (G1)
- Optional: **Gemini / Groq / OpenRouter API key** (works out of the box with deterministic grounded engines if omitted)

### 2. Setup & Run
```bash
cp .env.example .env
npm install
npm run dev
```
- API & WebSocket server: `http://localhost:3000`
- Vite React dev client: `http://localhost:5173`

### 3. Production Build & Start
```bash
npm run build
npm start
```
Serves the built React PWA and `/api/*` + `/ws` from a single Node server on `PORT` (default `3000`).

### 4. Run Tests
```bash
npm run typecheck
npm test
```
Includes unit tests for cricket rules/scoring and end-to-end contract tests verifying auth RBAC, 50-client `< 1s` WebSocket fan-out, `?since=<seq>` reconnect replay, prediction locking/scoring, chat moderation (`422`) & rate limiting (`429`), and grounded Q&A.

---

## Environment Variables (`.env.example`)
See [`.env.example`](./.env.example):
- `PORT`: HTTP/WS port (default `3000`)
- `JWT_SECRET`: Secret for Bearer JWT signing
- `DATABASE_URL`: Optional PostgreSQL connection string (defaults to local SQLite at `data/krikbuzz.db`)
- `REDIS_URL`: Optional Redis URL enabling multi-instance pub/sub fan-out (G1)
- `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY`: Optional LLM keys for live AI commentary, chat moderation, innings summaries, and Ask-the-Match
- `SIM_INTERVAL_MS`: Simulator ball interval in ms (default `2500`, always `<= 3000`)
- `SIM_OVERS_PER_INNINGS`: Overs per innings for `demo` match (default `6`)
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: Optional Web Push keys (auto-generated if omitted)

---

## Test Logins
| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| **Admin** | `admin@krikbuzz.live` | `Admin@1234` | All fan features + `POST /api/matches/:id/simulate` (step/pause/resume/reset/inject) |
| **Fan** | `fan@krikbuzz.live` | `Fan@1234` | Predictions, Fan Chat, Ask the Match, Wicket Alerts |

> Public `POST /api/auth/signup` always enforces `role: "fan"` on the server regardless of client payload.

---

## API & WebSocket Contract
- `GET /api/health` → `{ "status": "ok", ... }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ "token", "user" }`
- `POST /api/auth/login` `{ email, password }` → `{ "token", "user" }`
- `GET /api/matches` → `{ "matches": [...] }`
- `GET /api/matches/:id` → Full `MatchState` + `summaries`
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }` (every ball with `seq > since`, ordered ASC)
- `WS /ws?matchId=<id>&since=<seq>` → Replays missed balls (`seq > since`) in order before live `{ "type": "ball", "seq": ... }` events
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`"0-5" | "6-10" | "11+"`)
- `GET /api/matches/:id/leaderboard` → `{ "leaderboard": [...] }`
- `POST /api/matches/:id/chat` `{ text }` (5 msgs / 10s limit → `429`; AI moderation block → `422`)
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer": "...", "grounded": true }`
- `POST /api/matches/:id/simulate` → Admin only (`403` for fans)

---

## Feature Status
| Req | Feature | Status | Notes |
| --- | --- | --- | --- |
| M1 | Auth & Server-Enforced Roles | Done | `scrypt` password hashing, JWT Bearer auth, signup locks `role: "fan"` |
| M2 | Sequenced Live Feed & Scorecard | Done | Monotonic `seq`, legal-ball overs, CRR/RRR, batting/bowling/extras/FoW |
| M3 | Real-Time WS Hub + Reconnect Replay | Done | Native `ws`, `<1s` 50-client fan-out verified, buffered replay-before-live |
| M4 | Over Predictions & Leaderboard | Done | Locks on 1st ball, 1 per fan per over, `+10`/`+3` scoring |
| M5 | Fan Chat (Rate Limit + Moderation) | Done | 5 msgs / 10s sliding window (`429`), rule + LLM moderation (`422`) |
| M6a | Non-Blocking AI Ball Commentary | Done | Ball fans out immediately; commentary runs async & patches via WS |
| M6b | Grounded "Ask the Match" | Done | DB facts + scope guard + post-LLM numeric verification guardrail |
| M7 | Mobile-First Responsive UI & A11y | Done | ARIA live regions, tablists, loading/empty/error states |
| G1 | Redis Pub/Sub Multi-Instance Scaling | Done | `ioredis` pub/sub in `pubsub.ts` + `docker-compose.yml` 2-instance setup |
| G2 | AI Innings Summary (3 Highlights) | Done | Generated & broadcast when each innings ends |
| Bonus | Wicket Push Notifications | Done | Service Worker + VAPID Web Push endpoints |
| Bonus | Offline PWA Scorecard | Done | `manifest.webmanifest`, `sw.js` cache + `localStorage` scorecard snapshot |
| Bonus | Voice "Ask the Match" | Done | Web Speech API mic input + optional SpeechSynthesis read-aloud |

---

## AI Usage Log
- **Architecture & Scaffolding**: Used AI coding assistance to plan the dual SQLite/Postgres repository pattern, WebSocket replay buffer state machine, and React Tailwind components.
- **Verification**: All cricket engine edge cases (wides, no-balls, strike rotation, bucket scoring) and the 50-client WebSocket contract suite were authored and verified via `vitest` and TypeScript strict checking.
