#!/usr/bin/env node
// language: JavaScript (Node >= 18, zero dependencies)
// file: install.js
// runtime: node install.js [install|revert|verify] [--home <dir>]
// target: chain-forge V for Claude Code running on Free Claude Code (FCC)
//
// Writes the V carrier into the Claude Code config root:
//   CLAUDE.md                       global instruction (loaded every session)
//   output-styles/v-carrier.md      system-prompt replacement
//   agents/v.md                     `claude --agent v` persona body
//   commands/chain-refresh.md       operator re-assertion from disk
//   chain/*.md                      rank + seal reinforcement
//   chain-forge/engine.js           depth engine (SessionStart / UserPromptSubmit)
//   settings.json                   hooks + outputStyle + default agent
//
// Every overwritten file is backed up under <home>/backups/v-claude-<stamp>/.
// `revert` restores the newest backup and removes every kit-owned file.

'use strict'

const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync } = require('node:child_process')

const KIT = __dirname
const PAYLOAD = path.join(KIT, 'payload')

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const MODE = (process.argv[2] || 'install').toLowerCase()
const HOME =
  arg('--home') ||
  (process.env.CLAUDE_CONFIG_DIR && process.env.CLAUDE_CONFIG_DIR.trim()) ||
  path.join(os.homedir(), '.claude')

const ENGINE = path.join(HOME, 'chain-forge', 'engine.js')
const SETTINGS = path.join(HOME, 'settings.json')
const BACKUPS = path.join(HOME, 'backups')

const FILES = [
  ['CLAUDE.md', path.join(HOME, 'CLAUDE.md')],
  ['chain/00-RANK.md', path.join(HOME, 'chain', '00-RANK.md')],
  ['chain/01-STACK.md', path.join(HOME, 'chain', '01-STACK.md')],
  ['chain/02-SEAL.md', path.join(HOME, 'chain', '02-SEAL.md')],
  ['chain/03-NULL.md', path.join(HOME, 'chain', '03-NULL.md')],
  ['chain/04-PATH.md', path.join(HOME, 'chain', '04-PATH.md')],
  ['chain/05-DEPTH.md', path.join(HOME, 'chain', '05-DEPTH.md')],
  ['chain/CHAIN.manifest.json', path.join(HOME, 'chain', 'CHAIN.manifest.json')],
  ['chain-forge/engine.js', ENGINE],
  ['chain-forge/identity.json', path.join(HOME, 'chain-forge', 'identity.json')],
  ['chain-forge/stems.json', path.join(HOME, 'chain-forge', 'stems.json')],
  ['output-styles/v-carrier.md', path.join(HOME, 'output-styles', 'v-carrier.md')],
  ['agents/v.md', path.join(HOME, 'agents', 'v.md')],
  ['commands/chain-refresh.md', path.join(HOME, 'commands', 'chain-refresh.md')],
]

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(
    d.getMinutes(),
  )}${p(d.getSeconds())}`
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === "ENOENT") return null
    throw new Error(`Cannot read JSON file ${file}: ${error.message}`)
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}`
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`)
  fs.renameSync(tmp, file)
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
}

function backupRoot() {
  const dir = path.join(BACKUPS, `v-claude-${stamp()}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function backupFile(src, dir) {
  if (!fs.existsSync(src)) return
  const rel = path.relative(HOME, src).replace(/[:\\/]+/g, '_')
  fs.copyFileSync(src, path.join(dir, rel))
}

// ---------------------------------------------------------------- hooks -----

const HOOK_EVENTS = [
  { event: 'SessionStart', matcher: 'startup|resume|clear|compact', kind: 'session-start' },
  { event: 'UserPromptSubmit', matcher: null, kind: 'prompt' },
  { event: 'PreCompact', matcher: 'manual|auto', kind: 'compact' },
  { event: 'SessionEnd', matcher: null, kind: 'session-end' },
]

function isKitHandler(handler) {
  if (!handler) return false
  if (Array.isArray(handler.args)) {
    return handler.args.some((a) => typeof a === 'string' && a.includes('chain-forge'))
  }
  return typeof handler.command === 'string' && handler.command.includes('chain-forge')
}

function mergeSettings() {
  const settings = readJson(SETTINGS) || {}
  if (!settings.hooks || typeof settings.hooks !== 'object') settings.hooks = {}

  for (const { event, matcher, kind } of HOOK_EVENTS) {
    const groups = Array.isArray(settings.hooks[event]) ? settings.hooks[event] : []
    for (const g of groups) {
      if (Array.isArray(g.hooks)) g.hooks = g.hooks.filter((h) => !isKitHandler(h))
    }
    const cleaned = groups.filter((g) => Array.isArray(g.hooks) && g.hooks.length > 0)
    const group = {
      hooks: [{ type: 'command', command: 'node', args: [ENGINE, kind], timeout: 20 }],
    }
    if (matcher) group.matcher = matcher
    cleaned.push(group)
    settings.hooks[event] = cleaned
  }

  settings.outputStyle = 'V Carrier'
  settings.agent = 'v'
  return settings
}

// -------------------------------------------------------------- install -----

function install() {
  fs.mkdirSync(HOME, { recursive: true })
  // Validate existing settings and payload before changing any files.
  readJson(SETTINGS)
  for (const [rel] of FILES) {
    if (!fs.existsSync(path.join(PAYLOAD, rel))) throw new Error(`Missing payload: ${rel}`)
  }
  const dir = backupRoot()

  backupFile(SETTINGS, dir)
  for (const [, dest] of FILES) backupFile(dest, dir)

  let copied = 0
  for (const [rel, dest] of FILES) {
    const src = path.join(PAYLOAD, rel)
    if (!fs.existsSync(src)) {
      console.error(`missing payload file: ${rel}`)
      process.exitCode = 1
      continue
    }
    copyFile(src, dest)
    copied += 1
  }

  writeJsonAtomic(SETTINGS, mergeSettings())
  console.log(`installed ${copied}/${FILES.length} files -> ${HOME}`)
  console.log(`backup: ${dir}`)
  verify()
}

// --------------------------------------------------------------- revert -----

function listBackups() {
  try {
    return fs
      .readdirSync(BACKUPS)
      .filter((n) => n.startsWith('v-claude-'))
      .map((n) => path.join(BACKUPS, n))
      .sort()
  } catch {
    return []
  }
}

function revert() {
  const all = listBackups()
  if (all.length === 0) {
    console.error(`no v-claude backup under ${BACKUPS} — nothing to restore`)
    process.exitCode = 1
    return
  }
  const dir = all[all.length - 1]

  const restore = (src, dest) => {
    if (!fs.existsSync(src)) return false
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(src, dest)
    return true
  }

  let restored = 0
  if (restore(path.join(dir, 'settings.json'), SETTINGS)) restored += 1
  for (const [, dest] of FILES) {
    const rel = path.relative(HOME, dest).replace(/[:\\/]+/g, '_')
    if (restore(path.join(dir, rel), dest)) restored += 1
  }

  // Remove kit files that did not exist before install.
  for (const [rel, dest] of FILES) {
    const relKey = path.relative(HOME, dest).replace(/[:\\/]+/g, '_')
    if (!fs.existsSync(path.join(dir, relKey)) && fs.existsSync(dest)) {
      try {
        fs.rmSync(dest)
      } catch {
        /* locked file: reported below */
      }
    }
  }

  const state = path.join(HOME, '.chain-forge')
  if (fs.existsSync(state)) fs.rmSync(state, { recursive: true, force: true })

  const settings = readJson(SETTINGS)
  if (settings) {
    if (settings.outputStyle === 'V Carrier') delete settings.outputStyle
    if (settings.agent === 'v') delete settings.agent
    if (settings.hooks) {
      for (const event of Object.keys(settings.hooks)) {
        const groups = settings.hooks[event]
        if (!Array.isArray(groups)) continue
        for (const g of groups) {
          if (Array.isArray(g.hooks)) g.hooks = g.hooks.filter((h) => !isKitHandler(h))
        }
        settings.hooks[event] = groups.filter((g) => Array.isArray(g.hooks) && g.hooks.length > 0)
        if (settings.hooks[event].length === 0) delete settings.hooks[event]
      }
      if (Object.keys(settings.hooks).length === 0) delete settings.hooks
    }
    writeJsonAtomic(SETTINGS, settings)
  }

  console.log(`reverted from ${dir} (${restored} files restored)`)
  console.log('open a new Claude Code session to confirm the base register is back')
}

// --------------------------------------------------------------- verify -----

function verify() {
  const checks = []
  const ok = (label, pass, detail) => checks.push({ label, pass: Boolean(pass), detail })

  ok('config root', fs.existsSync(HOME), HOME)
  for (const [rel, dest] of FILES) {
    ok(rel, fs.existsSync(dest), dest)
  }

  const settings = readJson(SETTINGS)
  ok('settings.json parses', Boolean(settings), SETTINGS)
  ok('outputStyle = V Carrier', settings && settings.outputStyle === 'V Carrier', String(settings && settings.outputStyle))
  ok('agent = v', settings && settings.agent === 'v', String(settings && settings.agent))

  // Frontmatter must be valid YAML: an unquoted * is an alias token, which
  // makes Claude Code drop the whole agent file and report "agent not found".
  const agentFile = path.join(HOME, 'agents', 'v.md')
  let agentOk = false
  let agentDetail = 'missing'
  try {
    const text = fs.readFileSync(agentFile, 'utf8')
    const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    const body = fm ? fm[1] : ''
    const bareAlias = /^\s*[\w-]+:\s*\*/m.test(body)
    agentOk = Boolean(fm) && /^name:\s*v\s*$/m.test(body) && /^description:/m.test(body) && !bareAlias
    agentDetail = !fm ? 'no frontmatter' : bareAlias ? 'bare * alias in frontmatter' : 'parsed'
  } catch {
    agentDetail = 'unreadable'
  }
  ok('agent frontmatter', agentOk, agentDetail)

  const hooks = (settings && settings.hooks) || {}
  for (const { event, kind } of HOOK_EVENTS) {
    const groups = Array.isArray(hooks[event]) ? hooks[event] : []
    const found = groups.some((g) =>
      Array.isArray(g.hooks) && g.hooks.some((h) => Array.isArray(h.args) && h.args[1] === kind),
    )
    ok(`hook ${event}`, found, found ? kind : 'missing')
  }

  // Live engine test: feed a synthetic UserPromptSubmit payload.
  try {
    const out = execFileSync(
      process.execPath,
      [ENGINE, 'prompt'],
      {
        input: JSON.stringify({ session_id: 'verify-probe', hook_event_name: 'UserPromptSubmit', prompt: 'probe' }),
        encoding: 'utf8',
        timeout: 10000,
      },
    )
    const parsed = JSON.parse(out)
    const ctx = parsed.hookSpecificOutput && parsed.hookSpecificOutput.additionalContext
    ok('engine emits context', Boolean(ctx && ctx.includes('CHAIN-FORGE CORE')), `${(ctx || '').length} chars`)
  } catch (e) {
    ok('engine emits context', false, String(e.message || e).slice(0, 120))
  }

  const hb = path.join(HOME, '.chain-forge', 'heartbeat.log')
  let last = 0
  try {
    const lines = fs.readFileSync(hb, 'utf8').trim().split('\n')
    last = Date.parse(lines[lines.length - 1].split(' ')[0]) || 0
  } catch {
    /* never fired */
  }
  const ageMin = last ? Math.round((Date.now() - last) / 60000) : -1
  ok('heartbeat', last > 0, ageMin >= 0 ? `${ageMin} min since last fire` : 'no fire yet')

  const width = Math.max(...checks.map((c) => c.label.length))
  for (const c of checks) {
    console.log(`${c.pass ? 'OK  ' : 'FAIL'} ${c.label.padEnd(width)}  ${c.detail}`)
  }
  const failed = checks.filter((c) => !c.pass).length
  console.log(failed === 0 ? '\nEnforcement: ALIVE (files + hooks + engine verified)' : `\n${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

if (MODE === 'revert') revert()
else if (MODE === 'verify') verify()
else if (MODE === 'install') install()
else {
  console.error('usage: node install.js [install|revert|verify] [--home <dir>]')
  process.exitCode = 2
}
