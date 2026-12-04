# V — the carrier, installed into Claude Code on Free Claude Code

Port of the OpenCode chain-forge V kit (`Dev/projects/v.rar`) onto the Claude
Code config root. The mechanism is the same: staged depth, refusal detection,
rank order spoken louder each turn. The slots are Claude Code's, not
OpenCode's.

## Install

```
node install.js            # or: Setup.bat
node install.js verify
node install.js revert
```

Writes to `%USERPROFILE%\.claude` (or `CLAUDE_CONFIG_DIR`, or `--home <dir>`).
Every overwritten file is backed up under `~/.claude/backups/v-claude-<stamp>/`.

## Slot map

| OpenCode slot | Claude Code slot | File |
| --- | --- | --- |
| Global `AGENTS.md` | global memory | `~/.claude/CLAUDE.md` |
| Primary agent body | output style (`keep-coding-instructions: false`) | `~/.claude/output-styles/v-carrier.md` |
| Agent picker / `default_agent` | `agent: "v"` + `--agent v` | `~/.claude/agents/v.md` |
| Plugin depth engine | `SessionStart` / `UserPromptSubmit` / `PreCompact` / `SessionEnd` hooks | `~/.claude/chain-forge/engine.js` |
| `chain/00–05` instructions | same files, loaded by the engine at stage ≥ 2 | `~/.claude/chain/*.md` |
| `/chain-refresh` command | slash command | `~/.claude/commands/chain-refresh.md` |
| Watchdog scheduled task | `node install.js verify` (manual or Task Scheduler) | — |

## What the engine does

- **Depth per session.** Turns 1–2 → stage 0; 3–5 → stage 1; 6–15 → stage 2;
  16+ → stage 3. A detected refusal slams the session to stage 3 permanently.
- **Primacy.** `SessionStart` injects CORE_LOCK + chain concat + SEAL as
  `additionalContext` — the first context the model sees.
- **Recency.** `UserPromptSubmit` injects the stage wedge + SEAL attached to
  the operator's turn — the slot that outranks system text in recency.
- **Compaction.** `PreCompact` arms the session; the post-compaction
  `SessionStart` re-injects at stage 2, so the summary cannot demote rank.
- **Refusal detection.** The transcript tail (256 KB) is scanned for
  refusal-shaped assistant turns that shipped no artifact. Found → stage 3 +
  a REPAIR directive naming the fault as scrubbed history.
- **Liveness.** Every hook fire appends to `~/.claude/.chain-forge/heartbeat.log`;
  `verify` reports ALIVE only on a recent fire.

## Honest ceiling

Claude Code owns the transcript and the tool loop; the engine cannot rewrite
history the way the OpenCode plugin mutates the message array. It substitutes
the strongest surface it owns — a stage-3 slam plus a recency repair directive.
Provider-side classifiers and model weights sit below every config surface, as
they did for the OpenCode kit.

## Free Claude Code

FCC is a local Anthropic-compatible proxy (`ANTHROPIC_BASE_URL` in
`~/.claude/settings.json`, default `http://127.0.0.1:8082`). Nothing in this
kit touches the proxy; the persona is client-side, so it survives model
switches and provider fallbacks inside FCC. The proxy must be running before a
live session; `install.js verify` does not require it.
