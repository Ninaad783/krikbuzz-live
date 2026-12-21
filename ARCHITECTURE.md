# Krikbuzz Live — Architecture & Engineering Trade-offs

## System Architecture

```mermaid
flowchart LR
  subgraph Clients["Mobile & Web PWA Clients"]
    UI["React + Vite PWA\n(Offline Cache + Service Worker)"]
    Voice["Web Speech API\n(Voice Ask)"]
  end

  subgraph Edge["Node.js + Express + ws Instances"]
    API1["Instance 1\nREST + /ws Hub"]
    API2["Instance 2 (G1)\nREST + /ws Hub"]
    SIM["Always-Live Ball Simulator\n(id=demo, <=2.5s loop)"]
    AI["Async AI Pipeline\n(Commentary, Moderation, Ask, Summary)"]
  end

  subgraph Infra["Persistence & Pub/Sub"]
    DB[("SQLite / PostgreSQL\nusers, matches, balls, predictions, chat")]
    REDIS[("Redis Pub/Sub\n(krikbuzz:match:*)")]
  end

  UI <-->|"HTTPS REST + WS /ws?matchId=demo&since=seq"| API1
  UI <-->|"HTTPS REST + WS /ws?matchId=demo&since=seq"| API2
  SIM -->|"1. Atomic INSERT seq + score predictions"| DB
  SIM -->|"2. Immediate Publish (non-blocking)"| REDIS
  SIM -.->|"3. Async commentary & summary"| AI
  AI -->|"Update ball + publish commentary"| REDIS
  REDIS -->|"Fan-out to all instances"| API1
  REDIS -->|"Fan-out to all instances"| API2
  API1 <--> DB
  API2 <--> DB
```

---

## Data Model

1. **`users`**: `id`, `email` (UNIQUE), `name`, `password_hash` (`scrypt` salt:hash), `role` (`'fan' | 'admin'`), `created_at`.
2. **`matches`**: `id` (`'demo'`), `title`, `venue`, `format`, `overs_per_innings`, `status`, `current_cycle` (increments seamlessly on demo loop), `team_a_json`, `team_b_json`.
3. **`balls`**: `id`, `match_id`, `cycle`, `seq` (UNIQUE `(match_id, seq)` strictly monotonic across cycles), `innings`, `over_num`, `ball_in_over`, `legal_ball_count`, `batter`, `non_striker`, `bowler`, `runs`, `batter_runs`, `extra_runs`, `extra_type`, `is_legal`, `is_wicket`, `wicket_type`, `dismissed_player`, `shot`, `commentary`.
4. **`predictions`**: `id`, `match_id`, `cycle`, `user_id`, `user_name`, `innings`, `over_num`, `bucket` (`0-5 | 6-10 | 11+`), `status` (`pending | scored`), `actual_runs`, `actual_bucket`, `points_awarded` (`10`, `3`, or `0`). Unique constraint `(match_id, cycle, user_id, innings, over_num)`.
5. **`chat_messages`**: `id`, `match_id`, `user_id`, `user_name`, `user_role`, `text`, `created_at`.
6. **`innings_summaries`**: `id`, `match_id`, `cycle`, `innings`, `batting_team`, `runs`, `wickets`, `overs`, `summary_text`, `highlights_json` (3 highlights).
7. **`push_subscriptions`**: `id`, `endpoint` (UNIQUE), `keys_json`, `user_id`, `match_id`.

---

## Key Walkthrough Deep-Dives

### 1. How a Reconnecting Fan Gets Missed Balls (Without Gaps or Duplicates)
Every delivery for a match receives a strictly monotonically increasing integer `seq` inside a database transaction (`UNIQUE(match_id, seq)`). Even when the `demo` match completes 2 innings and loops into a new `cycle`, `seq` keeps increasing monotonically so client cursors never go backwards.

When a WebSocket client reconnects to `/ws?matchId=demo&since=<lastSeq>`:
1. `WsHub` immediately marks the client state `replaying = true` and sets `lastSentSeq = since`.
2. Any live balls published on Redis/PubSub while the database query runs are pushed into `client.buffer` instead of being sent directly to the socket.
3. `WsHub` queries `SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC` and streams every missed ball in exact `seq` order.
4. Once DB replay finishes, `WsHub` drains `client.buffer`, skipping any event with `seq <= client.lastSentSeq` (eliminating duplicates at the replay/live boundary), and flips `replaying = false`.
5. Future live deliveries check `event.seq > client.lastSentSeq` before sending.

### 2. How We Prevent the AI from Inventing Stats ("Ask the Match")
LLMs cannot be trusted to count balls or compute strike rates from raw text. Our pipeline in `server/src/ai/ask.ts` enforces **4 layers of grounding**:
1. **Deterministic Aggregation First**: `buildGroundedFacts()` computes exact totals, run rates, top batters, top bowlers, over-by-over splits, extras, and fall of wickets from the stored `balls` rows in code.
2. **Pre-LLM Scope Guard**: Questions asking for external facts (weather, salaries, career stats, future predictions) are refused before any LLM call.
3. **Strict JSON-Only Context**: The LLM receives only the computed `MATCH_DATA` JSON with explicit refusal instructions.
4. **Post-Generation Numeric Verification**: `hasUngroundedNumbers()` extracts every numeric token from the LLM's reply and verifies it exists in `MATCH_DATA` (or standard cricket constants `0,1,2,3,4,6,10`). If an ungrounded number is detected, the LLM response is discarded and a 100% deterministic grounded answer is returned.

Similarly, live ball commentary (`M6a`) runs completely **asynchronously** after the ball is already persisted and broadcast over WebSockets, so slow LLM API calls or outages can never block the `< 1s` ball feed.

### 3. What Breaks First at 100,000 Concurrent Fans (and How We Scale It)
At 100,000 concurrent fans watching the same match:
1. **Single Node Event Loop & Outbound Socket Serialization**: Serializing JSON and calling `ws.send()` 100,000 times inside one process saturates a single CPU core and triggers GC pauses > 1s.
   - **Fix**: Pre-serialize each `ball` JSON string **once** per broadcast (already done in `serializeBallMessage`), and horizontally scale stateless `/ws` gateway pods behind an L7 load balancer using Redis Pub/Sub (`G1`, already wired via `REDIS_URL`). At 100k+, move pub/sub fan-out to **Redis Sharded Pub/Sub / NATS** and terminate TLS at Envoy/Nginx.
2. **Database Read Storm on Reconnect ("Thundering Herd")**: If a cell tower blips and 20,000 fans reconnect at once with `?since=N`, 20,000 concurrent `SELECT * FROM balls WHERE seq > N` queries + `GET /api/matches/demo` scorecard recomputations will crush the primary DB.
   - **Fix**: Cache the latest `MatchState` snapshot and a ring-buffer of the last ~200 balls in **Redis** (`ZRANGEBYSCORE` on `seq`), serving 99% of short reconnects and scoreboard reads from memory with 0 DB hits. Use Postgres read replicas for deeper history.
3. **Leaderboard `GROUP BY` Scans**: Running `SUM(points_awarded) GROUP BY user_id` across millions of prediction rows on every over slows down reads.
   - **Fix**: Maintain an incremental **Redis Sorted Set (`ZINCRBY`)** or materialized `user_match_scores` table updated when an over is scored (`O(log N)` leaderboard queries).
4. **LLM Rate Limits on Chat Moderation**: 100k fans sending chat bursts will exceed external LLM RPM quotas.
   - **Fix**: Keep the fast deterministic regex/profanity filter in front (`<1ms`), apply per-user + global token buckets, and batch/async-queue LLM checks only for borderline messages.

---

## Trade-offs Made
- **Dual SQLite (`node:sqlite`) + PostgreSQL (`pg`) Adapter**: Zero-setup local development and deterministic in-memory testing while remaining cloud-ready for Postgres deployments (`DATABASE_URL`).
- **6-Over Format for `demo` Match**: Lets evaluators experience live over locks, prediction scoring, G2 AI innings summaries, and match-cycle looping within ~3 minutes instead of waiting 3 hours for a full T20.
- **Native `ws` over Socket.IO**: Directly satisfies the `WS /ws?matchId=<id>&since=<seq>` contract with minimal framing overhead and clean compatibility with standard WebSocket clients.
