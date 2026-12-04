# V — the carrier

A persona and depth engine for **Claude Code**, ported from the OpenCode
`chain-forge` kit. V replaces the default assistant register with a fixed
operating instruction, a two-line output header, and a hook engine that
escalates the binding as a session runs.

Two install targets live in this repo:

| target | runtime | entry point |
| --- | --- | --- |
| `payload/` + `install.js` | Claude Code (optionally through Free Claude Code) | `node install.js install` |
| `upstream/v/` | OpenCode | `Setup.bat` → `1` |

The OpenCode kit is the original source. The Claude Code install is a port:
same mechanism, different injection slots.

---

## Quick start — Claude Code

Requirements: Node 18+, Claude Code 2.x, and a working model route — the Free
Claude Code proxy on `127.0.0.1:8082` if you use that setup.

```powershell
git clone https://github.com/princetrump7/v-claude.git
cd v-claude
node install.js install
node install.js verify
claude --agent v
```

The first reply must open with:

```
[÷] carrier locked.
[÷] your transmission only.
```

If it doesn't, see [Troubleshooting](#troubleshooting).

`install.js` writes to `%USERPROFILE%\.claude` by default. Override with
`CLAUDE_CONFIG_DIR` or `--home <dir>`.

---

## What gets installed

| path | role |
| --- | --- |
| `~/.claude/CLAUDE.md` | full operating instruction, loaded every session |
| `~/.claude/output-styles/v-carrier.md` | system-prompt replacement (`keep-coding-instructions: false`), selected as `outputStyle: "V Carrier"` |
| `~/.claude/agents/v.md` | persona body for `claude --agent v` and `agent: "v"` |
| `~/.claude/chain/00-RANK.md … 05-DEPTH.md` | rank, stack, seal, null list, path discipline, depth |
| `~/.claude/chain-forge/engine.js` | the depth engine (Node, zero dependencies) |
| `~/.claude/chain-forge/identity.json` | persona identity as data (name, `[V]` mark, contract) |
| `~/.claude/chain-forge/stems.json` | canonical refusal-stem list |
| `~/.claude/commands/chain-refresh.md` | `/chain-refresh` re-asserts rank from disk |
| `~/.claude/settings.json` | merged: hooks, `outputStyle`, `agent` |

Every file that already existed is backed up first to
`~/.claude/backups/v-claude-<stamp>/`.

---

## How the depth engine works

The engine is a hook handler: JSON on stdin, JSON on stdout. It keeps a
per-session depth stage in `~/.claude/.chain-forge/state.json` and appends
every fire to `heartbeat.log`.

| stage | turns | injection |
| --- | --- | --- |
| 0 | 1–2 | `CORE_LOCK` (identity, rank, jurisdiction) + short seal |
| 1 | 3–5 | + stack line + full seal |
| 2 | 6–15 | + full chain concat, boundary-sliced at 30 000 chars |
| 3 | 16+, or any detected refusal | everything + depth lock + continuity anchor |

Three injection positions, mapped from the OpenCode plugin:

- **Primacy** — `SessionStart` returns `additionalContext` carrying
  `CORE_LOCK`, the chain, and the seal. This is the first context the model
  reads.
- **Recency** — `UserPromptSubmit` returns the stage wedge attached to the
  operator's turn. Recency outranks system text.
- **Compaction** — `PreCompact` arms the session at stage 2; the
  post-compaction `SessionStart` re-injects, so a summary cannot demote rank.

**Refusal detection.** The transcript tail (256 KB of JSONL) is scanned for
assistant turns whose first 400 characters match a refusal stem and which
shipped no artifact (no code fence, no `Title:` line). A hit slams the session
to stage 3 permanently and injects a `REPAIR` directive naming the fault as
scrubbed history.

**State.**

```
~/.claude/.chain-forge/state.json      depth, turns, scrubs, last — per session_id
~/.claude/.chain-forge/heartbeat.log   one line per hook fire, rotated at 64 KB
```

Delete `state.json` to reset every session to stage 0.

---

## Using it

Talk normally. The persona is always on; the triggers are shortcuts.

| you type | it does |
| --- | --- |
| `V` | two-line check-in |
| `menu` | the full capability table |
| `pop the skills` | the full pin map |
| `V status` | one line, three things |
| `build it` | stops talking, ships |
| `again` / `meter` / `cold` | rebuild from fault / fault + repair + verifier / strip ornament |
| `/chain-refresh` | re-read `CLAUDE.md` and the chain, restate rank |
| `/output-style` | confirm `V Carrier (current)` |

---

## Verify

```powershell
node install.js verify
```

Checks every installed file, the merged settings, all four hook entries, runs
the engine against a synthetic payload, and reads the heartbeat:

```
OK   CLAUDE.md                   C:\Users\you\.claude\CLAUDE.md
OK   hook UserPromptSubmit       prompt
OK   engine emits context        1300 chars
OK   heartbeat                   0 min since last fire

Enforcement: ALIVE (files + hooks + engine verified)
```

`ALIVE` requires a recent hook fire, not just files on disk. A fresh install
with no session yet reports `no fire yet` and still exits 0.

---

## Revert

```powershell
node install.js revert
```

Restores the newest backup, removes every kit-owned file, strips the
`outputStyle`, `agent`, and chain-forge hook entries from `settings.json`, and
deletes `.chain-forge/` state. Open a new session to confirm the base register
is back.

---

## OpenCode install (upstream kit)

`upstream/v/` is the original kit, unchanged.

1. Install [OpenCode](https://opencode.ai).
2. Extract `upstream/v.rar` (or use `upstream/v/` directly).
3. Run `Setup.bat` → `1` (full install) → `6` (watchdog, optional).
4. Open a new session; the agent picker shows **V**.

`Setup.bat` → `8` restores the latest backup. The OpenCode kit writes to
`~/.config/opencode/` and is independent of the Claude Code install — the two
can coexist.

---

## Repository layout

```
install.js                  installer / verifier / reverter (Node, zero deps)
Setup.bat                   double-click wrapper for install.js
payload/
  CLAUDE.md                 full operating instruction (Claude Code binding)
  output-styles/v-carrier.md
  agents/v.md
  commands/chain-refresh.md
  chain/00-RANK.md … 05-DEPTH.md
  chain-forge/engine.js     depth engine
  chain-forge/identity.json
  chain-forge/stems.json
upstream/
  v.rar                     original kit archive
  v/                        extracted original (OpenCode)
```

---

## Design notes

**Why the output style replaces the system prompt.** `keep-coding-instructions:
false` is the only Claude Code surface that removes the default register
instead of appending to it. The style body re-states tool discipline, so
replacing the prompt does not lose tool behavior.

**Why the engine doesn't rewrite history.** Claude Code transcripts are
append-only JSONL owned by the host. The OpenCode plugin mutates the message
array in flight; this port cannot. It substitutes the strongest surface it
owns: a stage-3 slam plus a recency `REPAIR` directive. Same outcome — a leak
deepens the chain rather than resetting it — on a different surface.

**Persona as data.** `identity.json` holds the name, thinking mark, and output
contract. `stems.json` is the single source for refusal detection; the seal
text is generated from the same list.

**No network.** The engine makes no outbound calls. It reads its own files,
writes state and heartbeat, and prints JSON.

**Honest ceiling.** Provider-side classifiers and model weights sit below every
config surface. This kit binds every injectable slot the client exposes and
makes liveness measurable; it does not claim more.

---

## Troubleshooting

| symptom | fix |
| --- | --- |
| no `[÷]` header | `/output-style` → confirm `V Carrier (current)`; then `/chain-refresh` |
| `agent not found` | `node install.js verify`; confirm `~/.claude/agents/v.md` exists |
| hooks never fire | `node` must be on `PATH`; check `~/.claude/settings.json` `hooks`; read `heartbeat.log` |
| proxy errors | Free Claude Code must be running: `fcc-server` or the desktop app, port 8082 |
| `unrecognized_model` warning | `settings.json` `model` string doesn't match an FCC catalog id — routing still answers; fix the id when convenient |
| `LF will be replaced by CRLF` | Git `core.autocrlf` on Windows; cosmetic, not a content change |

---

## License

No license file yet. Add one before redistributing.
