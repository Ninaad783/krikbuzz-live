# Krikbuzz Live — System Architecture & Design

## 1. System Architecture Diagram

```mermaid
flowchart LR
  subgraph Clients["Web & Mobile PWA Clients"]
    UI["React 19 + Vite PWA\n(/, /matches, /login, /signup, /profile, /admin)"]
    SW["Service Worker\n(Offline Cache + Wicket Push)"]
    Voice["Web Speech API\n(Voice Ask Krikbuzz AI)"]
  end

  subgraph Edge["Node.js + Express + ws Cluster"]
    API1["Instance 1\nREST API + /ws Hub"]
    API2["Instance 2 (G1)\nREST API + /ws Hub"]
    SIM["Always-Live Simulator\n(id='demo', <=2.5s loop)"]
    AI["Async AI Pipeline\n(Gemini 2.5 Flash + Grounding)"]
  end

  subgraph Data["Persistence & Pub/Sub"]
    DB[("PostgreSQL / SQLite\nusers, matches, innings, balls,\nai_commentary, predictions,\nleaderboard_scores, chat_messages")]
    REDIS[("Redis Pub/Sub\n(krikbuzz:match:*)")]
  end

  UI <-->|"HTTPS + WS /ws?matchId=demo&since=seq"| API1
  UI <-->|"HTTPS + WS /ws?matchId=demo&since=seq"| API2
  SW -.-> UI
  Voice -.-> UI
  SIM -->|"1. Atomic TX: INSERT ball(seq) + update innings + score predictions"| DB
  SIM -->|"2. Immediate Publish (non-blocking)"| REDIS
  SIM -.->|"3. Async commentary & summary"| AI
  AI -->|"Persist ai_commentary + publish"| REDIS
  REDIS -->|"Fan-out to all instances"| API1
  REDIS -->|"Fan-out to all instances"| API2
  API1 <--> DB
  API2 <--> DB
```

---

## 2. Database ER Diagram (Normalized Schema)

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : places
  USERS ||--o{ LEADERBOARD_SCORES : earns
  USERS ||--o{ CHAT_MESSAGES : sends
  MATCHES ||--o{ INNINGS : has
  MATCHES ||--o{ BALLS : records
  MATCHES ||--o{ PREDICTIONS : accepts
  MATCHES ||--o{ LEADERBOARD_SCORES : ranks
  MATCHES ||--o{ CHAT_MESSAGES : hosts
  MATCHES ||--o{ INNINGS_SUMMARIES : summarizes
  BALLS ||--o| AI_COMMENTARY : narrated_by

  USERS {
    text id PK
    text email UK
    text name
    text password_hash
    text role
    text created_at
  }
  MATCHES {
    text id PK
    text title
    text venue
    text format
    int overs_per_innings
    text status
    int current_cycle
  }
  INNINGS {
    text id PK
    text match_id FK
    int cycle
    int innings_num
    int runs
    int wickets
    int legal_balls
    int completed
  }
  BALLS {
    text id PK
    text match_id FK
    int cycle
    int seq UK
    int innings
    int over_num
    int ball_in_over
    int legal_ball_count
    int runs
    text extra_type
    int is_legal
    int is_wicket
    text commentary
  }
  AI_COMMENTARY {
    text ball_id PK
    text match_id FK
    int seq
    text provider
    text text
  }
  PREDICTIONS {
    text id PK
    text match_id FK
    int cycle
    text user_id FK
    int innings
    int over_num
    text bucket
    text status
    int points_awarded
  }
  LEADERBOARD_SCORES {
    text match_id PK
    text user_id PK
    int points
    int exact_hits
    int close_hits
  }
  CHAT_MESSAGES {
    text id PK
    text match_id FK
    text user_id FK
    text text
    text created_at
  }
```

---

## 3. WebSocket Reconnection & Replay Strategy

```mermaid
sequenceDiagram
  participant C as Reconnecting Client
  participant WS as WsHub (/ws?matchId=demo&since=10)
  participant DB as PostgreSQL / SQLite
  participant PS as Redis / PubSub Bus

  C->>WS: Connect (?since=10)
  Note over WS: 1. Register client in clientsByMatch<br/>2. Set replaying=true, lastSentSeq=10
  PS-->>WS: Live ball seq=12 arrives during DB query
  Note over WS: Buffer seq=12 in client.buffer
  WS->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 10 ORDER BY seq ASC
  DB-->>WS: Returns balls [11, 12]
  WS->>C: Send seq=11, seq=12 (lastSentSeq=12)
  Note over WS: 3. Drain client.buffer:<br/>Skip seq=12 (12 <= lastSentSeq) -> zero duplicates!
  Note over WS: 4. Set replaying=false
  PS-->>WS: Live ball seq=13 arrives
  WS->>C: Send seq=13
```

Because `clientsByMatch` registration and `replaying = true` happen **before** the asynchronous DB replay starts, no live ball emitted during the query can be dropped, and `lastSentSeq` prevents any overlap between DB replay and the live buffer from creating duplicates. Monotonic `seq` continues increasing across `demo` match loop cycles so client cursors never regress.

---

## 4. Prediction Scoring & Locking Logic
- **Locking**: An over `(innings, over)` locks the instant its first delivery (`ball 1`) is persisted, or if `innings < currentInnings` / `matchComplete`.
- **Uniqueness**: Enforced by `UNIQUE (match_id, cycle, user_id, innings, over_num)` and server pre-check (`HTTP 409`).
- **Scoring**: Inside the same DB transaction that completes the 6th legal ball (or ends the innings), all pending predictions for that over are scored against actual over runs (`0–5`, `6–10`, `11+`):
  - Exact bucket match = **10 points**
  - Adjacent bucket (`|idx_pred - idx_actual| == 1`) = **3 points**
  - Far bucket = **0 points**
  - Materialized `leaderboard_scores` is updated atomically in the same transaction.

---

## 5. AI Grounding, Commentary & Moderation Strategies
- **Non-Blocking Commentary (`M6a`)**: `MatchSimulator` commits the ball and publishes it to WebSockets immediately (`<20ms`). An async worker with an in-flight `ballId` deduplication `Set` requests a single line from Gemini `gemini-2.5-flash` (`thinkingBudget: 0`, `3.5s` timeout) using only that ball's JSON, falling back to deterministic cricket templates on error/outage.
- **Ask Krikbuzz AI (`M6b`)**:
  1. `buildGroundedFacts()` computes exact batting, bowling, partnership, last-over, extras, and run-rate numbers from stored `balls` rows.
  2. Out-of-scope questions (weather, careers, future winners) are refused before hitting the LLM.
  3. Gemini receives only the `MATCH_DATA` JSON with strict no-extrapolation rules.
  4. `hasUngroundedNumbers()` verifies every number in the LLM output against numeric values present in `MATCH_DATA`; if any ungrounded number appears, it falls back to deterministic SQL/code-derived answers.
- **Chat Moderation (`M5`)**: Sliding-window rate limit (`5` messages per `10s` -> `429`), 15s duplicate spam check (`422`), deterministic regex/leetspeak profanity filter (`422`), followed by Gemini classification (`422`) before persistence or WebSocket broadcast.

---

## 6. Redis Scaling & 100,000-Fan Bottleneck Analysis

### Multi-Instance Scaling (`G1`)
Each backend node subscribes to `krikbuzz:match:*` via `ioredis` (`REDIS_URL`). The primary simulator node persists the ball and publishes once to Redis; all connected WebSocket nodes fan out the event to their local sockets.

### What Breaks First at 100,000 Concurrent Fans
1. **Single-Process Event Loop & Outbound WebSocket Fan-Out**: Calling `ws.send()` 100,000 times inside one Node process saturates one CPU core and elevates tail latency past 1s.
   - *Solution*: Pre-serialize each ball JSON frame once (already implemented), horizontally scale stateless `/ws` gateway pods behind an L7 load balancer with Redis Sharded Pub/Sub or NATS, and terminate TLS at Envoy/Nginx.
2. **Reconnect "Thundering Herd" on the Database**: If 25,000 mobile users drop and reconnect simultaneously with `?since=N`, 25,000 concurrent DB queries for balls + full match state recomputations saturate DB connections.
   - *Solution*: Cache the computed `MatchState` snapshot and a rolling ring-buffer of the last ~200 balls in Redis (`ZRANGEBYSCORE` on `seq`), serving reconnects from memory with read replicas for deeper history.
3. **Leaderboard Aggregation Scans**: Already mitigated via the materialized `leaderboard_scores` table; at 100k+ fans, move real-time ranking to a **Redis Sorted Set (`ZINCRBY` / `ZREVRANGE`)**.
4. **External LLM Rate Limits**: At 100k fans, chat bursts exceed LLM RPM limits. Keep the `<1ms` deterministic profanity/spam filter in front and apply token-bucket queuing for LLM checks.
