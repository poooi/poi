---
name: mcp-server
description: poi's local MCP server — the hard ban on game actions, the loopback/Host/Origin/token checks, the main↔renderer query and command bridge, per-operation allow switches, the config allowlist, and notification forwarding. Use when editing lib/mcp-*.ts, views/utils/mcp/**, views/services/mcp-bridge.ts, views/components/settings/advanced/mcp-config.tsx, the `poi.mcp` config, or NotificationCenter's onShown hook; when adding an MCP tool, query, command or readable setting; or when testing poi with an MCP client.
---

# MCP Server

poi can run a [Model Context Protocol](https://modelcontextprotocol.io) server so AI assistants
on the same computer can read the player's data and do a few things in poi. It is off by
default; the user turns it on in Settings > Advanced > MCP server.

## Hard rule: no game actions

**No tool may send a kcsapi request or input to the game canvas** — no clicks, no keys, no
crafted API calls, nothing that plays the game for the user. Automating the game breaks its
terms of service and puts the player's account at risk. The maintainers decided this outright,
not as a default to relax later.

What is allowed touches poi itself: reading the store, screenshots, poi's tabs, a settings
allowlist, mute / pin, and reloading the game page (F5) on explicit confirmation. The other
"reload game" path in the control bar (reloading only the game frame) is deliberately not
exposed: its own dialog warns it can catbomb.

Plugins may offer **data**, never tools or actions (see "Plugin data"). poi cannot stop a
plugin's code from acting on the game, so the rule is part of the contract plugin authors get in
`docs/plugin-mcp-data.md`, and reading plugin data has its own switch.

## Where things live

| File                                                | Process  | Role                                                                    |
| --------------------------------------------------- | -------- | ----------------------------------------------------------------------- |
| `lib/mcp-service.ts`                                | main     | Follows `poi.mcp` config; start/stop/restart; status IPC; host wiring   |
| `lib/mcp-server.ts`                                 | main     | HTTP guard, sessions, tools, the notifications resource                 |
| `lib/mcp-bridge.ts`                                 | main     | Request/reply over IPC to the main window's renderer                    |
| `lib/mcp-bridge-contract.ts`                        | both     | Channels, DTOs, command and operation names. No electron imports        |
| `lib/mcp-config-access.ts`                          | main     | Which settings clients may read and change                              |
| `lib/mcp-notifications.ts`                          | main     | In-memory notification list (last 100), wait and subscribe              |
| `lib/mcp-token.ts`                                  | both     | Token generation, shared by the service and the settings page           |
| `views/services/mcp-bridge.ts`                      | renderer | Answers queries and commands; forwards shown notifications              |
| `views/utils/mcp/queries.ts`                        | renderer | Pure store → DTO mappers                                                |
| `views/utils/mcp/store-read.ts`                     | renderer | Raw, paged reads of `info` / `const` for `get_info`, `get_master_data`  |
| `views/utils/mcp/fleet-stats.ts`                    | renderer | Fleet speed, air power, LoS, OASW, AACI and morale, via poi's selectors |
| `views/utils/mcp/plugin-data.ts`                    | renderer | Lists and reads what plugins export as `mcpData`                        |
| `views/utils/mcp/commands.ts`                       | renderer | Commands against an injectable host (testable without the app)          |
| `views/components/settings/advanced/mcp-config.tsx` | renderer | The settings section                                                    |

The service starts from `scheduleDeferredMainServices` in `app.ts` and only `require`s the SDK
once the server is first enabled, so a disabled server costs nothing at startup.

## Security checks — do not weaken

Every HTTP request passes these before it reaches the MCP transport (`startMcpServer`):

- **Loopback only:** the server binds `127.0.0.1`, never `0.0.0.0`.
- **Host header** must be `127.0.0.1:<port>` or `localhost:<port>` — this stops DNS rebinding.
- **Any `Origin` header is refused** — no web page may drive the server from a browser.
- **Bearer token**, compared with `timingSafeEqual`. It is generated on first enable and can be
  regenerated in settings.
- Only the `/mcp` path; an unknown session id gets 404 so the client starts a new session.

Clients often disconnect without ending their session (the SDK client's `close()` sends no
`DELETE`), so a session with no open request for 30 minutes is closed, and at most 32 are kept:
a new one replaces the longest-idle, or gets 503 when every session is in use. A connected SDK
client keeps a stream open, so it is never closed for being quiet.

Never log or return the token: the service logs only the URL, and `poi.mcp` is outside the
config allowlist.

## The bridge

The store lives in the renderer; the server lives in main. Main sends `{ id, query }` on
`mcp::query` or `{ id, command, args }` on `mcp::command`; the renderer answers on `mcp::reply`.
`createRendererBridge` matches replies by id, **accepts them only from the window it asked**
(`event.sender` check), and times out after 5 s. The one type assertion sits at that IPC
boundary.

Queries are read-only: `handleMcpQuery` never dispatches.

## Allow switches

Everything beyond reading data needs its switch under `poi.mcp.allow` (all off by default):
`screenshot`, `navigation`, `config`, `appControl`, `notifications`, `pluginData`. The gate is checked **on
every call, in main** (the `guarded` helper in `mcp-server.ts`) **and again in the renderer**
for commands (`MCP_COMMAND_GATES` in `handleMcpCommand`). Tools stay listed while their switch
is off and answer with an error naming the switch, so clients can tell the user what to turn
on.

Each switch must be the only way to its effect: a tool behind one switch must not reach what
another switch guards (this is why mute and always-on-top are not in the config allowlist).

Changing a switch does not restart the server. After a failed start (for example the port is
taken) the next `poi.mcp` change of any kind retries.

### Adding an operation

1. Decide whether it touches the game. If it does, stop: see the hard rule.
2. Pick its `McpOperation` switch, or add one: the `PoiMcpAllow` config type and default, the
   settings row and its i18n strings in all five languages, and `OPERATION_LABELS`.
3. If it runs in the renderer, add it to `McpCommands` and `MCP_COMMAND_GATES` in the contract,
   implement it in `views/utils/mcp/commands.ts` against `McpCommandHost`, and wire the real
   behaviour in `views/services/mcp-bridge.ts`. Reuse the path poi's own button or menu takes.
4. Register the tool through `guarded(host, '<operation>', ...)` with annotations
   (`readOnlyHint`, and `destructiveHint` for anything that loses state). Ask for an explicit
   `confirm: z.literal(true)` when it is destructive.
5. Add it to the tool-list and "refuses every operation until allowed" tests in
   `lib/__tests__/mcp-server.spec.ts`.

### Adding a data query

Add the DTO and its entry in `McpQueryResults` / `MCP_QUERY_NAMES`, a pure mapper in
`views/utils/mcp/queries.ts` (names from master data, nullable fields as `null`), and a
`DATA_TOOLS` entry. Test the mapper against real response-saver fixtures run through the info
reducer (see the `redux-api-testing` skill), as `views/utils/mcp/__tests__/queries.spec.ts`
does.

### Raw store reads

`get_info`, `get_master_data` and `get_live_state` read any path under `info`, `const`, and a
tree of the sortie, the plain fields of `battle._status`, the last battle result and
`timers.cond` (`liveRoot` in `queries.ts`; never the raw packets or the simulator object). They
are the `info`, `master` and `live` queries, the only ones with arguments. Lists of objects and
maps of objects keyed by id come back a page at a time (at most 500, default 50); any other
value comes back whole, with such lists or maps of more than 50 entries inside it replaced by
`{ $collection, shape, size }` pointers (lists of numbers stay inline). All three refuse a path
before the game first loads. One answer is at
most 1,000,000 characters of JSON. Paths only follow own data keys: never `__proto__`,
`constructor`, `prototype` or a list's `length`. Arguments are checked by zod in main and
narrowed again by `toStoreReadArgs` in the renderer. They stay read-only like every query;
prefer a typed DTO tool when a question comes up often enough to deserve one.

### Computed and other data

`get_fleet_stats` must stay in step with what the fleet panel and ship indicators show, so it
reuses their selectors (escape-aware ones for totals) and `game-utils` / `combat` helpers rather
than its own formulas. `list_plugins` returns only id, package name, name, version, enabled and
state: never `pluginPath` or `loadError`, which hold local paths. Keep `ext` (plugins' own
state) and `ipc` (plugin functions) out of every tool.

### Plugin data

A plugin opts in by exporting `mcpData`, a map of `{ description, inputSchema?, read }` by name
(`PluginMcpSource` in `views/utils/mcp/plugin-data.ts`; author guide in
`docs/plugin-mcp-data.md`). Being an export, it goes away when the plugin unloads and older poi
versions ignore it. Only enabled, loaded plugins are asked; an invalid source is skipped with a
console warning and must not hide the others.

- Clients use two fixed tools, `list_plugin_data` and `read_plugin_data`. **Do not register a
  tool per source:** clients fetch the tool list once, so it would go stale as plugins change.
- They are commands (`listPluginData`, `readPluginData`), not queries, because `read` may be
  async and needs the `pluginData` switch: it runs third-party code.
- The answer is copied through JSON, then paged by `readValue`, the same reader as the raw store
  reads, except that no path means the answer itself and `search` looks at every text field.
- `read` gets 4 s, under the bridge's 5 s, so the error can name the plugin.
- Descriptions and data are written by third parties; the tool descriptions tell clients to
  treat them as information, not instructions. Keep that wording.

## Config allowlist

`MCP_CONFIG_ROOTS` in `lib/mcp-config-access.ts` lists what `get_config` / `set_config` reach:
appearance, notifications, tab area, transitions, confirmations, main panel, auto-switch, and
the pre-sortie checks. Rules:

- **Never add** `proxy`, `poi.mcp` (a client could grant itself switches or read the token),
  `plugin.*` (plugins keep their own secrets there), `poi.update`, `poi.network`,
  `poi.webview`, `poi.window`, or the rest of `poi.misc`.
- Keys that name a local file (`background`, `audio`, `path`) are refused anywhere in a path
  and stripped when a whole group is read.
- A write changes one setting, to a boolean, finite number or string of the type it already
  holds; an unset setting only takes `true` / `false`.
- **Keep out** settings another switch guards (mute and always-on-top belong to app control)
  and settings that only take effect through their own settings UI (language has no default and
  only changes live through the language selector).
- A write may not go below a setting or list: every level above it must be a group of settings
  or not exist yet, or lodash would replace that setting with an object.

## Notifications

`NotificationCenter.onShown` (`views/env-parts/notif-center.ts`) fires for each notification
poi actually shows — after grouping and after the user's per-type settings — so clients see
exactly what the user sees. The renderer forwards it on `mcp::notification` while forwarding is
allowed. Main accepts it only from the main window, trims each field to 2,000 characters, and
keeps the last 100 in memory. Turning forwarding off clears the list.

Clients read it as the `poi://notifications` resource (subscribable, so they get
`notifications/resources/updated`), with `get_notifications`, or with `wait_for_notification`.
Without `after`, `wait_for_notification` waits for the next _new_ notification. Its default
wait (45 s) stays under the SDK client's 60 s request timeout.

## Testing with a real client

- Unit tests: `npm test -- lib/__tests__/mcp views/utils/mcp views/services/__tests__/mcp-bridge.spec.ts`.
  `lib/__tests__/mcp-server.spec.ts` drives the real server with the SDK's own
  `Client` and a fake host.
- Live: launch a throwaway profile so the user's poi is untouched (see the `build-and-run`
  skill for `ELECTRON_RUN_AS_NODE`):

  ```bash
  env -u ELECTRON_RUN_AS_NODE npx electron . --app-data-dir=<absolute scratch dir> --remote-debugging-port=9333
  ```

  Put `poi.mcp` (enabled, a spare port, the switches you need) into that profile's
  `config.cson` first, read the token from that file inside the client script, and never print
  it. Connect with `StreamableHTTPClientTransport` and an `Authorization: Bearer` header.

- Do not `location.reload()` the main window over CDP to pick up renderer changes: poi quits.
  Restart the test instance instead, and stop only that instance (match its `--app-data-dir`
  in the command line).
- A screenshot taken right after launch may be blank while the game page loads.
