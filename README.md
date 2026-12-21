# Krikbuzz Live — Real-Time Cricket Match Centre with AI

> **Every Ball. Every Moment. Every Fan.**

A production-quality, mobile-first real-time cricket match centre built for the **AccioJob India AI Open Round 2**.
Delivers sub-second ball-by-ball updates to concurrent fans over native WebSockets, guarantees zero-missed-ball reconnection replay (`?since=<seq>`), supports live over predictions + leaderboard, rate-limited & AI-moderated fan chat, data-grounded **Ask Krikbuzz AI** (with voice input), non-blocking Gemini 2.5 Flash ball commentary, innings summaries, protected Admin operations dashboard, and offline PWA + wicket push notifications.

---

## Technology Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide Icons, PWA Service Worker + Web Push + Web Speech API
- **Backend**: Node.js 22+, Express 5, TypeScript, native `ws` WebSockets, Zod validation
- **Database**: PostgreSQL (`pg`) in production / built-in `node:sqlite` for zero-config local development
- **Realtime Scaling**: Redis Pub/Sub (`ioredis`) with seamless in-memory fallback
- **AI**: Google Gemini (`gemini-2.5-flash`) with Groq/OpenRouter support + deterministic grounded fallbacks
- **Testing**: Vitest unit & contract integration tests + 50-client WebSocket load-test harness

---

## Installation & Running Locally

### 1. Setup
```bash
cp .env.example .env
npm install
```
Optional: add `GEMINI_API_KEY` (or `GROQ_API_KEY` / `OPENROUTER_API_KEY`), `DATABASE_URL` (PostgreSQL), and `REDIS_URL` in `.env`. Without external keys, the server runs out of the box using local SQLite and deterministic grounded AI fallbacks.

### 2. Development Mode
```bash
npm run dev
```
- API & WebSocket hub: `http://localhost:3000`
- React Vite client: `http://localhost:5173`

### 3. Production Build & Start
```bash
npm run build
npm start
```
Serves the compiled React PWA (`dist/client/`) and `/api/*` + `/ws` from one Express + WebSocket server on `PORT` (default `3000`).

### 4. Testing & Load Test
```bash
npm run typecheck
npm test
npm run loadtest
```
- `npm test`: Runs unit tests ([engine.test.ts](./server/tests/engine.test.ts)) and contract integration tests ([contract.test.ts](./server/tests/contract.test.ts)).
- `npm run loadtest`: Spawns 50 simultaneous WebSocket clients, broadcasts live deliveries, and measures average/max fan-out latency, missing sequences, and duplicates.

---

## Environment Variables (`.env.example`)
See [`.env.example`](./.env.example):
- `PORT`: HTTP & WS port (default `3000`)
- `JWT_SECRET`: Secret key for signing Bearer JWTs
- `DATABASE_URL`: PostgreSQL connection string (leave empty for local SQLite `data/krikbuzz.db`)
- `REDIS_URL`: Redis URL for multi-instance WebSocket pub/sub (`G1`)
- `GEMINI_API_KEY` / `GEMINI_MODEL`: Google Gemini key & model (default `gemini-2.5-flash`)
- `GROQ_API_KEY` / `OPENROUTER_API_KEY`: Alternative LLM providers
- `SIM_INTERVAL_MS`: Always-live `demo` match interval (default `2500`, `<= 3000`)
- `SIM_OVERS_PER_INNINGS`: Overs per innings for `demo` match (default `6`)
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: Web Push keys (auto-generated if omitted)

---

## Test Logins
| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| **Admin** | `admin@krikbuzz.live` | `Admin@1234` | All fan features + `/admin` dashboard + `POST /api/matches/:id/simulate` |
| **Fan** | `fan@krikbuzz.live` | `Fan@1234` | Over predictions, fan chat, Ask Krikbuzz AI, profile, wicket alerts |

> Public `POST /api/auth/signup` always enforces `role: "fan"` on the server regardless of client payload.

---

## API & WebSocket Documentation
- `GET /api/health` → `{ "status": "ok", "pubsub": "...", "aiProvider": "...", "wsClients": 0 }`
- `POST /api/auth/signup` `{ email, password, name }` → `201 { "token", "user" }`
- `POST /api/auth/login` `{ email, password }` → `200 { "token", "user" }`
- `GET /api/auth/me` (Bearer) → `{ "user": {...} }`
- `GET /api/matches` → `{ "matches": [...] }`
- `GET /api/matches/:id` → Full `MatchState` (with partnerships, last-over summary, batting/bowling cards) + `summaries`
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }` (all balls with `seq > since` ascending)
- `WS /ws?matchId=<id>&since=<seq>` → Buffered replay (`seq > since` ascending) followed by live `{ "type": "ball", "seq": ... }` events
- `POST /api/matches/:id/predictions` (Bearer) `{ innings, over, bucket }` (`"0-5" | "6-10" | "11+"`) → `201` (or `409` if locked/duplicate)
- `GET /api/matches/:id/predictions/me` (Bearer) → `{ "predictions": [...] }`
- `GET /api/matches/:id/leaderboard` → `{ "leaderboard": [...] }`
- `GET /api/matches/:id/chat` → `{ "messages": [...] }`
- `POST /api/matches/:id/chat` (Bearer) `{ text }` → `201` (`429` >5 msgs/10s; `422` if moderated/spam)
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer": "...", "grounded": true, "provider": "..." }`
- `POST /api/matches/:id/simulate` (Admin Bearer) `{ action, outcome }` → `201` / `200` (`403` for fans)
- `GET /api/admin/stats` (Admin Bearer) → Match, simulator, WebSocket, prediction & moderation telemetry

---

## Deployment Instructions
1. **Single-Container / Render / Railway / Fly.io**:
   - Deploy using the included [`Dockerfile`](./Dockerfile) (exposes port `3000`).
   - Attach a managed PostgreSQL database (`DATABASE_URL`), optional Redis (`REDIS_URL`), `JWT_SECRET`, and `GEMINI_API_KEY`.
2. **Multi-Instance Scaling (`G1`)**:
   - Run [`docker-compose.yml`](./docker-compose.yml) (`app-1`, `app-2`, `redis`) — `app-1` runs the simulator while `app-2` sets `DISABLE_SIMULATOR=true` and both fan out balls across Redis Pub/Sub.

---

## Feature Completion Status
| Req | Feature | Status |
| --- | --- | --- |
| M1 | Auth & Server-Enforced Roles + Login/Signup/Profile/Admin pages | Complete |
| M2 | Sequenced Balls, Legal-Ball Overs, CRR/RRR, Partnerships, Extras | Complete |
| M3 | Native WebSocket Hub + Buffered Replay + Redis Pub/Sub | Complete |
| M4 | Over Predictions, Locking, Duplicate Guard, `+10`/`+3` Scoring, Leaderboard | Complete |
| M5 | Real-Time Fan Chat, 5/10s Rate Limit (`429`), AI + Spam Moderation (`422`) | Complete |
| M6a | Non-Blocking Gemini Ball Commentary + Deterministic Fallback | Complete |
| M6b | Grounded "Ask Krikbuzz AI" + Scope Refusal + Numeric Guardrail | Complete |
| M7 | Dark Mobile-First Responsive UI, Accessibility, Error/Empty/404 States | Complete |
| G1 | Multi-Instance Redis Pub/Sub Scaling (`REDIS_URL` + `docker-compose.yml`) | Complete |
| G2 | AI Innings Summary with 3 Highlights | Complete |
| Bonus | Wicket Push Notifications, Offline PWA Scorecard, Voice Ask Krikbuzz AI | Complete |

---

## AI Usage Log
- **Engineering Workflow**: Used AI coding assistance for planning the dual SQLite/PostgreSQL adapter, WebSocket watermark/buffer replay design, React Tailwind UI views, and documentation structure.
- **Verification**: All scoring logic, API contracts, 50-client WebSocket latency, persistence across restarts, and Gemini AI integration were executed and verified directly via Vitest, the standalone load-test script, and live browser testing.
