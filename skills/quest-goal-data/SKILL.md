---
name: quest-goal-data
description: Quest tracking — the assets/data/quest_goal/*.cson schema and the engine that consumes it (views/redux/info/quests/**, views/redux/actions/quest.ts, views/redux/middlewares/quests-cross-slice.ts). Use when editing assets/data/quest_goal/, adding or fixing quest tracking, adding a new subgoal filter, or when asked which quests are untracked.
---

# Quest Goal Data and Tracking

## Where things live

| Concern                                                 | File                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------- |
| Quest goal definitions (data)                           | `assets/data/quest_goal/*.cson` (one file per period; see its README)  |
| fcd payload generated from that data                    | `assets/data/fcd/questgoal2.json` (via `fcd/build.js`)                 |
| Bundled/delivered merge and record re-sync              | `views/redux/info/quests/goals.ts`                                     |
| `QuestOptions` (what an event dispatch carries)         | `views/redux/actions/quest.ts`                                         |
| `QuestGoalSubgoal` and the other engine types           | `views/redux/info/quests/types.ts`                                     |
| Subgoal descriptions (generated, with overrides)        | `views/redux/info/quests/description.ts`                               |
| Matching helpers (`satisfyGoal`, `satisfyShip`)         | `views/redux/info/quests/goal-matching.ts`                             |
| Progress evaluation (where subgoal filters are applied) | `views/redux/info/quests/records.ts`                                   |
| API responses -> quest events                           | `views/redux/middlewares/quests-cross-slice.ts`                        |
| Fleets and equipment -> state goal counts               | `state-goals.ts`, `views/redux/middlewares/quest-state-goals.ts`       |
| Reduced payload for older builds                        | `views/redux/info/quests/legacy.ts`                                    |
| fcd delivery -> quest goals                             | `views/redux/middlewares/quest-goals-fcd.ts`                           |
| Tests                                                   | `views/redux/info/__tests__/quests.spec.ts`, `quest-goals-fcd.spec.ts` |

The engine is a directory of focused modules (`views/redux/info/quests/`), not a single
`quests.ts` — it was split in commit `2fe7bf01`.

Adding a new filter is a three-file change: a field on `QuestOptions`, a field on
`QuestGoalSubgoal` plus its check, and a dispatch in the middleware.

## The data ships twice: bundled goal files + fcd

The `*.cson` files in `assets/data/quest_goal/` — one per period, merged into one table — are the
source developers edit. They are bundled with the build and are the **fallback**; `fcd/build.js`
merges them into the single `assets/data/fcd/questgoal2.json`, so a new or corrected quest reaches
existing installs without a poi release. External tools should read that payload rather than the
source files.

**After editing a goal file, run `node fcd/build.js`** and commit the regenerated
`assets/data/fcd/questgoal2.json` and `meta.json` alongside it — `npm test` fails if you forget
(`fcd/__tests__/payloads.spec.ts`). The script resolves its inputs
from `__dirname`, so either working directory works. The build validates the cson first (every
id numeric, every quest has at least one subgoal, every subgoal a positive `required`), so a
broken edit fails there rather than shipping to everyone.

How the two combine at runtime (`views/redux/info/quests/goals.ts`):

- the bundled table is parsed once at `api_get_member/require_info`;
- `questGoalsFcdMiddleware` then layers the delivered table over it, on `@@updateFCD` /
  `@@replaceFCD` **and** after every `require_info` (either can come first, and require_info
  reloads the bundled table, so the merge has to be re-applied). After `require_info` it runs even
  with nothing delivered, since records saved by an older build still need aligning;
- the merge is **per quest id**: a delivered quest replaces the bundled one wholesale (so fcd
  can drop a subgoal or fix a `required`), while ids the payload omits keep their bundled
  definition — an fcd copy cached before a quest existed must not blank it out. So fcd can
  correct a quest but never delete one;
- a payload that is **not strictly newer than the build is discarded entirely**. The fcd slice is restored from
  localStorage, so after an app update the copy cached by the previous release is still there,
  and it carries nearly every quest id — per-id merging alone would let it shadow every bundled
  correction. `mergeQuestGoals` compares the delivered version against `meta.version` of the
  bundled `assets/data/fcd/questgoal2.json`, which is generated from the same cson and so stands
  in for the bundled table's own version. (The startup FCD refresh — a background service started
  after the shell mounts, independent of whether Settings is opened — does refresh the local
  payload, but the floor keeps the guarantee from resting on that.) Equal counts as
  "nothing new" on purpose: the bundled payload is generated from the bundled cson, so a
  `questgoal2.json` that was not regenerated after a cson edit cannot shadow that edit. The
  `fcd/__tests__/payloads.spec.ts` test catches that drift at the source, by comparing every
  committed payload against the file it is built from;
- `resyncQuestRecords` then carries existing progress across the change: a count survives a
  `required` correction (clamped to the new value), a dropped subgoal's record goes away, a new
  one starts at `init`.

Adding a _new subgoal filter field_ still needs a release — the payload only carries data, and
an old build **silently ignores** a field its `satisfyShip`/`satisfyGoal` does not know, which
makes that constraint vanish rather than fail. So data that will reach older builds has to keep
expressing the constraint in fields they already understand, or move to a new fcd name so those
builds keep their bundled copy.

### Two payloads

`fcd/build.js` writes the table twice. This build reads `questgoal2.json`. `questgoal.json` is what
builds from before the state goals keep fetching, passed through `legacyQuestGoals`: they would never
count a `fleet_ready`, `equip_stock` or `material_stock` subgoal, leaving the quest unfinished forever;
they send no ships with a `destory_item`, so one naming ships would never count; and they ignore
`pieces`, and `NEW_FIELDS` (`flagshipEquip`, `flagshipLevel`, …) on a sortie or practice, so those would
count too much. Commit both. When a new filter would make
an older build count wrongly, drop it there too.

## Goals that follow the fleet: `fleet_ready`

Every other subgoal adds up events. `fleet_ready` is read off the present state, so it goes back to
0 when a ship or item is moved: 1 while any fleet passes `satisfyShip`, recomputed by
`questStateGoalsMiddleware` whenever the state it depends on changes, for active quests
only. It takes all the ship filters, plus:

- `flagshipEquip: [{ slot: 1, id: [20], level: 10, alv: 7 }]`: what the flagship has equipped. Every
  entry must hold; `slot` is 1-based, and without it any slot counts, the reinforcement expansion
  included. `level` (★) and `alv` (proficiency) are minimums: 10 is 改修max, 7 is 練度max (»);
- `flagshipLevel: [min, max?]`, `fleetmin` (the counterpart of `fleetlimit`), and
  `fleetId: [1]` for a quest that names the fleet. A secretary ship is always the first fleet's.

`required` must be 1. `updateRecordProgress` skips these subgoals: the game's flag says nothing
about them, and 0% would force them back to 0. Nor does it touch what is counted beside one: the
flag covers the whole quest, so scrapping can be done while it still reads 80%. The live fleet wins even where the last questlist
called the quest complete.

The same filters **gate events**: `destory_item` carries the first fleet, so an arsenal quest whose
scrapping only counts with the right secretary in place (KC3's memo says
「編成してから廃棄しないと進まない」) repeats the conditions on each scrap subgoal. 672 counts
without it, and 678 and 684 are not confirmed either way, so their scrap is not gated.

A switchable remodel cannot be told apart: 朝潮改二丁 also accepts 朝潮改二, 加賀改二護 also 改二.

### Equipment to prepare: `equip_stock`

The other state goal, for 「X」xN を準備 / 用意. It counts the pieces named in `slotitemId` up to
`required`, and drops again when they are used:

```cson
  "equip_stock@一式陸攻 二二型甲":
    description: "準備 - 一式陸攻 二二型甲"
    slotitemId: [180]
    slotitemLevel: 10 # minimum ★, only where the quest asks for one
    required: 1
```

The game takes the pieces away on completion, so only **unlocked** ones that are **neither on a ship
nor deployed to an air base** count (wikiwiki 工廠任務: a locked piece blocks completion; KC3's memo
on 1113: deploying one to a base takes the completion back). `getSpareEquips` applies that. The air
bases are only known once the game has sent `mapinfo`, so until the sortie screen is first opened a
deployed aircraft counts as spare.

### Resources and items to prepare: `material_stock`

For 「鋼材3,000」, 「熟練搭乗員x1」, 「家具コイン5,000」. `useitemId` is an `api_mst_useitem` id, which the
resources have as well (31 fuel, 32 ammo, 33 steel, 34 bauxite, 3 development material, 44 furniture coin);
`getMaterialCount` reads each from the slice that holds it:

```cson
  "material_stock@鋼材":
    useitemId: 33
    required: 3000
```

The description is generated from `MATERIALS` in `description.ts`; a new item needs an entry there and in
`i18n/data/*.json`.

- Each weighs **one step** in the quest's total (`sumQuestProgress`): 18,000 steel would drown the 10
  pieces to scrap beside it. The dialog and the tooltip still show the amounts.
- The game's flag leaves out materials already held (674 reads 0% with the steel in stock and nothing
  scrapped), so `updateRecordProgress` still corrects a lone event subgoal while every material is met.
  A new record has no counts yet, so the middleware applies the flag again once it has filled them in,
  only right after a questlist response: later the flag is out of date.
- Item counts can lag: the game sends them at login, on the item screen and after an expedition, not when
  a quest takes or gives some. The `useitems` reducer also deducts an improvement's items when its
  details are opened, whether or not it is carried out. The next full list puts both right.
- Some amounts are not in the quest text: 684 needs 3,000 bauxite (「一定量」; KC3's memo), and a text that
  only names 熟練搭乗員 takes one.

### A fleet that fights, then a fleet made ready

318 wants three practice wins with two light cruisers, and rations on the flagship _afterwards_, which
may be another ship. So `fleetSubgoals` leaves `fleet_ready` out of the "qualifying fleets" line where
another subgoal puts conditions on a fleet that fights. Scrapping (`destory_item`) is not a fight.

## Descriptions are generated

A subgoal's `description` is the `data:` i18n key the task panel shows. The goal files leave
it out wherever `views/redux/info/quests/description.ts` can generate it from the event and
filters ("1-3 S", "演習勝利 S", "敵空母"); `describeQuestGoals` fills it in when the app loads the
bundled table, on delivered fcd quests, and in `fcd/build.js`, so the payload still carries a
description on every subgoal — older builds and external readers rely on that. The fixed
event and enemy labels (`LABELS`/`SUNK`: "作戰", "演習勝利 S", "敵空母") are existing translation
keys, so a new one needs an entry in `i18n/data/*.json`; a map-and-rank label ("1-3 S") is not a
key and shows as it is in every language.

A written `description` always wins, and is **required** for a subgoal with a `mapcell` (a cell
number means nothing to a player — write the gauge or node: "7-3-2", "7-4-O 到達") or one naming
expeditions (`mission`) or equipment (`slotitemId`/`slotitemType2`), whose names need master
data the generator does without. `fcd/build.js` rejects a missing one, and also one that just
repeats the generated text. When adding a generator rule, check the payload diff: the
regenerated `questgoal2.json` should change only where you meant it to.

## `type`, and what the game's own fields mean

`type` exists only to drive record resets (`outdateRecords` in
`views/redux/info/quests/records.ts`) — nothing else reads it. Mapping from what the game
sends in `questlist`:

| `api_type` | `api_label_type` | meaning         | cson `type`                         |
| ---------- | ---------------- | --------------- | ----------------------------------- |
| 1          | 2                | daily           | 1 (8/9 for the two special dailies) |
| 2          | 3                | weekly          | 2                                   |
| 3          | 6                | monthly         | 3                                   |
| 5          | 7                | quarterly       | 4                                   |
| 5          | 100+month        | yearly          | 101–112                             |
| 4          | 1                | one-time (単発) | **omit `type`**                     |

A one-time quest must carry **no** `type`: a reset type deletes the record at the next period
boundary and throws away progress on a quest that is still open. `resetInterval` works without
a `type`, for a one-time quest whose counter is per-day.

What that means at a date change, for a type-less goal:

- **its record** is never touched by `outdateRecords` — `parseInt(String(undefined))` is `NaN`,
  so it matches none of the delete sets (day/week/month/quarter, and each of the 12 yearly
  resets). With `resetInterval: 1` only the counts go back to `init`, the record stays;
- **its active-quest entry** survives too, because `outdateActiveQuests` keys off the _game's_
  `api_type` in the quest detail (not the cson `type`), and one-time quests report `api_type 4`,
  which matches none of its expiry branches — **unless** the goal has `resetInterval: 1`: a
  quest of any period whose progress resets daily is also taken off the active list at the
  daily reset (the game un-accepts it), not just zeroed;
- the record is removed when the quest is **cleared** (`api_req_quest/clearitemget` drops both
  the record and the active entry).

Nothing else resets a count on a date change. The only other path that can _lower_ one is
`updateRecordProgress`, which reconciles a **single-subgoal** record against the game's own
`api_progress_flag` on each questlist response (flag 0 caps it below 50% of `required`, and so
on). That is game-driven, not date-driven, and it skips multi-subgoal quests entirely.

The consequence is that a one-time record is never garbage-collected if the quest vanishes
without being cleared — a seasonal quest at the end of its season, say. That is deliberate: a
quest can sit outside the five active slots for weeks and must keep its count, so there is no
safe age at which to sweep it. `views/redux/info/__tests__/quests.spec.ts` covers both the
record and the active-quest side.

`fcd/build.js` asserts that each quest's `type` matches the file it sits in (`daily`, `weekly`,
`monthly`, `quarterly`, `yearly-MM`, `one-time*`; `limited-time` accepts any), and that no quest id
appears in two files. A quest cannot sit among the weeklies with a monthly type — which is exactly
how 242 reset its record on the wrong boundary for years — so a quest whose game period changes has
to **move files**, not just change `type`. An unrecognised file name fails the build, so a new file
is added to `expectedTypes` on purpose.

A reset `type` also _wins over_ `resetInterval` — at a quarter boundary a `type: 4` record is
deleted outright rather than zeroed, and re-created from the goals on the next questlist
response. Covered by the `outdateRecords` tests in `quests.spec.ts`.

## Subgoal filter fields worth knowing

### `slotitemId` — filter `destory_item` by equipment master id

Filters scrapping events by a specific equipment id rather than only by equipment category
(`slotitemType2`). The middleware runs a second `countBy` loop grouping destroyed items by
`api_slotitem_id` and dispatches `destory_item` with `{ slotitemId: s }` per id.

```cson
678:
  fuzzy: true
  "destory_item@Type 96 Fighter":
    slotitemId: [19]
    required: 3
  "destory_item@Type 0 Fighter Model 21":
    slotitemId: [20]
    required: 5
```

### `pieces` — scrap anything, counted by the piece

`times: [1]` counts scrappings (「4回廃棄」: a batch is one), `pieces: [1]` the equipment in them
(「7つ廃棄」). A `destory_item` must carry one of these or an equipment filter: with none it would match
every one of the events a single scrapping sends.

### `materialShipType` / `materialShipMinCount` — modernization material filter

Tracks which ship types were consumed as material in a modernization
(`api_req_kaisou/powerup`), for quests requiring >= 3 ships of a class as material.

The middleware builds a `materialShipTypes` array (one stype entry per material ship) and
dispatches **exactly one** event per modernization — no double counting:

```typescript
{ event: 'remodel_ship', options: { times: 1, materialShipTypes: [3, 4, 3] }, delta: 1 }
```

The matcher counts how many of the dispatched stypes are in the subgoal's list and compares
against `materialShipMinCount` (default 3), so mixed-class material works (1 CL + 1 CLT +
1 training cruiser all count toward "light cruiser class"):

```cson
716:
  "remodel_ship":
    materialShipType: [3, 4, 21] # light cruiser class
    materialShipMinCount: 3
    required: 2
```

Quests 702/703 are unconstrained: they carry **no** `times: [1]` filter and simply match any
`remodel_ship` dispatch.

### `secondshipclass`

Mirrors `flagshipclass` but checks `shipclass[1]` — the second ship's ctype. Added for quest 1045. Note `flagship: ['吹雪改三']` substring-matches 改三護 too.

### Ships are named by master id, expanded through the remodel line

`flagshipId` / `secondshipId` / `escortshipId` take **master ship ids** (`api_mst_ship.api_id`).
An id names where a ship _starts_ counting: the middleware sends, per fleet ship, every id it
counts as — its own plus every id it can have been remodelled from (`shipRemodelSources` in
`views/utils/selectors/base.ts`) — and the matcher intersects that with the goal's ids. So:

- `[35]` (響) counts the ship in **any** state, renames included — 響改二 is 「Верный」 and
  shares no substring with 響;
- `[233]` (潮改) counts 改 **and later** only, which is how 「〜改以降」 quests are expressed
  exactly;
- nothing else creeps in: 満潮 is a different line, so it never counts toward 潮.

`escortshipId` entries are **OR**-ed, exactly as `escortship`'s were: one entry is enough. That
is the common case — 903 takes 由良改二 ×1 **or** 睦月型 ×2. When a quest wants two groups
**together**, use `escortshipIdAll`, whose entries must all hold (like `escortshiptype`): 1051
asks for 扶桑/時雨 ×1 **and** 最上/満潮/朝雲/山雲 ×2, 875 for 長波改二 **and** one of
高波改/沖波改/朝霜改. Only those two quests need `All`; 45 subgoals carry a single entry, where
the distinction does not arise. Check which one a quest means against a guide — the two read
almost identically in the quest text. One entry listing every ship, with their number as the
count, does require each of them: the game allows no two of the same ship in a fleet, whatever
their remodel, so `[[51, 52], 2]` is 天龍 and 龍田. The third element of an entry still means "ignore the
flagship".

Because an id names a stage, a 改-or-later quest simply cannot accept the base ship: 94 of the
migrated goal ids name a remodelled stage, and none of them accepts an unremodelled ship. The
one nuance is switchable variants — `[622]` (夕張改二) also accepts 改二特 and 改二丁, which is
what quest 903 asks for anyway.

The remodel graph is not a plain chain — switchable variants (最上改二 ⇄ 最上改二特) form
cycles and 24 ships are reachable from more than one remodel — so the expansion is a
reachability walk with a seen set, not a pointer chase. A consequence of the cycles: for a
switchable pair, either id also counts the other.

To find an id, look it up by exact name in an `api_start2` capture (`api_mst_ship`, player ships
are `api_id < 1500`); see the `redux-api-testing` skill for where captures live.

**The name fields (`flagship`, `secondship`, `escortship`) are deprecated.** They match by
substring, which over-matches (`'潮'` also counted 満潮・大潮・荒潮・黒潮…) and silently misses
renamed remodels; `escortship` also OR-es its entries, which several quests had to exploit to
express an AND. All quest data was migrated to ids in the same change that added them; the
matcher still honours them, but do not add new ones.

Renamed remodels, for reading quest text and old data: 響→Верный, 雪風→丹陽, 大鯨→龍鳳,
春日丸→大鷹, 八幡丸→雲鷹, U-511→呂500, Littorio→Italia, Гангут→Октябрьская революция,
Luigi Torelli→UIT-25/伊504, C.Cappellini→UIT-24/伊503, Phoenix→General Belgrano,
Dace→Leonardo da Vinci, 南海→野埼. With ids none of these need special handling.

### Nationality / class-based quests

Some quests select ships by nationality via name-substring arrays on `flagship` /
`escortship`, or by ctype via `escortshipclass`. These carry an
`# extend when new <nation> ships are added` comment — **grep for those comments first** when
told new ships shipped. Quest 373 (French practice) is the canonical example; quest 973 uses
an explicit 28-ctype US/UK list that must be extended when new US/UK classes are implemented.

### `mapcell`

`mapcell` values are edge numbers _into_ the boss node (kcanotify `edges.json` numbering), not
node ids. Verified against quest 928's 7-3-2 boss node.

## Finding untracked quests

Collect `api_no` across all `api_get_member/questlist/*.json` response-saver captures (see the
`redux-api-testing` skill for the capture location), then subtract the keys matching
`/^'?(\d+)'?:/m` across `assets/data/quest_goal/*.cson`.

Besides limited-time quests, expect only 967 (it asks for the 7-4 gauge to be broken, which no event
says) and old event quests (159, 160, 310, 421, 831, 832).

## One-time (単発) quests

Tracked in `one-time.cson` and `one-time-{sortie-1,sortie-2,sortie-3,sortie-4,exercise,expedition,composition,arsenal,other}.cson`. They
were bulk-added from three sources, in this order of trust:

1. **wikiwiki** 任務/出撃任務, 演習任務, 遠征任務, 工廠任務. The rendered pages truncate when fetched
   (出撃任務 at about B139); the raw source form
   `https://wikiwiki.jp/kancolle/?cmd=source&page=任務%2F出撃任務` is denser and reaches about B179.
   Ask WebFetch for rows **verbatim** — its summaries have garbled map names.
2. **kcwiki-quest-data** (`gh-pages/data.min.json`) — structured requirements, but last updated in
   2024-06 and wrong often enough to need checking row by row: it had quest 905 at S (A), B45 at
   B+ (A), B113/B139 at the wrong rank, B120 with base ids where the quest names 改二, B35/B36 as
   four fixed ships instead of four of five, and `type: 1` on quest 330, which the game reports as
   quarterly. Its `disallowed: 他の艦` is a fleet-size cap only when every group is a named ship,
   and an expedition id array means _each_ for 434 but _either_ for 410.
3. **KC3Kai kc3-translations** `data/jp/quests.json` — the `memo` field states conditions precisely
   (`※出撃：…のボスマスを各1回ずつS勝利 ※編成：…`) and covers the newest quests. Entries that come
   only from it (B180 onwards) say so in a comment.

Where a quest's own text disagrees with a summary, the quest text wins: B40/B68/B102/B135 name
ships that must be _in_ the fleet, not flagship.

Not tracked, by design: gauge kills such as B176. `sally` and the battle events carry
`fleetId`, so 215 can ask for the second fleet and 245/246 for the first.
Conditions poi cannot express — OR between different escort groups, speed, level, "no other
ship types" — are tracked loosely, with a comment on the quest saying what is not checked.

## Limited-time (期間限定) quests

These live in `assets/data/quest_goal/limited-time.cson`. Two rules:

1. **Never add an expired one, and delete one whose period has ended.** The game reuses
   limited-time ids for later campaigns, so a stale entry tracks the wrong quest.
2. A capture proves a quest is _live_ but never proves it is _gone_ — a quest also disappears
   from `questlist` once cleared (tab 0 lists only uncleared quests). So confirm the period
   against the maintenance notes (ととねこ / ぜかましねっと) rather than from absence alone;
   presence in a capture taken _after_ the last maintenance is the reliable positive signal.

Tracked as of the 2026-12-27 update: the Xmas 2026 batch (962–965) and the year-end 2026 batch
(361, 1024, 1121, 1146, 1147), plus the New Year 2027 batch of 2027-01-01 (378, 801–804, 1174),
with no end date yet.
Removed on 2026-12-18: 369 and 386 (鎮守府秋刀魚祭り2026), and 381 (秋月型演習任務2026).
Wikiwiki's 2026 rows leave the `//ゲーム内ID` comment empty, so match a
campaign's ids to its rows by title against a `questlist` capture, not by the id a past
year's row carries. For end dates, wikiwiki's `任務/期間限定2` (raw source) carries a 期間 range per campaign
header and per row; `任務/新着任務` has the newest batch's conditions.
A follow-up quest does not appear in `questlist` until its prerequisite is cleared,
so an unknown id is often just a locked chain rather than a missing quest.

## Existing test coverage

`views/redux/info/__tests__/quests.spec.ts` already covers both filters — check it before
writing new cases:

- `destory_item counts by slotitemId`
- `remodel_ship materialShipType combined count — passes when >= materialShipMinCount match`
