# ThreatCaddy Architecture

ThreatCaddy consists of a local-first browser app, optional Chrome/Firefox extension, optional Team Server, and Agent Bridge integrations.

---

## 1. System Overview

ThreatCaddy is a local-first, team-capable threat intelligence workbench. Local investigation features work offline after the necessary assets are available, or from the standalone HTML file. Optional remote features require their configured services; a shared team server enables collaboration.

### Component Roles

| Component | Technology | Purpose |
|---|---|---|
| **Browser Client** | React, Vite, TypeScript, Dexie.js, PWA | Investigation workspace -- notes, tasks, timelines, IOCs, whiteboards, chat |
| **IndexedDB** | Dexie.js, versioned migrations | Local investigation storage; optional server-backed features have separate persistence. |
| **Encryption Middleware** | Web Crypto API (AES-256-GCM) | Transparent field-level encryption at rest in IndexedDB |
| **Browser Extension** | Chrome/Firefox MV3 | Web clipping and explicitly approved API proxy/URL fetching |
| **Team Server** | Hono framework, Node.js | REST API, WebSocket server, bot runtime, admin panel |
| **PostgreSQL** | Drizzle ORM | Shared data store for team mode |
| **Admin Panel** | Separate Hono app on port 3002 | Server-rendered HTML admin UI (users, bots, settings, audit) |
| **Bot Runtime** | In-process (BotManager) | Automated workflows triggered by events, schedules, webhooks |
| **Docker Sandbox** | dockerode | Isolated code execution for bots (Python, Node.js, Bash) |
| **Agent Bridge** | Chrome DevTools Protocol (CDP) | Programmatic access for AI agents to read/write investigation data |

---

## 2. Directory Layout

```
src/                    Browser application source
  components/           React components
  contexts/             React context providers
  hooks/                React hooks (data layer)
  lib/                  Business logic, tools, export/import
  types.ts              TypeScript interfaces
  types/                Additional type modules (integrations, etc.)
  workers/              Web Workers
  db.ts                 Dexie database schema

extension/              Chrome/Firefox extension source, manifests and build scripts

server/                 Team server
  src/
    routes/             API route handlers (+ admin/ sub-routes)
    middleware/          Auth, rate limiting, RBAC
    services/           Business logic services
    db/                 Drizzle schema + migrations
    ws/                 WebSocket handler
    bots/               Bot runtime + sandbox

agents/                 External agent integrations
  claude-code/          Claude Code skill + CDP daemon
  claude-desktop/       Claude Desktop MCP integration
  codex/                OpenAI Codex integration

docs/                   Documentation
```

---

## 3. Data Model

### 3.1 Core Entities

- **Folder (Investigation)** -- The top-level investigation container. Entities may belong to a folder or remain unfiled. Folders carry status (active, closed, archived), TLP/PAP classification, and closure resolution metadata.

- **Note** -- Rich Markdown content with automatic IOC extraction, inline annotations, and cross-entity links to tasks, timeline events, and other notes.

- **Task** -- Kanban-style work items with three columns (todo, in-progress, done). Supports priority levels (none, low, medium, high), inline checklists, and assignees.

- **TimelineEvent** -- Temporal records tagged with MITRE ATT&CK tactics, incident response phases, confidence levels, geographic context (latitude/longitude), and threat actor attribution.

- **StandaloneIOC** -- Indicators of Compromise spanning 13 types: ipv4, ipv6, domain, url, email, md5, sha1, sha256, cve, mitre-attack, yara-rule, sigma-rule, and file-path. Each IOC tracks status, enrichment data, and typed relationships to other IOCs.

- **Whiteboard** -- Excalidraw-based visual collaboration canvas for diagramming attack flows and relationships.

- **ChatThread** -- LLM conversation threads with tool-use support, enabling AI-assisted analysis within investigations.

- **Identity** -- A person, organization, system or account in one investigation (custom types are allowed). It holds other names, labelled details (some marked private), connections to other identities in the same investigation with a phrase such as "works at" or "reports to", a status (compromised, contained, suspicious, cleared), a classification and a contact flag. Other entities never store identity IDs: timeline actors and assets, note mentions and IOC values are matched to identities by text when shown (`src/lib/identity-match.ts`), so no existing table, backup field or server column changed. Private details are masked in the UI, never sent to AI, and left out of the Identities CSV export unless chosen.

### 3.2 Entity Relationships

All entities support cross-linking through `linkedNoteIds`, `linkedTaskIds`, and `linkedTimelineEventIds` arrays. IOCs use typed relationships with the following link types: resolves-to, downloads, communicates-with, drops, hosts, attributed-to, exploits, uses-technique, detected-by, alerts-on, and related-to.

### 3.3 Client-Side Storage (IndexedDB via Dexie)

The migration definitions in `src/db.ts` are authoritative. Tables include notes, tasks, folders, tags, timelineEvents, timelines, whiteboards, activityLog, standaloneIOCs, chatThreads, evidenceItems, identities, templates, integrations, and internal sync, migration and clip-receipt records. The portable backup registry explicitly distinguishes supported portable content from runtime/internal state.

### 3.4 Server-Side Storage (PostgreSQL via Drizzle ORM)

The server's append-only migration history lives in `server/src/db/migrations/`. It includes synchronized entities and server-specific tables such as users, sessions, investigation_members, server_settings, allowed_emails, bot_configs, bot_runs, admin_users, activity_log, posts, reactions, notifications, files, saved_searches, integration_templates, and backups. Not every local runtime table is synchronized.

Drizzle ORM with the `postgres.js` driver manages the connection pool (max 20 connections). The schema is defined in TypeScript with type-safe queries. Migration files live in `server/src/db/migrations/`.

### 3.5 Entity Relationship Summary

- Users have sessions, investigation memberships, files, backups, and bot configs.
- Folders contain notes, tasks, timeline events, whiteboards, standalone IOCs, evidence items, identities, chat threads, and posts.
- Folders have investigation members that bind users to specific roles.
- Timelines contain timeline events.
- Bot configs have bot runs.
- Posts have reactions, replies (self-referential), and trigger notifications.

---

## 4. Sync Protocol

Local investigation work is stored in IndexedDB; a team server is optional. Team sync uses optimistic concurrency with exact version checks. Remote collaboration, provider calls and other configured network features still require their services to be reachable.

### 4.1 Push

The client sends bounded batches from `_syncQueue` to `POST /api/sync/push`. A request supplies the server history `generation` and up to 500 changes, with no repeated table/entity pair. Each change contains `table`, `entityId`, `op` (`put` or `delete`), a data object for puts, and a `clientVersion` baseline for existing rows. The server checks the current account, investigation scope and version under the same transaction as the write and ordered change log. Each result is accepted, rejected or a conflict; broadcasts follow commit.

### 4.2 Pull

Current clients use `GET /api/sync/pull?cursor=…&generation=…`. Cursors are decimal strings, not JavaScript numbers or timestamps. Each page returns flat entity changes, the next cursor, generation, `hasMore` and `serverTimestamp`. Authorization and the page watermark are read from one consistent database snapshot. A requested folder narrows the results; `metadataOnly=true` omits selected heavy fields, not all sensitive content. Deleted or moved-out entities can be represented by minimal tombstones.

Clients list the tables they read (`tables=…`), and the server sends only those. A client that lists none (2.0.4 and earlier) gets only the ten tables it knows, because it stops a pull at an unknown table. Pages report the tables the server syncs. A client holds changes to any other table on the device and says so, and skips a table the server lists but the client does not know. When its saved cursor predates a table it now syncs, it fetches that table's history once from the start (`tables=` naming only that table) and keeps its saved cursor; it does so only after the server has accepted the saved cursor and history.

A changed history generation or a cursor ahead of the server returns `409 SYNC_CURSOR_RESET` with `resetRequired: true`. The client pauses for explicit recovery rather than silently resetting its cursor. The legacy `since` request remains available, but returns a full currently visible resync, not a timestamp-based incremental page.

### 4.3 Snapshot

`GET /api/sync/snapshot/:folderId` returns a currently authorized investigation as a map of tables to rows, limited to the `tables` the client lists, as for pull. A snapshot is not a portable backup or permission to overwrite pending local work. Current client recovery also checks workspace identity and history generation; see [server sync recovery](../server/docs/sync-recovery.md).

The server's change log keeps every revision of every synced record, and history rotation does not compact it. A field removed from a record, including a private identity detail, can therefore still reach a member who joins later, or any device that pulls from the start, through an earlier revision. Members of the investigation at the time already received it.

### 4.4 Conflict Resolution

Updates use compare-and-swap, not last-writer-wins: an existing entity's `clientVersion` must equal its current server version. An accepted write advances that version; a stale or missing baseline returns the current server row as a conflict. Two exceptions are accepted whatever the baseline: a change that would leave the row as it is (deleting a row already deleted, or a put equal to the stored row) is accepted as `unchanged`, with no write, revision, event or activity entry; and an item's delete sent in the same batch as its investigation's delete completes that deletion. A new put accepts an absent or zero baseline. Choosing "mine" retries against the reviewed version, so another intervening server edit can conflict again. Choosing "theirs" applies the reviewed server state with local pending-work checks.

Server-managed fields (id, createdBy, updatedBy, version, createdAt, updatedAt, deletedAt) are stripped from client payloads and never trusted from the client. Delete operations use soft-delete (setting `deletedAt` and bumping the version) so other clients discover deletions on their next pull.

### 4.5 Offline Support

Dexie DBCore middleware captures eligible local writes in `_syncQueue` in the same transaction as the entity change. A queue failure aborts the entity write. Capture requires a durable server/account binding and continues while signed out; transport separately requires that exact active identity. Local-only investigations and unfiled scoped entities are excluded. When local encryption is enabled, the outbox's content payload is covered by the encryption middleware too.

Committed writes wake the sync engine, with periodic retries as a safety net. Pull, push and acknowledgement handling fence the workspace/session generation and preserve queued local work. Existing workspaces with potentially incomplete historical capture pause before remote application or transmission. Reconciliation requires a verified encrypted archive, reads current rows instead of replaying stale queued bodies, retains recorded deletes and blocks ambiguous missing put targets. It cannot reconstruct deletions that were never recorded. Clip-delivery receipts are local import metadata, not sync history. See [backup and recovery](backup-recovery.md).

### 4.6 Authorization on Push

- All public pushes require a current active admin or analyst account and valid data/version baselines. Global tables (tags, timelines) do not require investigation membership, but do not bypass those checks.
- Folder-scoped writes require current editor access to live source and destination investigations. The exception is an item's delete in an investigation that is deleted (in the same batch, or earlier when the item's version matches): it is accepted, and restoring the investigation does not bring that item back. Ordinary folder deletion and restoration require an eligible owner; a separate confirmed admin purge is a physical deletion, not device erasure.
- New folders auto-create an owner membership for the creating user.
- Folders marked `localOnly` (and their scoped entities) are excluded from capture. This setting does not erase copies previously shared with other devices or exported.

---

## 5. Security Model

### 5.1 Authentication

**Access tokens** are JWTs signed with EdDSA (Ed25519) and carry a 15-minute TTL. Claims include sub, email, role, and displayName.

**Refresh tokens** are session-based, generated with nanoid(32), and stored in PostgreSQL. The server tracks token families to detect reuse (a signal of token theft). Both TTL (default 24 hours) and maximum sessions per user are configurable. On refresh, the old session is deleted and a new one is created.

**Admin tokens** use a separate HMAC-SHA256 JWT issued on a dedicated admin port (default 3002). They have a 1-hour TTL with an audience claim of `admin-panel`, signed with a random 32-byte key regenerated on each server startup. This intentionally invalidates all admin sessions on restart. Signing out of the admin panel revokes all of that administrator's tokens on the server.

**Passwords** are hashed with Argon2id. Failed logins are counted in memory per scope (user or admin login), account and client address; all IPv6 addresses in one /64 count as one address. Five failures within 15 minutes lock that address out of that account for 15 minutes; this per-address lock never applies to an address without failures. After 5 failed sign-ins for one account from any addresses, counted until 15 minutes pass without one, the server checks at most one password every 3 minutes for that account from addresses that have not signed in to it, and answers their other attempts with 429 and a `Retry-After` of at most 180 seconds; each further failing address of that kind is locked after its first failure. This holds an attacker with many addresses to about the five checks per account every 15 minutes that 2.0.0 allowed. The server remembers in memory the last 10 addresses (IPv6 by /64) that signed in to each account, for 30 days after their last sign-in or until it restarts; they are exempt from this per-account limit and keep the five-failure limit. The admin login rejects usernames no administrator can have without counting them. The client address is the socket peer, or the forwarded address when the peer is a trusted proxy (`TRUST_PROXY`, `TRUSTED_PROXY_IPS`); if all clients arrive from one untrusted proxy address, the lock applies to the account as a whole. Known limitation: while an attacker keeps the per-account limit engaged from several addresses, a legitimate user signing in from an address that has not signed in to the account before, or from any address after a server restart (which forgets known addresses), can be refused with 429 until the attempts stop. Persisting known devices across restarts is planned.

**Registration modes**: Invite-only (default, requiring an email in the `allowed_emails` table) or open registration.

### 5.2 Authorization

Two separate RBAC systems enforce access control:

**Server roles** (on the users table):
- admin -- Full server access, can create bots.
- analyst -- Standard access, can read bots.
- viewer -- Read-only server access. Viewers cannot post to the feed, edit or pin posts, or store server backups; they can react to posts and remove their own posts and backups.

**Investigation roles** (on the investigation_members table):
- owner -- Full control, can manage members.
- editor -- Can create and modify entities.
- viewer -- Can read entities.

Access check hierarchy: viewer (0) < editor (1) < owner (2). Server roles are enforced via `requireRole` middleware. Investigation membership is enforced via `requireMembership` middleware.

Bot accounts use `@threatcaddy.internal` email addresses and are blocked from interactive login.

### 5.3 Client-Side Encryption

Covered content fields in IndexedDB can be encrypted at rest using AES-256-GCM. This is field-level protection, not whole-profile encryption: record identifiers, indexing metadata and configuration outside the encryption registry remain readable. The key hierarchy:

1. **Master key** -- Random AES-256-GCM key generated once. Passphrase-wrapped and recovery-wrapped copies, with their salts, are stored in workspace-scoped localStorage metadata.
2. **Wrapping key** -- Derived from user passphrase via PBKDF2 (600,000 iterations, SHA-256).
3. **Session key** -- Unwrapped master key used in memory. Depending on the chosen session duration, raw key bytes may also be cached in workspace-scoped sessionStorage for refreshes (never for the every-load option; for the timed options it lasts the selected 1, 8 or 24 hours from unlock, and a warning two minutes before the deadline lets the user re-enter the passphrase to extend it). Browser session restoration can preserve sessionStorage; explicit locking clears the cache. This is not protection from scripts running in the unlocked app or from a compromised browser profile.
4. **Recovery phrase** -- 24-word BIP39-style phrase (192 bits of entropy) for passphrase recovery.

Each encrypted field gets its own random 96-bit IV. The encryption middleware is installed as a Dexie DBCore middleware, transparently encrypting on mutate (add/put) and decrypting on get/getMany/query and cursor reads. It uses `Dexie.waitFor()` to keep IDB transactions alive during async Web Crypto operations.

The field registry in [`src/lib/encryptionMiddleware.ts`](../src/lib/encryptionMiddleware.ts) is authoritative. It covers content in notes, tasks, evidence, timelines, IOCs, whiteboards (including embedded files), chat and agent records, templates, checkpoints, integration records and queued sync payloads. Operational metadata remains plaintext by design. Enable/disable and unlock-time coverage upgrades complete before normal app access; this does not encrypt historical exports, server copies or arbitrary browser storage.

### 5.4 Security Headers

All responses include:
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- Strict-Transport-Security: max-age=31536000; includeSubDomains
- X-DNS-Prefetch-Control: off
- Referrer-Policy: strict-origin-when-cross-origin
- Content-Security-Policy: default-src 'none'; frame-ancestors 'none' (API server) or nonce-based (admin panel)

### 5.5 Rate Limiting

In-memory sliding window rate limiting, keyed by IP address. Limits are configurable per endpoint.

### 5.6 AI Routing and Tool Approval

**Routing.** `resolveRoute` (`src/lib/llm-router.ts`) picks the route for chat, agent cycles, meetings and the supervisor, and the Settings → AI "Where AI data goes" section describes the same result. A local model with an endpoint is called directly; chat titles and conversation summaries (`generateChatTitle`, `summarizeConversation` in `src/lib/chat-utils.ts`) still go to it through the extension. Browser Extension and Team Server modes use only that route. Auto uses the team server when the workspace has a signed-in session (a server URL alone is not one), otherwise the extension. With no route, nothing is sent. The team server's operator can read the prompts, investigation content and tool results that go through it.

**Tool calls.** Investigation content can carry instructions aimed at the model, so a call is judged by where it reaches, not by why the model made it. `classifyToolCall` (`src/lib/tool-reach.ts`) records whether a call writes, makes an outbound request (web fetch, vendor lookups, skills, SIEM or ticket calls), reaches another investigation, changes agents, or was taken from reply text. `decideToolCall` turns that into run, ask or deny for each surface: chat in Act, YOLO or Plan mode, agents, the supervisor and the agent bridge. Decision sites use it to show a chat approval card or queue an agent proposal; `dispatchTool` runs it again for every call, and runs a call that needs a person only with a single-use `HumanApproval` bound to that call's name, input and investigation. Only the chat card handler (`ChatView.tsx`) and the agent panel's approval of a queued action (`agent-action-approval.ts`) mint one (an import-boundary test enforces this). For agents, the investigation's saved auto-approve settings are a ceiling on each agent's own settings (`resolveEffectivePolicy`), and `buildAgentToolset` remains the single list of tools an agent is offered and may run.

**Identities.** The five identity tools (`src/lib/llm-tools-identities.ts`) never return, search or confirm a private detail: whether a new detail is private depends on its label alone, and replies do not depend on private values. They read ids exactly as `tool-reach` does, so the reach rules above apply. An agent's identity write always needs approval (`shouldAutoApprove`) and is never part of "Approve all" (`agent-action-approval.ts`); observer agents get a name-only search; the agent bridge and the supervisor do not have the tools.

**Local-only investigations** are not listed, searched or read by AI calls made from an investigation that can sync, meaning any investigation that is not local-only, whether or not a team server is bound yet (`isShareableFolder` in `src/lib/ai-scope.ts`). A home with no local folder row, such as a team investigation viewed without syncing it (remote mode) or an evicted folder, counts as able to sync. CaddyAI's list and search results (`list_investigations`, `search_across_investigations`) report how many investigations were left out; the bridge's `investigations()` does not. Before an investigation that holds AI-written content stops being local-only, the investigation details panel asks for confirmation (`hasAiWrittenContent` in `src/lib/ai-content.ts`, a best-effort check).

---

## 6. WebSocket Protocol

Real-time collaboration is powered by WebSocket connections between the client and team server.

**Authentication**: The first message on a new connection must contain a valid JWT (5-second timeout to authenticate).

**Message types**:
- auth -- JWT authentication on connect. Server responds with auth-ok or error. auth-ok carries a connectionId, which the app names in its pushes so that the user's other devices are told of a change and the pushing one is not.
- subscribe / unsubscribe -- Join or leave folder channels (verified against investigation_members).
- presence-update -- Report the view the user has open in a subscribed investigation. The app sends it once the subscription holds and every 15 seconds while the page is visible, with the view's name only; the server broadcasts presence to the investigation's subscribers and forgets a user after 30 seconds.
- entity-change-preview -- Optimistic relay from sender to other subscribers (verified for editor access).
- entity-change -- Server-authoritative entity changes broadcast after sync push acceptance. An identity change is announced without its record (`data`) or title: subscribers include clients that never receive identities, and clients pull the record instead.
- ping / pong -- Keep-alive (25-second interval).
- access-revoked -- Sent when a user is removed from an investigation.
- error -- Sent on malformed messages or unauthorized actions.

**Rate limits**:
- 30 messages per second per connection.
- 50 messages per second per user (across all connections).
- Maximum 10 connections per user.
- Maximum 64KB per message; the server ignores longer messages, and closes the connection (code 1009) on a message over 1 MiB without reading it.
- An upgrade request that has not become a WebSocket within 10 seconds is closed.

Entity-change messages are wake-up hints: `applyRemoteChange()` requests the normal generation-checked sync cycle instead of applying the WebSocket payload directly. Current access is rechecked before scoped delivery; a subscription is not a permanent authorization grant.

---

## 7. Export and Import Formats

ThreatCaddy supports multiple interchange formats for interoperability with other threat intelligence tools.

| Format | Direction | Description |
|---|---|---|
| JSON | Import/Export | Portable backup of 20 supported entity tables, or single-investigation export; operational sync/receipt stores and credentials are not a raw database dump |
| CSV | Import/Export | IOC export with configurable column selection; identities export from the Identities view (private details only when chosen) and import through Data Import |
| STIX 2.1 | Import/Export | Full bundle with Indicator SDOs, Vulnerability SDOs, Relationship SROs, and TLP markings using official OASIS UUIDs |
| MISP | Import/Export | Event-level export and import with attribute type mapping |
| Markdown | Import/Export | Individual note export; import from Markdown files via file picker (`Ctrl+O`), drag-and-drop, or PWA file handler |
| HTML Report | Export | Print-friendly, styled investigation report |

Export formats respect TLP classification levels, redacting or omitting data as appropriate.

---

## 8. Agent Bridge (CDP Integration)

The Agent Bridge exposes a `window.threatcaddy` API surface that AI agents can interact with through the Chrome DevTools Protocol.

### 8.1 Capabilities

The bridge is off unless **Agent bridge** is turned on under Settings → AI → Where AI data goes. The setting stays on the device and is not part of backups. The bridge works only in the investigation selected in ThreatCaddy; `setFolderId` throws. It provides 33 tools, listed in [`agents/claude-code/SKILL.md`](../agents/claude-code/SKILL.md):

- **Search and Read** (10 tools) -- Query and retrieve data in the selected investigation.
- **Create and Update** (11 tools) -- Mutate notes, tasks, IOCs, timeline events, and other entities.
- **Analysis** (3 tools) -- IOC extraction, graph analysis and a local prompt-injection check.
- **Knowledge and Alerts** (3 tools) -- Investigation knowledge base and alert notes.
- **Note Folders** (4 tools) -- Create, delete, list and move into note folders.
- **Status** (2 tools) -- List configured integrations (without running them) and deployed agents.

Web fetch, enrichment, SIEM, ticket, skill, cross-investigation and agent-lifecycle tools are not offered, and the dispatcher's bridge surface refuses any call that would reach the network, another investigation or agent configuration. The bridge, like agents and the supervisor, cannot update or review an escalated task or add links from it. `exec` copies its input once as plain JSON before the call is checked, and refuses input that cannot be copied, so a getter or proxy cannot change the call between the check and the run. `investigations()` lists the id, name and status of every investigation; while an investigation that can sync is selected, it leaves out local-only ones. The bridge reports version 1.2.0; from that version `investigations()` needs the nonce.

### 8.2 Security

`exec` and `investigations` calls must present the nonce the bridge generates at startup. The nonce is published on `window.__tcNonce` for the CDP daemon, so any script on the page can read it; it is not an authentication boundary. The limits are the bridge switch, the selected investigation and the bridge surface of the decision table (section 5.6). While the bridge is on, reads and writes inside the selected investigation run without further approval. The workspace must be unlocked.

### 8.3 Architecture

A persistent Node.js daemon holds the CDP session via a Unix domain socket. This eliminates Chrome's debugging confirmation popup and provides a stable connection for long-running agent workflows. All tool calls are audit-logged to the IndexedDB activityLog table.

---

## 9. Bot System

Bots extend ThreatCaddy with automated workflows for enrichment, monitoring, and correlation.

### 9.1 Bot Types

| Type | Purpose |
|---|---|
| enrichment | Enrich IOCs with external threat intel (VirusTotal, AbuseIPDB, etc.) |
| feed | Ingest threat intel feeds |
| monitor | Watch for specific conditions and alert |
| triage | Auto-classify and prioritize |
| report | Generate reports |
| correlation | Find relationships across investigations |
| ai-agent | LLM-powered autonomous agent with tool calling |
| integration | Legacy records retained; server runtime unavailable |
| custom | User-defined logic |

The legacy server integration runner and server-side AgentCaddy handoff are unavailable; their saved records/history are retained, not silently executed. Bot projections expose `runtimeAvailable` / `unavailableReason`, and enabling an unavailable runtime is rejected. The separate, explicitly invoked client integration engine remains supported; see [integration platform](integration-platform.md).

### 9.2 Trigger Types

| Trigger | Mechanism | Details |
|---|---|---|
| Event | In-process event bus (BotEventBus) | Fires on entity.created, entity.updated, entity.deleted, investigation.created/closed/archived, post.created, member.added/removed, webhook.received. Event filters narrow triggers to specific tables, folder IDs, or IOC types. |
| Schedule | Cron expressions via croner library | Any valid cron expression |
| Webhook | POST /api/bots/:id/webhook | Authenticated via HMAC-SHA256 signature or raw secret comparison (both use timing-safe equality) |
| Manual | POST /api/bots/:id/trigger | Admin-initiated on-demand execution |

### 9.3 Capability Model

Bots are granted explicit capabilities that gate what operations they can perform:

| Capability | Grants |
|---|---|
| read_entities | Search, list, read notes/tasks/IOCs/timeline events (never identities) |
| create_entities | Create notes, tasks, IOCs, timeline events |
| update_entities | Update existing entities |
| post_to_feed | Post to CaddyShack social feed |
| notify_users | Send notifications to users |
| call_external_apis | Make outbound HTTP requests (domain-restricted) |
| cross_investigation | Search/read across multiple investigations |
| execute_remote | SSH commands, SOAR playbook triggers |
| run_code | Execute code in sandboxed Docker containers |

### 9.4 Execution Model

**Concurrency**: Maximum 10 concurrent bot runs (configurable). Excess runs queue up in FIFO order (max 50 queue size). Overflows are dropped.

**Rate limiting**: Token-bucket algorithm per bot with hourly and daily buckets. Default: 100/hour, 1000/day (configurable per bot).

**Timeout**: Default 5 minutes (configurable). AbortController cancels in-flight operations on timeout.

**Circuit breaker**: After 5 consecutive errors or timeouts, the bot is auto-disabled and the bot owner is notified.

**Event chain depth limit**: Events emitted by bot actions carry a depth counter. Chains are terminated at depth 3 to prevent infinite mutual bot loops. Each bot in the chain is tracked via `originBotIds` to prevent amplification (bot A cannot re-trigger itself through bot B). A single event can trigger at most 10 bots (breadth limit).

### 9.5 Sandboxing

Code execution for bots runs in ephemeral Docker containers with strict isolation:

| Control | Setting |
|---|---|
| Network | Completely disabled (NetworkMode: 'none') |
| Filesystem | Read-only root, tmpfs workspace (50MB), tmpfs /tmp (10MB) |
| Capabilities | All Linux capabilities dropped |
| Privilege escalation | Blocked (no-new-privileges) |
| User | nobody (UID 65534) |
| PID limit | 64 (prevents fork bombs) |
| Memory | 128MB hard limit, no swap |
| CPU | 0.5 CPU |
| Timeout | Configurable, default 30s, max 120s |
| Output | 1MB max per stream (stdout/stderr) |
| Cleanup | AutoRemove: true |

Supported languages: Python 3.12, Node.js 22, Bash (Alpine).

These controls confine the sandboxed code, not the server that starts it. The server needs a Docker API, and Docker API access is root on that Docker host: mounting the host's Docker socket into the API container turns any compromise of the Node process into host root, and a socket proxy that permits container creation does not change that. Prefer a dedicated sandbox daemon reached through `DOCKER_HOST`; see [Docker Socket Security](deployment.md#46-docker-socket-security-bot-sandbox).

### 9.6 SSRF Protection for Bot HTTP Requests

Bots making outbound HTTP requests are subject to:
- Domain allowlist (configured per bot, empty means blocked).
- Pre-flight DNS resolution with private IP check (blocks 127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, link-local, loopback, CGNAT, etc.).
- HTTPS/HTTP only (no other protocols).
- Redirect following disabled.
- 30-second timeout per request.

### 9.7 Bot Secret Storage

Bot API keys and secrets are encrypted at rest in the database using AES-256-GCM with 12-byte IV and 16-byte auth tag. The encryption key is derived via scrypt from the `BOT_MASTER_KEY` environment variable. Fields with names ending in secret, password, token, apikey, api_key, auth_key, private_key, or encryption_key are auto-detected as secrets. API responses show redacted placeholders.

---

## 10. Key Design Decisions

### Local-First with Optional Server Sync

Investigation data is stored in IndexedDB first. The server is optional: users can run the hosted web app or standalone HTML without a team server. When a server is connected, the sync engine handles bidirectional change propagation. Client-side encryption protects covered fields in the local database at rest, but middleware decrypts those fields before the sync engine reads them. Team sync sends readable entity values, not end-to-end encrypted envelopes. Trust and secure the team server and its backups independently; use HTTPS for transport. Local-only folders can be excluded from sync. Offline copies, exports and historical server records have separate retention lifecycles.

### Separate Admin Panel on a Different Port

The admin panel runs as a separate Hono app on port 3002 with its own CORS policy (same-origin only), its own JWT signing key, and its own user table. This allows the admin panel to be firewalled separately (e.g., only accessible from a management network) and keeps admin sessions independent from user sessions.

### In-Memory JWT Admin Signing Key

The admin JWT signing key is a random 32-byte value generated at startup and never persisted. All admin sessions are invalidated on server restart -- this is intentional. No key rotation mechanism is needed because a restart achieves it.

### EdDSA (Ed25519) for User JWT Signing

User JWTs are signed with EdDSA using Ed25519 key pairs. This provides smaller keys and signatures than RSA with fast signing and verification. Keys are configured via environment variables in PEM format.

### Drizzle ORM over Prisma/Knex

Drizzle ORM with the postgres.js driver provides a SQL-like TypeScript API that maps closely to actual SQL. It is lightweight with no binary engine dependency (unlike Prisma's Rust engine). Schema is defined in TypeScript with type-safe queries.

### Startup, Offline Installation and Performance Checks

Hosted builds preserve the natural dynamic-import graph. Whiteboard, graph and map engines are deferred; event maps load only when coordinates are displayed. `build/startup-budget.ts` checks the complete static entry dependency graph, raw/gzip JavaScript and CSS budgets, and the service worker's per-chunk precache limit. It fails builds if a heavy feature becomes eager. Its test metadata stays in ignored `node_modules/.cache/threatcaddy/`, not the published site. Browser tests then open the actual lazy features and check persistence and rendering.

The PWA still precaches its packaged module graph and fonts, including CJK subsets, for offline use. This background download is larger than foreground startup. The app observes the existing worker's installation state without changing registration, requesting persistence, clearing caches or reloading unsaved work. It shows a notice only when the analyst should act: while a slow first install runs, or, dismissibly, when an install failed or the browser cannot keep the app offline. Settings → General → Offline use states the current status, and Settings → Data notes that offline use is not a backup. An installed worker indicates that a matching worker has activated, not an integrity check, a guarantee of the newest release, or a backup. Browsers can evict storage; remote services still need connectivity. The self-contained standalone edition shows none of this.

After a hosted update, the new worker takes control at once (`skipWaiting`, `clientsClaim`) and removes the old build's cached chunks, but an open tab keeps running the build it loaded until it reloads. `public/chunk-reload-guard.js` reloads the page once, with a cache-busting query, on an unhandled chunk-load error. A lazily loaded view whose chunk fails to load is caught by `ErrorBoundary` instead. It does the same cache-busting reload and shares the guard's `sessionStorage` key, so the two cannot loop: the guard's boot claim (`1`, released 8 seconds after the page loads) blocks it, and the boundary claims `view:<entry module script src>`, which blocks only the build that set it. Each build therefore reloads at most once, and a later update in the same tab can still reload. Offline, it reloads only when a service worker controls the page. It shows its error panel if the load fails again, if it cannot reload, or if the page is still open 3 seconds after the reload (a "Leave site?" prompt answered with Stay). The guard does not reload a build that already made a view reload, so a chunk failure outside every boundary in that build leaves a blank page until a manual reload. The reload ends any CaddyAI stream or agent cycle running in the tab. Nothing forces an open tab to reload when an update arrives.

For reproducible local lab measurements, build the hosted app and run `node scripts/measure-startup.mjs --dir dist --out /tmp/threatcaddy-startup.json`. It uses disposable Chromium contexts, a gzip loopback server, cold and HTTP-cache-warm visits, and a fixed throttled mobile profile. Service workers are blocked in this measurement to isolate foreground startup. These synthetic results are not real-user percentiles or field INP. Real installed/offline behavior has separate browser acceptance tests.

IOC extraction uses an exact-input/options cache with eight LRU entries and a total two-million UTF-16-code-unit retention budget. Results returned to callers are copied; oversized inputs still extract normally but bypass caching. The budget is a retained-string bound, not an exact heap-byte measurement.

---

## 11. Data Pruning and Cleanup

A cleanup service runs on startup and every 6 hours to enforce retention policies:

| Data | Default Retention | Configurable |
|---|---|---|
| Notifications | 90 days | Yes (server setting) |
| Audit log entries | 365 days | Yes (server setting) |
| Soft-deleted entities (tombstones) | 90 days | No (the `tombstone_retention_days` server setting is read, but no admin screen or API sets it) |
| Sync history (`sync_changes`), including purged investigations | Not pruned | No |
| Orphaned investigation memberships | Immediate | No |
| Bot run history | 90 days | No |
| Expired sessions | Immediate (hourly cleanup) | No |
