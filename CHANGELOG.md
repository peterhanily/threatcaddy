# Changelog

## Unreleased

## v2.1.3 — 2026-12-07

Security fixes for the team server and its image, and the changes made since 2.1.2. Upgrade every team server: on 2.1.2 and earlier, one request from a client that could reach the API port could stop the server. No database migrations and no stored data format changes; the extension stays at 1.1.5. See the [release notes](docs/releases/v2.1.3.md).

- **Team server: WebSocket connections.** A connection that asked to upgrade to a WebSocket and then failed could stop the server, because nothing handled its errors until the WebSocket was open. Every upgrade connection now handles its errors, and one that has not become a WebSocket within 10 seconds is closed. The server also read a WebSocket message of up to 100 MiB, even before sign-in, and only then ignored anything over 64 KB; a message over 1 MiB now closes the connection without being read.
- **Security updates.** The team server image moves to ws 8.23.1 (GHSA-37g9-w4hg-h9qr: a WebSocket client, even before signing in, could make the server queue pong replies without limit) and cross-spawn 7.1.2 (three advisories that affect Windows only), and it now upgrades Alpine's busybox (CVE-2026-140044) and OpenSSL (CVE-2026-107494, CVE-2026-124709). The app moves to DOMPurify 3.5.0 (GHSA-hrxw-jjj6-2g2j); ThreatCaddy never used the affected `SAFE_FOR_TEMPLATES` option. The standalone build removes the hosted chunk-reload guard by its exact tag and fails if the tag is missing or repeated (CodeQL). The build tools move to terser 5.51.4 (GHSA-6jpm-p5cq-9q44) and, for TypeScript ESLint, minimatch 11.0.10 (GHSA-3924-r96c-gp9w). From 1 December the cross-spawn and ws advisories had made CI's dependency audits fail, and the Alpine ones its server image scan, so nothing could be published.
- **Fewer sync conflicts.** When two people change different fields of one record (one sets a task's priority, the other its status), the team server now keeps both instead of asking the second person to choose. It compares both with the revision they edited, writes only the fields the later change touched, and the app takes in the merged record at once. These still conflict as before: a change by both to the same field; a change by either to what or where the record is (its investigation, trash or archive state, an indicator's type or value, an identity's type or name, an event's times); investigations themselves and evidence; a change whose starting revision the server no longer holds; and a record whose earlier merge the app has not finished taking in (it was edited again meanwhile, or the answer never arrived). Tabs of one browser now send their changes one at a time; a browser without Web Locks asks for no merge. Needs this version on the server and in the app; older apps get the conflict as before.
- **Overview.** Opening an investigation now lands on an Overview instead of Notes: its status, classification and dates, open tasks with overdue ones first, the newest timeline events, the people, organizations, systems and accounts involved, indicators by type, and the evidence and report drafts on file. Each block opens its view, an empty investigation offers the first steps, and screenshare mode hides the same items it hides elsewhere. It uses only what the investigation already holds; nothing new is stored.
- **Agents remember their last cycles.** An agent started each cycle knowing only how many actions its earlier cycles ran and proposed. It is now told what it did in its last three cycles, and what became of each proposal you decided since: approved and what the result was, failed, or rejected (no reason is recorded for a rejection yet). The record is rebuilt each cycle from the agent's own history, is capped at 2,000 characters and is given to the model as data, not instructions; a change to an identity appears only as its tool name and your decision. A cycle may now take ten model turns instead of six, and an agent is no longer told to produce output every cycle: when nothing needs doing it says so in one sentence and stops. `pnpm eval:agents` is a new opt-in command for developers that scores agent cycles against the sample investigation (`docs/agent-evals.md`); it calls a model only when you give it an API key.
- **Dependencies.** Routine minor and patch updates for the app and the team server, and `pnpm/action-setup` 6.1.1 in CI. `i18next-http-backend` moves to 4.0.10, a security release (GHSA-qh2f-jh77-hfwf), and the build's reviewed pin moves with it. The server's Vitest stays on the version the app uses.
- **CI:** the WebKit whiteboard drag test draws again, at most three times, when the browser loses the drag, and no longer depends on how many of the last pointer moves arrive. It failed three unrelated runs on 25 November.
- **Current Claude models.** The model list adds Claude Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5, names the older entries by their versions, and prices them at list price (Opus 4.6 was shown at three times its price). These models think before they answer, which left a gap in the answer the extension and the server returned; the app and the server now skip it. The default model is unchanged (Claude Sonnet 4.6) until the extension asks for longer answers, because thinking counts against its fixed answer limit. The team server lists `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5` and `claude-sonnet-4-6`; one id it listed before did not exist.
- **Agents: a write is not repeated after a crash.** The cycle id in an agent's idempotency key was the cycle's start time, which a re-run after a crash did not have. It is now written down at the start of a cycle and cleared at its end, so a cycle cut off and run again within an hour replays a write it had already made.
- **Local models called directly.** A local model with an endpoint is called with structured tool definitions, but its prompt told it to write tool calls as `<tool_call>` text, which only the extension reads; a model that obeyed did nothing. That instruction is now given only when the request goes through the extension.
- **Tour.** The tour adds Evidence, Identities and Products, its text is translated, and an empty workspace offers "Take a quick tour" until the tour has been taken.
- **Team server: the sync change log is compacted.** Every change wrote a full copy of its record to `sync_changes`, and nothing removed any. The daily cleanup now removes a revision 90 days after a later revision of the same record in the same investigation replaced it. What a client needs is kept: the newest revision of each record, each move between investigations, and the last revision a record had in an investigation it left. Set `sync_history_retention_days` in `server_settings` to change the period; `0` keeps every revision.

## v2.1.2 — 2026-11-25

- **Presence.** In a shared investigation the header shows who else has it open and which view they are on. The app sends the view's name only, once the server holds the subscription and every 15 seconds while the page is visible; the server keeps it in memory and forgets a person after 30 seconds. Nothing is sent for a local-only investigation, and the indicator is hidden while screensharing. No earlier version sent presence, so the indicator was always empty. The app says when you leave an investigation; a server older than this version forgets you after 30 seconds instead. Presence is kept per person, so with two devices in one investigation the others see the view reported last. A teammate still on 2.1.1 sees one list for all their shared investigations, themselves included, because that version does not tell investigations apart.
- **Your own other devices.** A change you make reaches your other signed-in devices within about two seconds instead of with their next 30-second pull. The server gives each WebSocket connection an id at sign-in, the app names it in a push, and the server then skips only that connection. Needs 2.1.2 on the server and on the device that makes the change; with an older server or client, your other devices wait for the pull as before. The receiving device waits 1.5 seconds before it syncs, so that a second tab of the same browser, which shares the outgoing queue, does not send the same rows again.
- **CI:** the Pages publish job names its artifact per attempt and pauses before deploying, so a re-run no longer finds two artifacts and a first run no longer misses the one just uploaded. The post-publication check waits until every published file is served with its exact bytes, and asks again, twice at most, when the host answers 5xx for a static file; the status and bytes of the answer it uses are still checked.

## v2.1.1 — 2026-11-25

- **Live team updates.** The app now subscribes to its shared investigations on the team server's WebSocket, so a teammate's change arrives within about a second instead of with the next 30-second pull. No released version sent the subscription, so the server's change announcements reached no app. The subscriptions are sent again after a reconnect, and only for investigations the server holds. Presence is unchanged.

## v2.1.0 — 2026-11-25

Identities: a place to record the people, organizations, systems and accounts in an investigation, linked to the timeline, notes, IOCs, the graph, reports, Products and AI. The local database moves to version 35 (a new `identities` table; no existing table changes) and the team server adds migration `0025_identities`. A backup that contains identities can only be restored by a version that has them, and there is no downgrade.

### Identities

- **Identities view.** One investigation or all of them: an A–Z list with search and type, contact and status filters, profiles with details, a status (compromised, contained, suspicious, cleared; contained means it was compromised and is now contained), a classification shown on the profile and changed in Edit, a contact flag, connections that read correctly from both sides, organization pages with their people, and org charts (ten levels deep; open a person to see who reports to them further down). Add and Edit use a form; merge and delete ask first. Trashed identities appear in Trash and can be restored. Identities count on the investigation cards, the Dashboard has a "Compromised identities" tile, the Activity log has an identity filter, global search finds identities, and the sample investigations include some. Statuses are named in words in the list, a search says how many identities it leaves, a private detail's Show is one toggle, and names written left to right keep their order in a right-to-left interface.
- **Private details.** Details labelled as phone numbers, street addresses, personal email, birth dates, passport or national ID numbers and similar start out private. The rule reads labels as words, so common form and spreadsheet headers in English and the main European languages are recognised (`MobilePhone`, `home_phone`, "Street address", `Telefonnummer`, "Fecha de nacimiento"), while mailbox, network and attacker addresses (email, IP, C2) stay public. Special categories (health, ethnicity, nationality, religion, sexuality, union membership, criminal record and the like) and payment card numbers start private too; a bank account starts public, since it is often the indicator in a fraud case. The Data Import preview has a Private choice for each detail column, and any detail can be made private or public later. Private details are masked until you choose Show, never shown while screensharing, left out of the CSV export unless you tick them, never matched or linked, and never sent to AI. They are encrypted at rest when local encryption is on. Backups and investigation exports are full copies and include them. Deleting an identity for good (or its investigation, or a chat thread) also deletes the copies kept to undo AI changes. They sync with the investigation like other content, and the team server keeps earlier revisions of every synced record, so a removed private detail can still reach a member who pulls the history.
- **Linking.** A timeline event's Actor and Assets show as chips that open the identity they name; the Actor field suggests threat actors and identities as separate groups. Typing `@` in a note suggests identities, and `@Name` mentions become links in the preview. IOCs whose value is an identity's detail show a "Belongs to" column. A name that is not yet an identity shows as a dashed chip that can add it, link it to an existing identity as another name, or ignore it on this device. Each profile lists the events, notes and IOCs that name it and can start a note about it; in a very large investigation it says when not every note was searched. Names are matched in any case and as whole words. Turkish ı and i are read as one letter (so IŞIK is Işık, and Yildiz is Yıldız), and German ß as ss. Whole words are also found in Chinese, Japanese and Thai text written without spaces, before a Korean particle or job title, and for two-character Chinese, Japanese or Korean names; `@` mentions also follow Chinese and Japanese punctuation. A name that differs only by accents (or Hebrew and Arabic vowel points) is offered as "looks like"; the vowel signs of Indic scripts and Thai are part of a name. "Not yet in Identities" offers the names on the timeline (Actor and Assets), in IOC attribution and in email IOCs that match no identity. A name found as an Actor or an attribution is first guessed as an organization, and can be tracked as a threat actor instead (it is added to Settings › Intel › Attribution Actors and no longer offered); while the parody sample is loaded, its adversary is treated as one without changing Settings. The Dashboard's compromised identities tile opens the list of every investigation's identities, filtered to them.
- **Import, export, graph, reports and Products.** Data Import reads identities from CSV or JSON: a name already in the investigation is filled in and never duplicated, organizations are created when missing, and a row whose name matches two identities is refused. Types, statuses, connections and yes or no are read in English or the interface language, and the preview lists any value it will not read. "Works at" and "belongs to" connect only to an organization, as everywhere else. The Identities view exports CSV that is safe to open in a spreadsheet. Importing that file back keeps names, other names, types, status, contact, organization, public details, connections, tags and classification. It leaves out what the export did: archived identities, and private details unless they were chosen. A public detail whose label reads as private ("Phone") is marked "(public)" so it stays public, and an identity's own level, else its investigation's, else the default, is written in the Classification column (read back into the same investigation, an inherited level stays inherited). Tags read back (one a line; a comma or semicolon also separates them) are added to those an identity has (the import also tags what it creates "data-import"). Beyond 200 detail labels, the rest share "More details" columns as "label: value" lines. The entity graph shows identities and their connections, with a Focus layout centred on the selected node; above 300 identities their nodes start hidden. The MITRE report and heatmap group by identity, IOC statistics' Top Actor uses the matched identity, and Products has an "Affected people and systems" source.

### CaddyAI and AgentCaddy

- Five new tools (63 in all): `search_identities`, `read_identity`, `create_identity`, `update_identity` and `connect_identities`. In chat, `@identity:` mentions an identity and answers link to the identities they name.
- Private details never reach a model: not in results, not through search, and not through what a write replies. Whether a new detail is private depends on its label alone. Identity tool results are kept to a bounded size: `read_identity` pages long lists. Chat gives the model at most 50,000 characters of any tool result, while showing the whole one.
- An agent's identity change always waits for a person's approval, whatever the investigation's policy, and "Approve all" leaves it for individual review. Timeline Builder can change identities; IOC Enricher, Hypothesis Writer, Reporter and Network Forensics can search and read them; Legal Counsel, Compliance Officer and Communications Lead see only names, types and statuses. The agent bridge and the supervisor do not have the tools. An approval card names the identity a change is for and says what it changes.
- Approval cards for `update_note`, `update_task` and `update_ioc` name the item and say what changes, a cleared value included; a refused write returns the tool's own message to the model.

### Team sync and compatibility

- Identities sync with an investigation through a team server that supports them. The server lists the tables it syncs and sends each client only the tables it asks for, so ThreatCaddy 2.0.4 and earlier keep syncing normally on an updated server and never receive identities. A client on an older server keeps its identities on the device and the sync status says so.
- A pull now skips a table the client does not know instead of stopping, so the next new table will not break newer clients.
- Server bots never receive identity events and cannot read or write identities.
- In a team that still has 2.0.4 clients, archiving or unarchiving an investigation in 2.0.4 does not change its identities. To bring them back, unarchive the investigation in this version (archive it first if 2.0.4 already unarchived it).
- A portable backup with no identities leaves the table out, so older versions can still read it. Encrypted backups always list the table, so an encrypted backup made with this version needs this version or later to restore.
- While a team server does not sync identities, Remove Local Copy and Replace All are refused for an investigation whose identities wait on this device: update the server first.
- A change that would leave a record as it is (deleting one already deleted, or a put equal to the stored record) is accepted without a write, a revision or an event, for every table and from older clients too. The server refuses an identity record with a field of the wrong shape on its own; the rest of the batch is applied.
- Deleting an investigation no longer sends a separate delete for each of its items; an item delete sent with its investigation's delete completes it whatever its revision. An item delete for an investigation deleted earlier is a conflict when it is stale, so restoring the investigation keeps a teammate's newer item.
- A merge whose merged-away identity a teammate changed meanwhile waits on the kept identity ("Waiting to be merged"): "Mine" completes it, "Theirs" cancels what has not been sent.
- While signed in to a team server, the 30-day purge of trash waits for the session's first pull, by up to 7 days more.


## v2.0.4 — 2026-11-20

Fixes from a security review of what ThreatCaddy exposes publicly: the hosted site, the standalone file, the browser extension and the team server image. The app no longer runs inside a frame, the standalone file runs only when opened from a file, whiteboards no longer load embedded web content, and the hosted page runs only its own inline scripts. ThreatCaddy now uses no feature of a browser extension older than 1.1.3, such as the Chrome Web Store's 1.1.1, and its install links point to the GitHub release. The team server's Compose file publishes the API on host loopback only, `TRUSTED_PROXY_IPS` accepts CIDR ranges, and `/health` reports only its status and version. No database migrations and no stored data format changes. See the [upgrade and channel notes](docs/releases/v2.0.4.md). The extension is released at 1.1.5.

### Security

#### Hosted app and standalone file

- The standalone file runs only when opened from a file (`file://`). Served over http or https, for example at threatcaddy.com/threatcaddy-standalone.html, it starts nothing and reads no storage; a short notice links to the folder it was served from, which on threatcaddy.com is the hosted app. The hosted Download links and the standalone file's Update button still work.
- ThreatCaddy no longer runs inside a frame. The hosted app and the standalone file show a notice, in the browser's language and colours, with an **Open ThreatCaddy** link that opens the app in the top window. GitHub Pages cannot send a header that forbids framing, so the page checks this itself before anything else runs.
- The hosted content security policy no longer allows `'unsafe-inline'` scripts. The build adds the hashes of the page's own inline scripts, so injected inline scripts and event-handler attributes do not run, and the build fails if `'unsafe-inline'` returns. `raw.githubusercontent.com` is no longer allowed.
- The standalone file's policy now also refuses frames, plugins, form submissions and `<base>` changes, and loads no script from another site: it allows only inline scripts, `blob:` scripts and workers, `data:` workers and WebAssembly. Network connections stay open, because the file connects to the team servers, AI endpoints, integrations and cloud storage you configure. Chromium-based browsers apply this policy; Safari and other WebKit browsers ignore a policy in a file opened from disk.
- threatcaddy.com publishes `/.well-known/security.txt`, which points to GitHub private vulnerability reporting. The privacy policy says the hosted site loads no analytics and links to private reporting. The app's install description no longer says "No server. No tracking.", and Settings → About no longer says that all data is stored locally: both say that investigations are stored in the browser. Each hosted build warns from 30 days before the file's `Expires` date, without failing.

#### Whiteboards

- Whiteboards no longer load embedded web content (YouTube, X, Reddit and others). Opening a board turns each embed into a rectangle that keeps its link, which you can open from the shape, and saves the board that way, so the embed does not come back. Embeds that are pasted, dropped or added from a library are converted too, and the Web Embed tool draws a linked rectangle of the drawn size. A paste that carries an `iframe` element is still refused.

#### Integrations

- The community integration catalog is removed: it fetched an unsigned file from a GitHub repository that does not exist. ThreatCaddy no longer contacts `raw.githubusercontent.com`. Built-in integrations, team templates and importing a template from a file or pasted JSON are unchanged.

#### Browser extension

- ThreatCaddy uses no feature of an extension older than 1.1.3, such as the Chrome Web Store's 1.1.1, which has no app pairing and whose web fetch follows redirects and accepts private addresses. That covers CaddyAI chat, agents, meetings, the supervisor, chat titles and summaries, integration requests and web fetch. AI requests fail with a translated message that names 1.1.3 and the GitHub release; integrations send their requests from the page instead, as without an extension.
- Clips from an extension older than 1.1.3 are no longer imported, however many arrive. A notice that stays until dismissed says so and how to update. Store 1.1.1 marks such clips "Sent" but keeps them on its Clip Review page, so you can copy them from there.
- The help menu, the mobile sidebar, the CaddyAI connection banner and CaddyAI onboarding link the GitHub release and its install steps, and say that the Chrome Web Store version is older. With an extension older than 1.1.3 installed, AgentCaddy, the empty chat view, Settings → AI and AI route errors say that ThreatCaddy needs 1.1.3 or later and where to get it.
- When the extension stops answering a tab left open while it was updated or reloaded, AI requests and failed integration requests there ask for a page reload, in the analyst's language.
- Extension 1.1.5 no longer asks for the `tabs` permission, which browsers describe as reading your browsing history. Right-click captures read the page's address and title through `activeTab`. Its bridge capabilities are unchanged.

#### Team server

- `TRUSTED_PROXY_IPS` accepts CIDR ranges (IPv4 and IPv6) as well as exact addresses; hostnames and `/0` ranges are refused at startup. With the supplied Compose file and a proxy on the host, trust the Compose network's gateway, as the deployment guide shows, so login lockouts and rate limits apply to each client rather than to everyone behind the proxy. The first `X-Forwarded-For` header from a peer the server does not trust, or while `TRUST_PROXY` is off, logs one warning that names the peer.
- The supplied Compose file publishes the API on host loopback (`127.0.0.1:3001`) for a reverse proxy on the same host. Set `API_PUBLISH_ADDRESS` in `.env`, for example to `0.0.0.0` for every IPv4 interface, to publish it elsewhere.
- `/health` returns only `status` and `version`, with HTTP 200 or 503. It no longer reports the database and storage checks, uptime, memory or a timestamp; each new failing check is logged once as `Health check degraded`.
- Server image: the application code in `/app` is root-owned and read-only to the runtime user; of the server's own directories, only file storage (`/data/files`) is writable. The image no longer ships the `ssh2` package's test suite, which holds third-party test private keys, or npm's compile cache.
- The generated `/data/files/.admin-secret` file is deleted after the first administrator is created, and at each startup while an active administrator exists. A copy kept elsewhere, such as in an older backup, works until you rotate the secret: set `ADMIN_SECRET` and restart, or use **Change Secret**. A short `ADMIN_SECRET` still only warns, and the warning now says how to rotate it.
- The bot sandbox's default images are pinned by digest: `python:3.12.16-slim-trixie`, `node:22.23.5-alpine3.24` and `alpine:3.24.4`, replacing the unpinned `python:3.12-slim` and `node:22-alpine` and the end-of-life `alpine:3.19`. `SANDBOX_PYTHON_IMAGE`, `SANDBOX_NODE_IMAGE` and `SANDBOX_BASH_IMAGE` still override them.
- The GHCR publication also tags the first verified build of each server version with that version, for example `:2.0.4`, and never moves that tag.

### Dashboard

- The dashboard's default quick links add MacCrab.com and CaddyLabs.io after Forensicate.ai and OpenSlaw.ai. A workspace whose quick links were already edited keeps its own list; add them with **Add Link**.

### CI and release

- CI: the picomatch audit exception is removed. GitHub withdrew GHSA-fc5q-39xc-vjpf on 18 November 2026, so the audits no longer report it; the reviewed-exception check stays for future advisories.
- CI: each step that installs the test browsers' system packages from the runners' Ubuntu mirror has its own 35-minute limit, and the jobs that run one allow 50 to 60 minutes, because the mirror took up to 30 minutes on 18 November 2026.

## v2.0.3 — 2026-11-18

Hardens CaddyAI chat, AgentCaddy agents, the supervisor and the agent bridge against instructions planted in investigation content (prompt injection). Each AI tool call is decided by where it reaches: a person approves every write into another investigation and every tool call that sends data off the device, apart from built-in vendor lookups and agents' fetches from a short list of reference sites. Changes AI makes inside an investigation that syncs still sync to its members. Settings → AI says where AI data goes. Also replaces the permanent offline strip. The server code is unchanged apart from its version, with no database migrations. See the [upgrade and channel notes](docs/releases/v2.0.3.md). The extension is released at 1.1.4.

### CaddyAI chat

- CaddyAI asks before it opens any web page. The card names the site and flags sites that are not built-in reference sites, addresses long enough to carry investigation data, and sites that are IOCs in the investigation.
- CaddyAI also asks before using skills, SIEM or ticket tools, changing agents, writing into another investigation, or reading other investigations from an investigation that can sync; that card says the conversation syncs to the investigation's members, or, while no team server is connected, that it stays on this device until one is. `create_in_investigation` matches an exact investigation name only.
- Chat, agents and the agent bridge working in an investigation that can sync do not list, search or read local-only investigations; CaddyAI's list and search results say how many investigations were left out. An investigation that can sync is any that is not local-only, including a team investigation viewed without syncing it to this device.
- Turning off local-only (Cloud Sync while a team server is connected, or Keep on this device in a workspace never connected to one) now asks first when the investigation holds text AI wrote: conversations, agent or supervisor activity, notes and other items that agents, the supervisor or the agent bridge created, or changes AI made there from another investigation. The question says that this content will sync and can quote other investigations, local-only ones included; cancelling keeps the investigation local-only. The control dims and ignores clicks while the app checks.
- YOLO auto-approves only changes inside the conversation's investigation and built-in vendor lookups, and still asks for everything above. Its off position is labelled "Ask" instead of "Safe". Plan mode only reads: in an investigation, only that one; outside any investigation, any investigation except through the cross-investigation tools. It never fetches, uses skills or makes changes.
- The Act, Ask, YOLO and Plan tooltips say what still needs your approval in each mode, including in a conversation outside any investigation; in Plan mode, the Ask/YOLO tooltip says the switch applies only in Act mode.
- Approval cards queue one at a time ("1 of N") above the composer, say what each call reaches, keep the raw input under Details and flag calls taken from reply text. Enter no longer approves, Approve enables after half a second, and Escape in the card or the empty composer rejects. On short windows the card scrolls within its own area.
- A write card names the investigation the change lands in and whether it syncs to its members (while no team server is connected, that it stays on this device until one is), or says that a change outside any investigation stays on this device. In a conversation outside any investigation, that card asks "Approve a change outside any investigation?".
- An enrichment card names the IOC value and each lookup it is sent to, by the lookup's name in the analyst's language and its site. One whose IOC no enabled lookup applies to says that nothing is sent, and its title agrees.
- Chat works in the thread's own investigation, falling back to the selected one; `/fetch` files its note there, and so does **Export as note**, which used the selected investigation before.
- Skill and agent-host results in chat are capped at 50,000 characters before they reach the model or the saved conversation.
- A new conversation no longer says its messages are encrypted at rest whatever the encryption setting. It says they are saved in this browser, that a conversation in an investigation that syncs is shared with its team server, and that each request goes where Settings → AI shows.
- Chat, agent-audit and meeting messages no longer load remote images or media; exec mode and shared chat links leave images out.
- Suggestion chips written by CaddyAI no longer run slash commands or carry @-mentions. An @-mention of a trashed entity, or of a local-only one from an investigation that can sync, is left unresolved.

### AgentCaddy

- Agents can no longer deploy, stop or run agents, create in other investigations, run remote commands, or read or change other investigations' entities (apart from the comparisons of Pattern Hunter, below, and of a custom profile that lists its cross-investigation tools, such as a duplicated Pattern Hunter). Executives' spawn, define, dismiss and reflect actions wait for approval.
- Agents fetch automatically only from NVD, CVE, CWE, MITRE ATT&CK, CISA and FIRST (https, exact host), when the investigation allows fetches. Other fetches become proposals labelled "Fetch" with the destination; a proposal to visit a site that is an IOC in the investigation warns that it can alert the attacker.
- Without approval, agents run only the built-in vendor lookups (VirusTotal, AbuseIPDB, Shodan, URLhaus, ThreatFox, MalwareBazaar, GreyNoise). Team and community templates and Slack notifications need an approved proposal or a manual run. An enrichment proposal names the IOC value and every destination that approving it would contact, Slack and team templates included, or says that nothing is sent, and it updates when the IOC or the enabled lookups change. SIEM and ticket tools are offered only to profiles that list them.
- An investigation's auto-approve settings limit every deployed agent; an agent's own settings can turn an action off, never on. The agent settings show what each agent asks before doing, and a one-time notice appears when the limit changes what a deployed built-in agent runs on its own.
- Only the agent with a pending proposal or question pauses, and the banner names it; the others keep working. A manual Run also runs waiting agents without queueing a repeated proposal twice. Agents no longer halve their cycle interval (down to 60 seconds) when nearly all their actions run.
- "Approve all" runs only routine actions inside the investigation. Fetches, vendor lookups, skills, agent changes, other investigations, supervisor proposals and calls taken from reply text are left for individual review.
- Pattern Hunter compares investigations only when deployed in a local-only investigation; in one that can sync, its card says the cross-investigation tools are off there. In a workspace never connected to a team server, investigation settings show a "Keep on this device" switch.
- AI tools cannot add an agent once 8 are active in the investigation, counting agents added in the panel, or add a profile that is already active, also when approvals run at the same time. Deploying an agent from chat no longer saves agent settings for the investigation; 2.0.2 saved them, with creates on and changes off, when none were saved.
- Dismissing an agent rejects its pending proposals. A proposal from an agent no longer deployed in its investigation (dismissed, or removed in the panel) fails when approved on its own, and Approve all leaves it for review. An agent dismissed while its cycle runs stops after the call in progress: it runs no further tool, queues nothing and sends no further model request.
- An approved dismissal records a dated lesson in the dismissed agent's soul, without the reason or evidence, so the dismissal's text does not reach that agent's prompts in other investigations; the reason and evidence stay in the dismissal note in that investigation.
- Notes (including alert notes and note folders), tasks, IOCs and timeline events created by agents, the supervisor or the agent bridge record their creator on this device and carry an `ai-generated` tag that syncs. Entities created in chat stay attributed to the analyst, without the tag. Reports from `generate_report` carry the tag even when made in chat, and meeting minutes always carry it.
- The supervisor keeps its findings in a local-only "CaddyAgent Supervisor" investigation and never adopts one of that name that can sync. It writes notes and tasks only in that local-only investigation: approving one that 2.0.2's supervisor queued in its older investigation that can sync, or one waiting in an investigation later set to sync, fails with a reason and runs nothing. It asks before writing into other investigations and before any write taken from reply text, cannot reach the network or change agents, and shows an error toast when it cannot run.
- A supervisor proposal filed in another investigation carries a fixed note instead of the supervisor's reasoning, which stays in the CaddyAgent Supervisor investigation. The proposal's own input, such as IOC notes it proposes, can still quote other investigations; it is shown on the proposal's card and kept with the proposal on this device and in backups. An export of another investigation shows the fixed note for older supervisor proposals too, and keeps the input and result text only of supervisor proposals that were carried out: it leaves them out of pending, rejected and failed ones. `list_agent_activity` no longer returns supervisor proposals or server history.
- The Investigations hub's Supervisor Briefing and the AgentCaddy dashboard show the local-only supervisor investigation; an older or a teammate's "CaddyAgent Supervisor" investigation that can sync is listed as an ordinary investigation. The briefing card is translated, and so are the dashboard's active-agent count, with each language's plural forms, its pending count, its auto badge and its getting-started steps, which now count 18 built-in profiles instead of 17. The dashboard's Supervisor section says how many of the supervisor's proposals wait for approval in its own investigation, counted in the dashboard's pending total, and its Review button opens that investigation; the supervisor's proposals in other investigations wait in those investigations' agent panels. A new supervisor investigation appears in the investigations list without a reload.
- Agents, the supervisor and the agent bridge cannot update or review an escalated task, or add links from it; approving a proposal that tries says the task was escalated to a human, and nothing runs. A link from another item to an escalated task changes only that item.
- Approving a proposal that 2.0.3 no longer allows, for example one queued by 2.0.2, marks it failed and runs nothing; a failed action shows its error as plain text rather than JSON. The reason is in the analyst's language when it is one of these: a server proposal, a deleted or archived investigation, a removed agent or profile, a tool the agent can no longer use, a skill or input that changed, another investigation, a target that is gone, moved or not in the investigation, a read-only restriction, an escalated task, or a supervisor note or task in an investigation that can sync. Answers from agent hosts, local skills and SIEMs are stored as they came, and other errors, such as "IOC not found or deleted", stay in English. Approving an agent's question acknowledges it.
- An expanded agent proposal no longer hides part of its input without saying so.
- Agent actions read back from a team server are kept as history only and cannot be approved here; one still pending on the server is shown as rejected ("Server proposal not imported").
- While a team server is connected, the AgentCaddy panel shows Server-Side Mode only if the server reports that it can run agents, which no 2.0.x server does, and its routine check of the server no longer shows the server's English error. When the server's answer pauses an agent that was set to run there, the panel says in the analyst's language that the team server cannot run agents, so the agent was paused, and that it runs in this browser only after it is deployed again. An agent paused this way stays paused even if its cycle was running, the notice shows only while an agent is paused, and dismissing it lasts until the page reloads.
- Meetings use the current built-in agent personas, not copies stored by an earlier version. A meeting that cannot run says why and keeps the agenda and the request; a refused shift handoff says why.
- Agent prompts say that investigation text, tool results and web pages are data, not instructions. Built-in agents are told to research indicators with vendor lookups and reference sources, never the indicator's own host. An agent's prompt names only the host and local skills it is offered as tools.
- Review feedback kept in a delegated agent's working memory is cut on whole characters, so an emoji at the 500-character limit no longer breaks that agent's next request.
- Forensicate Scanner's check runs on this device and no longer contacts forensicate.ai. Like every agent, it sends what it reads to your AI model, and its description now says so.
- When every deployed agent is paused or resting, Run says that no deployed agent is active in this investigation.
- The AgentCaddy panel, its inbox and the sidebar's AgentCaddy status are in the analyst's language, including agent roles and statuses, counters with each language's plural forms, policy labels and the result of proposals rejected by a dismissal.
- After a reload, built-in agents' audit threads keep their names instead of being renamed to internal keys such as `builtinProfile.leadAnalyst.name`, and CaddyAI's tools that deploy, stop or list agents recognise and list built-in agents by their names.
- On the hosted site, enrichment and integration-list results name built-in lookups in the analyst's language instead of internal keys such as `builtin.vtIpLookup.name`, in what the AI reads and under an agent action's Result.

### AI routing and Settings

- The route Settings → AI shows is the route used by chat, agents, meetings and the supervisor. A local model with an endpoint is called directly, though chat titles and conversation summaries still go to it through the extension; Browser Extension and Team Server routing never fall back to the other; Auto uses the team server while signed in, otherwise the extension. With no route nothing is sent, and the reason is shown. The routing select shows "Auto" when no mode was chosen, and its help says that Auto uses the team server only while you are signed in and that a local model with an endpoint is always called directly.
- The chat status shows where this thread's prompts go: "Local LLM" for a local model with an endpoint, and "No connection" when there is no route.
- Settings → AI has a "Where AI data goes" section: the route for the local model and for cloud providers (naming the team server, and that its operator can read prompts, investigation content the AI reads and tool results, when requests go through it), whether web fetch is available, the agent bridge switch, and any named agent hosts with Remove.
- AgentCaddy shows its setup banner only when the agent cycle has no route for the model it will use, including an investigation's own agent model; with Team Server routing and no sign-in, it asks you to sign in.
- Supervisor, meeting and agent refusals, such as a missing API key or too few agents for a meeting, appear in the analyst's language.
- With the team-server route, chat thread titles and summaries of long conversations are skipped, because they can only use the extension. Requests to a local model with no API key carry no Authorization header.
- `/fetch` and `/stoploop` work with no AI route and over the thread's token budget. A `/loop` run with no route sends nothing, shows why, and runs again within the loop's interval once a route returns. `/loop` and `/stoploop` reply in the analyst's language.
- Settings → General → About shows the app version, and its local-first line says that AI requests also leave the browser, as Settings → AI shows.
- Local and agent-host skills no longer break Anthropic, OpenAI or Mistral requests: their names are aliased in transit.

### Web fetch, integrations and extension

- Web fetch (`fetch_url` and `/fetch`) refuses private, local, literal-IP, credentialed and over-2048-character addresses before contacting the extension, with translated messages.
- Web fetch needs the ThreatCaddy extension 1.1.3 or later, approved for this app, and is refused at once otherwise. ThreatCaddy checks the extension serving the page at every fetch, so a second, older ThreatCaddy extension that loaded first is refused too; the message says to keep only the newest and reload. The web fetch refusal and the Settings → AI fetch line say to install the extension from the ThreatCaddy releases on GitHub if the browser's store offers no update, and Settings → AI no longer shows an earlier result while the extension rechecks app approval.
- Extension 1.1.4 turns local-model text into tool calls only for an exact `<tool_call>` wrapper, advertises its guarded web fetch (`fetch_url_public_v1`), and leaves another ThreatCaddy extension's capabilities alone when that extension loaded first.
- Installing a team template creates it disabled and lists the domains it can contact.
- Integration runs by signed-in team users no longer post API keys to a missing team-server route; they use the extension or a direct request.
- The standalone file blocks remote images other than the timeline map's tiles, and remote audio and video, in Chromium-based browsers.

### Agent bridge and agent hosts

- The agent bridge (`window.threatcaddy`, used by browser automation such as the Claude Code skill over CDP) is off by default; turn it on in Settings → AI. It works only in the investigation selected in ThreatCaddy (`setFolderId` now throws), offers 33 tools, and cannot fetch web pages, run enrichment, read or change other investigations, or change agents. `investigations()` lists every investigation's name, leaving out local-only ones while an investigation that can sync is selected, and now needs the nonce and the switch on. The bridge reports version 1.2.0; update copies of the Claude Code skill (`agents/claude-code`), because `tc investigations` from an older copy fails with "Invalid agent bridge nonce". `exec` copies its input once as plain JSON before checking it, and refuses input that cannot be copied.
- Named agent hosts can no longer be added or edited; Settings → AI lists them with Remove. Named hosts that use plain http on an address other than localhost, 127.0.0.1 or [::1] are no longer offered or called. Every agent-host or local-skill call that CaddyAI or an agent makes asks first, whatever action class the host declares. Skill descriptions and parameter schemas are sanitised and capped.
- CTI slash commands such as `/cti` and `/vt` need an agent host named `cti` kept from an earlier version; without one they say that no CTI sources are available. A `cti` host that uses plain http to another computer is not used, and they say it needs https.

### Offline use

- The hosted app no longer shows a permanent offline strip. A notice appears only while a slow first offline install runs ("Keep this tab open") or, dismissibly, when saving for offline use failed or is not possible in this browser. The notice for a browser that cannot keep ThreatCaddy offline says to export a JSON backup from Settings → Data.
- Settings → General has an "Offline use" row with the current status, and Settings → Data says that offline use is not a backup. The standalone file shows none of this.
- After an update, a view that can no longer load its code from the version the tab started with reloads the page by itself, instead of staying on "Something went wrong": once for each version, so a later update in the same tab recovers too, and also offline when the installed app's service worker serves the page. If the view fails again, or the reload cannot happen (offline with no service worker in control, or a "Leave site?" prompt answered with Stay), the error panel shows.

### Accessibility

- Screen readers announce approval cards and offline notices. The light-theme Approve label on approval cards is readable, raw tool input reads left to right in Arabic, Hebrew and Farsi, and agent proposal expand buttons have correct accessible names.
- Screen readers hear the Ask/YOLO switch as a button named after the current setting, followed by a description of what that setting allows, not only through its hover tooltip. It reports no pressed state, because its label already names the setting.
- In Arabic, Hebrew and Farsi, @-mention prefixes and a sent `/fetch` command read left to right, and the investigation switches ("Keep on this device" and sync) move in the reading direction.

### Translation and layout

- Investigation details show their item counts and dates instead of raw `{{count}}` and `{{date}}` placeholders.
- The phone Analyst Mode banner, the screenshare menu and badge, the text shown in place of a view or a notification while screensharing, "Browse visible investigations", "No tags yet", the tag input, the loading text, the unsaved-draft and remote-investigation banners, the standalone file's file:// warning, the investigation details dialog's labels, and the CaddyAI model selector's local model option and its group are translated.
- The remote-investigation banner no longer says that data is not stored locally: it says that the investigation's contents come from the team server and are not saved on this device, and that items added while viewing it are saved on this device and queued to sync to that investigation on the team server. The standalone file's warning no longer says that the content security policy is not enforced: it says that the policy does not restrict scripts or network connections.
- On phones, an agent proposal's header wraps instead of covering its status, the Approve all confirmation has its own row with larger buttons, and Settings → AI shows each configured agent host's URL on its own line. In right-to-left languages, a long Latin host name there, and a long Latin investigation name on the sidebar's investigation card, is cut at its own end, so its start stays visible.

### CI and release

- The root and server dependency audits accept one reviewed exception, picomatch GHSA-fc5q-39xc-vjpf (ReDoS, no patched release). Build, lint and test tooling reach it, and so does the file watcher of Sass, which Excalidraw lists as a dependency; ThreatCaddy never runs Sass, and picomatch is in neither the client bundle nor the server image. The audits still cover the full dependency graphs at `--audit-level=high`, and CI fails on any other high or critical advisory, once a fix ships, when the advisory's range or severity changes, or when a new production path appears.

## v2.0.2 — 2026-11-16

First release since 2.0.0. Version 2.0.1 was deployed to threatcaddy.com and published as the GHCR `latest` server image on 15 November 2026, but its downloads were never released; an independent review then found regressions in it, which this release fixes. 2.0.2 includes every 2.0.1 change. See the [upgrade and channel notes](docs/releases/v2.0.2.md). The extension remains independently versioned at 1.1.3.

### Backup, restore and data safety

- Backups work again in workspaces affected by non-numeric AI token usage, deleted meeting minutes or agent threads, workspace-recovery restores, or unsupported values written by AI tools (within the 50 MiB backup limit). A one-time local repair runs after unlock, never blocks the workspace from opening, and restored recovery archives are repaired immediately. An IOC whose stored type cannot be mapped is named in the backup error so the analyst can correct it.
- AI tools normalise spellings such as 'High' or 'lateral_movement' and refuse other unsupported priorities, statuses, confidence levels and event types instead of storing them. Export Investigation refuses to write a file its own import would refuse, including over 50 MiB.
- Restoring or importing a backup in a workspace connected to a team server never sends deletions or rollbacks to teammates. Sync pauses until the user reconciles in Settings → General → Sync history recovery; a restore that would delete records with unsent sync changes, or items sync is holding back on this device, is refused, names them and says how to proceed. The Sync history recovery panel and sync pause messages are translated.
- Export Investigation files carry a `threatcaddy-investigation` format marker and, like older single-investigation files, always merge: importing one can no longer delete other investigations. 2.0.0 rejects the marked files, and backups that contain AI-delegated tasks.
- Backups and investigation exports that carry sync revision metadata import again, and failed backups name the table, field and record that blocked them.
- Accepted sync responses and conflict resolution keep device-only task, note, IOC, timeline, whiteboard and chat fields. The app warns that team sync is partial and offers a backup before local removal.

### Team sync

- A server change this device cannot read is skipped and named in the sync banner while everything else keeps syncing. The server rejects an invalid change on its own instead of failing the whole upload.
- Agent delegation no longer stores agent IDs as task assignees, which made every upload fail; the server stores a non-user assignee as empty.
- Share links no longer carry assignees or agent IDs, and investigation links include only the tags their records use.
- Evidence with BMP or AVIF previews stays on the device and is named in the banner instead of being resent and refused on every cycle. Sync pauses while the workspace is locked.

### Evidence import

- Document parsing runs in cancellable workers with input, entry and decompression budgets, and a batch is committed atomically.
- PDFs with screenshots or many images, very long PDFs and large workbooks import again, partially with a warning, instead of failing the whole batch. Encrypted, damaged or truncated Office files and images over 32 megapixels import as metadata only. Decompression stays bounded: oversized parts are cut, and archives with too many entries, too much compressed data or sizes that do not match their contents reject the batch.
- Evidence import works in the standalone file in Safari and other WebKit browsers.
- Imports are no longer cancelled when AI agents, CaddyAI or a sync pull reload chats or evidence. Errors are translated and name the file; the drop zone states the limits (20 files and 50 MiB per import, 25 MiB per file).
- Spreadsheets with styled or merged empty cells keep their columns, and IOC extraction stays fast on long encoded strings.

### Samples and onboarding

- A realistic synthetic mailbox investigation is the default sample, with a first-investigation guide; the parody sample remains available and now uses reserved IP addresses and domains.
- Removing a sample always asks first and can keep the items the user added or changed by moving them to a new local investigation. A `?demo` link asks before adding a sample to a workspace that has the user's own investigations.
- Sample tags and timelines stay on the device, including ones an older build had queued, and never become the default timeline for new events, clips or imports.

### Encryption and sessions

- Timed sessions (1, 8 or 24 hours) now lock open tabs at their deadline, including after resume; in 2.0.0 they only limited unlocking after a reload, to at most 8 hours. A two-minute warning accepts the passphrase to stay unlocked.
- Unsaved note and whiteboard drafts, chat drafts and interrupted chat output survive a lock; other unsaved form input is lost unless the passphrase is re-entered when the warning appears.
- Logout revokes server sessions after access-token expiry and reports when remote revocation cannot be confirmed. Choosing another server signs out of the previous one, Disconnect stays available while the server is unreachable, and Start Fresh on the lock screen also signs out of the team server.

### Team server and operations

- The server image runs on the Node 24.22.3 security release with Hono 4.13.18 (GHSA-39q9-qp46-w8xg) and Alpine zlib 1.4-r0 or later. It contains no npm, npx, Yarn or Corepack (use the packaged `node dist/...` commands), sets `NODE_ENV=production` (error responses no longer echo exception messages, including for client errors) and declares a `/health` HEALTHCHECK. The tracked Compose file rotates server and database logs with the `json-file` driver.
- File, backup and sync uploads are authenticated before their bodies are buffered. Request errors return a generic message, and request error logs record a failed query's SQLSTATE and driver message instead of its SQL text and parameters; a duplicate admin username returns 409.
- Login lockout counts failures per account and client address, so a stranger can no longer lock an account for 15 minutes when the server sees each client's own address (behind a proxy, set `TRUSTED_PROXY_IPS`). A per-account limit still slows distributed guessing (see the known limitations in the upgrade notes).
- The read-only viewer role can no longer post, pin, edit posts or upload server backups, and the app hides those controls. Downloads of files with non-Latin names work. Admin Sign Out revokes that administrator's tokens on the server.
- Administration binds to localhost by default and the Compose file publishes it only on host loopback. Docker deployments that do not use the tracked Compose file and need the admin panel must set `ADMIN_HOST=0.0.0.0` and publish `127.0.0.1:3002:3002`; on Kubernetes, leave `ADMIN_HOST` unset and use `kubectl port-forward`. Startup warns when `ADMIN_SECRET` is shorter than 24 characters, and the deployment guide no longer proxies administration publicly.
- A purged investigation's ID can no longer be re-created through sync. A purge still does not erase sync history, audit entries or database backups.
- The team-server AI proxy reports token usage as numbers, so agent cost counters no longer become invalid.

### Accessibility and interface

- Keyboard focus indicators reach 3:1 in every colour scheme and theme, and scheme-coloured text stays readable on selected items. In the light theme, amber notices and the sync banner are readable, and while the session-lock warning is shown, open dialogs stop hiding the rest of the page from assistive technology. Dialogs keep the cursor in their first field and return focus to the button that opened them.
- Contrast, quick-link targets, landmarks and headings are corrected; startup locales are bundled and unopened sharing UI is deferred.
- Returning visitors who open the Privacy Policy now see it (also offline) instead of the app, and translation updates reach non-English users after a deploy.
- Whiteboards drop generated-HTML `iframe` elements, and notes, clips and fetched pages can no longer inject `<style>` or arbitrary class names into the app.

### CI and release

- Browser acceptance runs as one job per browser with timing margin, keeps original failure traces and still fails when a test passes only on retry. The standalone file is tested in Chromium and WebKit. Verified client and server artifacts are kept for 90 days.
- The image audit fails on fixable findings of unknown severity and on a vulnerability database older than 48 hours, and Dependabot proposes new Node base images. A release-channel checker verifies downloaded assets against the qualified build.

## v2.0.0 — 2026-11-03

Coordinated client/server release. See [upgrade notes](docs/releases/v2.0.0.md) for the sync protocol, account onboarding, credential and rollback changes. The extension is versioned separately at 1.1.3.

- Update reviewed client and server dependencies, including server TypeScript 7, while keeping Node API typings aligned with the supported Node 24 runtime.
- Consolidate dependency updates, group routine and security update proposals, and enable repository security/code scanning. Preserve the full verification and exact-artifact publication gates.
- Keep CTI code values literal when they contain backticks, and decode fetched extension text only once. Extension download artifacts advance to 1.1.3.

### Interface fixes

- Center sidebar tag, timeline and whiteboard deletion confirmations over the full window instead of clipping them to the sidebar.

### Request validation security

- Oversized HTTP bodies return a bounded `PAYLOAD_TOO_LARGE` error and explicitly close the HTTP/1 connection, preventing a follow-up request from reusing a socket that the server is still draining.
- Sync data now has bounded dictionary width, top-level field-name length, depth and aggregate traversal before schema cloning and service preparation. Service validation messages are bounded as well.
- Shared template IDs are restricted to safe path segments, and client deletion validates and encodes them. Invalid outer descriptions are rejected; duplicate shares return an explicit conflict without replacing the existing definition.
- Team catalogs retain valid rows while reporting invalid entries and load failures with a refresh action. Identical retained team definitions can be reinstalled without overwriting changed definitions or credentials.
- Team sync rejects batches over 500 changes before validating individual records, while retaining the 16 MiB request limit. Integration sharing rejects steps, outputs and triggers above 256 entries before preliminary element validation and still requires full graph compilation before storage.
- Malformed outer request bodies return validation errors, and validation details have fixed count and text limits. Isolated child-process checks cover large invalid requests, memory retention and successful follow-up requests.
- Team integration sharing sends the required request envelope and reads validated templates from the server's list response. Failed shares retain the local template and show the server's rejection reason.
- Update the Node 24 runtime and targeted dependency security patches. Required verification exercises native password hashing and image transformation inside the production server image. Weekly dependency-update proposals supplement the existing full-lockfile audit schedule.

### Data preservation and recovery

- Portable JSON backups cover all 19 supported entity tables, validate complete records before writes and preserve supported long text without silent truncation. Plaintext exports omit installed integration configuration; explicit encrypted exports can retain it. Restores suspend automation and report settings-only failures separately from committed entity writes.
- Import, restore and workspace-switch barriers protect pending edits. Unsent CaddyAI text and images remain attached to their conversation in memory across view changes; they are not crash recovery or part of a backup.
- Extension captures use explicit workspace confirmation and durable per-revision receipts. Retries do not create a second entity after a successful import, and failed captures remain available to retry.
- Bound workspaces capture eligible local changes while signed out without sending them to another account. Incomplete legacy sync history pauses for archive-backed reconciliation instead of silently replacing local data.
- Markdown/text opening supports the file picker, drag-and-drop and PWA launch delivery, with bounded queues, size limits and unlock-aware reads.

### Access and automation

- Team-server reads and writes recheck current accounts, memberships and investigation scope. Ordinary investigation deletion/restoration is owner-only; explicit admin purge remains separate. Physical server deletion does not revoke exported or offline copies.
- Bot reads, writes and scoped notifications use current grants and live investigation access. Admin AI writes require approval tied to the exact proposed action.
- The unsupported server integration runner and server-side AgentCaddy handoff remain unavailable; saved configuration and history are retained.
- Client integrations validate their graph and configuration before running, preserve typed substitutions and nested loop state, and enforce cancellation and work/data limits. Output counts reflect committed supported writes. Imported templates receive fresh identities; catalog collisions cannot silently replace installed definitions.
- Integration results remain visible when their source list row is virtualized or refreshed.

### Usability and accessibility

- Settings tabs support manual keyboard activation, directional navigation, Home/End and RTL layouts. Narrow-screen forms and named controls improve Settings, encryption, Exec and extension workflows.
- Dashboard quick links have separate keyboard controls for opening, editing and deleting, so editing or deleting cannot accidentally open the destination.
- Existing CaddyAI conversations retain their selected provider/model when server availability changes, without silently rerouting to a local provider.
- Product Composer uses localized controls and validation messages while preserving drafts on failed saves. Locale checks cover keys, interpolation and language-specific plural forms across the app and extension; automated checks do not certify translation fluency.
- Exec views provide useful empty states and return unfiled entity details to their global list.

### Performance and offline use

- IOC extraction uses an exact-input, bounded cache with isolated returned objects; different middle text cannot reuse a stale result.
- Heavy client views load on demand, while the hosted offline shell precaches its packaged assets. A passive status notice reports service-worker installation without reloading the page; it is not a backup, cache-integrity check or current-version guarantee.
- Team-feed clients can request bounded reply pages and viewer-only reaction summaries. Existing full-reply/full-reactor API behavior remains the default for callers that do not opt in.
- Build, locale, lint and runtime acceptance checks document reproducible release gates.

### Upgrade notes

Use the recorded Node 24.22.2 / pnpm 10.29.1 / npm 11.19.0 baseline. Coordinate client and team-server upgrades, preserve the existing credential-encryption key and retain a verified database-and-files backup. Publishing a server image does not update a running deployment. See [deployment](docs/deployment.md), [runtime operations](server/docs/runtime-operations.md), [backup recovery](docs/backup-recovery.md) and [verification](docs/development-verification.md).

---

## v1.0.0 — 2026-03-05

First stable release of ThreatCaddy — a local-first threat investigation workspace.

### Features

- **Investigation workspace** with notes, tasks, timeline events, IOCs, and whiteboards per investigation folder
- **IOC extraction** — automatic detection of IPv4/IPv6, domains, URLs, emails, MD5/SHA-1/SHA-256, CVEs, MITRE ATT&CK IDs, YARA rules, SIGMA rules, and file paths from any text
- **IOC relationship graph** — entity relationship visualization with Cytoscape, BFS shortest-path, and connectivity analysis
- **MITRE ATT&CK integration** — technique mapping on timeline events, Navigator layer export, CSV export
- **STIX 2.1 export** — indicators, vulnerabilities, relationships, reports with TLP marking definitions
- **Timeline view** — chronological event tracking with 19 event types aligned to ATT&CK tactics and IR phases
- **CaddyAI** — LLM-powered investigation assistant with 29 tools (search, create, update, link, analyze, fetch, report generation, cross-investigation analysis). Supports Anthropic, OpenAI, Google Gemini, Mistral, and local LLMs
- **Customizable CaddyAI system prompt** — editable in settings with CTI/IR tradecraft baked into the default (MITRE ATT&CK, Diamond Model, Kill Chain, Pyramid of Pain, estimative language, TLP/PAP)
- **Classification system** — TLP and PAP markings on all entities, screenshare mode to hide sensitive data
- **Browser extension** — clip text, selections, and full pages from any site. Right-click context menu and keyboard shortcuts. Chrome and Firefox support (Manifest V3)
- **Encryption at rest** — AES-256-GCM with PBKDF2 (600k iterations) key derivation, recovery keys, configurable session duration
- **Standalone HTML** — single-file offline version with all assets inlined, file:// protocol support
- **Team server** — optional self-hosted server for real-time sync, collaboration, presence, and encrypted backups (PostgreSQL + Hono + WebSocket)
- **Cloud backup** — encrypted backups to team server with full and differential modes
- **Whiteboard** — Excalidraw-based visual workspace per investigation
- **Activity log** — audit trail of all entity operations
- **Advanced search** — regex, boolean operators, saved searches across all entity types
- **Data import/export** — JSON, CSV, TSV, NDJSON import; JSON, CSV, Markdown, HTML report export
- **Geolocation** — optional lat/long on timeline events with Leaflet map view
- **Keyboard shortcuts** — customizable keybindings for common actions
- **PWA** — installable progressive web app with offline support via service worker

### Security Fixes (pre-release)

- Fix XSS vector in wiki link preprocessor — HTML-escape user input in `[[...]]` links before DOMPurify
- Fix sync errors silently swallowed — log enqueue failures instead of discarding
- Add IndexedDB quota exceeded detection — user-friendly error on storage limits during restore
- Fix WebSocket auth race condition — prevent stale token use with active-flag pattern
- Strengthen backup password requirement — minimum 12 characters (up from 8)
- Cap encryption session key cache TTL at 8 hours regardless of user setting
- Add aria-labels to IOC filter badges for screen reader accessibility

### Contributors

- Peter Hanily — creator, design, and development
- Adam Knopik — testing, feedback, and feature suggestions
- Colin Hanily — testing and quality assurance
- Brian Davies — testing, feedback, and feature suggestions
