import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register, SessionUsage, ToolCallInput } from 'claude-code'

import type { AgentSnap, BrainState, FileChange, LiveCall, MainState, PaneTab, PeerSession, UsageSnap } from '../types'
import { CHARACTERS, DEFAULT_CHARACTER, MIX, characterById } from './characters'
import type { CharacterData, Size, ToolKind } from './characters/types'
import { diffOf, drawDiff } from './diff'
import {
  BAND_CLIENT_KEY,
  PANE_CLIENT_KEY,
  SPINNER_CLIENT_KEY,
  actionChainOf,
  drawAgents,
  drawBand,
  drawTabs,
  isActive,
  PANE_THEME,
} from './view'
import type { FileRow, Phase, PeerRow, Row, ViewData } from './view'

const PANE = 'agent-watch'
const TITLE = 'Agents'
const POLL_MS = 1000
const PEER_POLL_MS = 3000
/** The usage is pushed after each turn; this keeps its reset countdowns fresh meanwhile. */
const USAGE_POLL_MS = 60_000
/** How much of another session's transcript, from its end, is read for its latest activity. */
const TAIL_BYTES = 64 * 1024
const FILE_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
const MAX_FINISHED = 6
/** Diffs kept: for one file, and in all by count and by characters. */
const MAX_FILE_PATCHES = 20
const MAX_PATCHES = 200
const MAX_PATCH_CHARS = 400_000
const STALE_CALL_MS = 15 * 60_000
const DIAGNOSE = 'mcp__agent-watch__diagnose'

// Bump a tag when that value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const agents = atom({ plugin: 'agent-watch', key: 'agents' } as const, [], {
  shape: 'agents-1',
})
const calls = atom({ plugin: 'agent-watch', key: 'calls' } as const, [], {
  shape: 'calls-2',
})
const main = atom(
  { plugin: 'agent-watch', key: 'main' } as const,
  { isBusy: false, since: 0 },
  { shape: 'main-1' },
)
const files = atom({ plugin: 'agent-watch', key: 'files' } as const, [], { shape: 'files-1' })
/** Each edit of those files as a diff, the latest last. */
const patches = atom({ plugin: 'agent-watch', key: 'patches' } as const, [], { shape: 'patches-1' })
const page = atom({ plugin: 'agent-watch', key: 'page' } as const, { tab: 'dashboard', file: '' }, { shape: 'page-2' })
const peers = atom({ plugin: 'agent-watch', key: 'peers' } as const, [], { shape: 'peers-2' })
const NO_USAGE: UsageSnap = {
  at: 0,
  model: '',
  tokens: 0,
  window: 0,
  percent: -1,
  autoCompactAt: 0,
  categories: [],
  limits: [],
  costUsd: -1,
}
const usage = atom({ plugin: 'agent-watch', key: 'usage' } as const, NO_USAGE, { shape: 'usage-1' })

/**
 * The context window and the plan's usage, as /context and the status line
 * have them. The breakdown is the local estimate (`summary`), which sends no
 * request; without a session bound it is left out.
 */
async function measureUsage($: EngineInterface): Promise<UsageSnap> {
  let got: SessionUsage
  try {
    got = await $.session.usage({ breakdown: 'summary', columns: 40 })
  } catch {
    got = await $.session.usage()
  }
  const at = await $.clock.now()
  const { context } = got
  const parts = context.breakdown
  const limits = got.rateLimits.map(limit => ({
    kind: limit.kind,
    percent: limit.percentUsed,
    resetsAt: limit.resetsAt ?? '',
  }))
  const costUsd = got.cost?.usd ?? -1
  if (parts === undefined) {
    return {
      ...NO_USAGE,
      at,
      tokens: context.tokens ?? 0,
      window: context.window,
      percent: context.percent ?? -1,
      limits,
      costUsd,
    }
  }
  // The breakdown's own figures, as /context prints them: against the compaction window.
  return {
    at,
    model: parts.model,
    tokens: parts.totalTokens,
    window: parts.rawMaxTokens,
    percent: context.tokens === undefined && parts.totalTokens === 0 ? -1 : parts.percentage,
    autoCompactAt: parts.isAutoCompactEnabled ? (parts.autoCompactThreshold ?? 0) : 0,
    categories: parts.categories
      .filter(part => !part.isDeferred && part.tokens > 0)
      .map(part => ({ name: part.name, tokens: part.tokens, color: part.color, kind: part.kind })),
    limits,
    costUsd,
  }
}

const brain = atom(
  { plugin: 'agent-watch', key: 'brain' } as const,
  { model: '', effort: '', source: '' },
  { shape: 'brain-1' },
)

/** Writes the model and effort when they changed. */
async function noteBrain($: EngineInterface, next: BrainState): Promise<void> {
  const now = await read($, brain)
  if (now.model === next.model && now.effort === next.effort && now.source === next.source) return
  await update($, brain, () => next)
  logChange($, 'brain', `${next.model} effort=${next.effort} (${next.source})`)
}

/** The effort the settings give `model`: its `modelSettings` entry, else `effortLevel`. */
async function effortSetFor($: EngineInterface, model: string): Promise<string> {
  try {
    const merged = (await $.settings.read()) as unknown as Record<string, unknown>
    const per = (merged.modelSettings ?? {}) as Record<string, { effortLevel?: unknown } | undefined>
    const key = Object.keys(per).find(name => name === model || name.includes(model) || model.includes(name))
    const level = (key === undefined ? undefined : per[key]?.effortLevel) ?? merged.effortLevel
    return typeof level === 'string' || typeof level === 'number' ? String(level) : ''
  } catch {
    return ''
  }
}

/** Before any request: the model `/model` shows and the effort the settings give it. */
async function guessBrain($: EngineInterface): Promise<void> {
  if ((await read($, brain)).source === 'request') return
  const model = await $.session.model()
  await noteBrain($, { model, effort: await effortSetFor($, model), source: 'settings' })
}

let isMeasuring = false
async function refreshUsage($: EngineInterface): Promise<void> {
  if (isMeasuring) return
  isMeasuring = true
  try {
    const snap = await measureUsage($)
    await update($, usage, () => snap)
  } catch (error) {
    logChange($, 'usage error', errText(error))
  } finally {
    isMeasuring = false
  }
  try {
    await guessBrain($)
  } catch (error) {
    logChange($, 'brain error', errText(error))
  }
}

// ---------------------------------------------------------------------------
// Diagnostics: a log file beside the mods folder (outside it, so writing it
// never reloads the mod), and the `diagnose` tool that reports what the mod sees.

const logLines: string[] = []
const lastSeen: Record<string, string> = {}
let logPath = ''
let writing: Promise<void> = Promise.resolve()

function stamp(): string {
  try {
    return new Date().toISOString().slice(11, 23)
  } catch {
    return String(Math.round(performance.now()))
  }
}

function log($: EngineInterface, line: string): void {
  logLines.push(`${stamp()} ${line}`)
  if (logLines.length > 300) logLines.splice(0, logLines.length - 300)
  if (logPath.length === 0) return
  const text = `${logLines.join('\n')}\n`
  const path = logPath
  writing = writing.then(() => $.fs.write(path, text)).catch(() => {})
}

/** Logs a line only when `what` changed since the last line under `topic`. */
function logChange($: EngineInterface, topic: string, what: string): void {
  if (lastSeen[topic] === what) return
  lastSeen[topic] = what
  log($, `${topic}: ${what}`)
}

function errText(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

// ---------------------------------------------------------------------------

const PALETTE = [
  'suggestion',
  'permission',
  'planMode',
  'autoAccept',
  'ide',
  'remember',
  'merged',
  'bashBorder',
]

function colorOf(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length] ?? 'suggestion'
}

const isLiveStatus = (status: string): boolean =>
  status === 'running' || status === 'pending' || status === 'waiting'

function oneLine(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

type CallInfo = { kind: ToolKind; verb: string; detail: string }

/**
 * What a tool call is doing: its kind (which `work.<kind>` action the
 * character plays), a verb and a few words. A new tool kind starts here.
 */
function describeCall(e: ToolCallInput): CallInfo {
  const tool = String(e.tool)
  const args = e as unknown as Record<string, unknown>
  const arg = (key: string): string => {
    const value = args[key]
    return typeof value === 'string' ? value : ''
  }

  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return { kind: 'run', verb: '執行', detail: oneLine(arg('description') || arg('command')) }
    case 'Read':
      return { kind: 'read', verb: '讀取', detail: baseName(arg('file_path')) }
    case 'Edit':
    case 'MultiEdit':
      return { kind: 'edit', verb: '編輯', detail: baseName(arg('file_path')) }
    case 'Write':
      return { kind: 'edit', verb: '寫入', detail: baseName(arg('file_path')) }
    case 'NotebookEdit':
      return { kind: 'edit', verb: '編輯', detail: baseName(arg('notebook_path')) }
    case 'Grep':
      return { kind: 'search', verb: '搜尋', detail: oneLine(arg('pattern')) }
    case 'Glob':
      return { kind: 'search', verb: '找檔案', detail: oneLine(arg('pattern')) }
    case 'ToolSearch':
      return { kind: 'search', verb: '找工具', detail: oneLine(arg('query')) }
    case 'WebFetch':
      return { kind: 'web', verb: '瀏覽', detail: hostOf(arg('url')) }
    case 'WebSearch':
      return { kind: 'web', verb: '上網搜尋', detail: oneLine(arg('query')) }
    case 'Agent':
    case 'Task':
      return {
        kind: 'agent',
        verb: '派工',
        detail: oneLine([arg('subagent_type'), arg('description')].filter(Boolean).join(' - ')),
      }
    case 'SendMessage':
      return { kind: 'talk', verb: '傳訊息', detail: oneLine(arg('summary')) }
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate':
      return { kind: 'plan', verb: '規劃', detail: '更新待辦清單' }
    case 'AskUserQuestion':
      return { kind: 'ask', verb: '提問', detail: '等你回答' }
    case 'Skill':
      return { kind: 'other', verb: '技能', detail: arg('skill') }
    default: {
      if (tool.startsWith('mcp__')) {
        const [, server = '', name = tool] = tool.split('__')
        return { kind: 'other', verb: name, detail: server }
      }
      return { kind: 'other', verb: tool, detail: '' }
    }
  }
}

// ---------------------------------------------------------------------------
// Files this session changed

/** Lines a file tool's result added and removed, from its structured patch. */
function patchCounts(result: unknown): { added: number; removed: number; isNew: boolean } {
  const given = (result ?? {}) as { structuredPatch?: unknown; type?: unknown; content?: unknown }
  let added = 0
  let removed = 0
  for (const hunk of Array.isArray(given.structuredPatch) ? given.structuredPatch : []) {
    const lines = (hunk as { lines?: unknown } | null)?.lines
    for (const line of Array.isArray(lines) ? lines : []) {
      if (typeof line !== 'string') continue
      if (line.startsWith('+')) added++
      else if (line.startsWith('-')) removed++
    }
  }
  const isNew = given.type === 'create'
  if (isNew && added === 0 && typeof given.content === 'string') added = given.content.split('\n').length
  return { added, removed, isNew }
}

function pathOfCall(e: ToolCallInput): string {
  const args = e as unknown as Record<string, unknown>
  const value = args.file_path ?? args.notebook_path
  return typeof value === 'string' ? value : ''
}

/** One path however it was spelled: Windows paths ignore case and slash direction. */
const pathKey = (path: string): string => path.replace(/\//g, '\\').toLowerCase()

/** Adds a file tool's change to the list, the latest first. */
async function recordFile($: EngineInterface, e: ToolCallInput, result: unknown): Promise<void> {
  const path = pathOfCall(e)
  if (path.length === 0) return
  try {
    const counts = patchCounts(result)
    const now = await $.clock.now()
    const by =
      e.agentId === undefined
        ? '主對話'
        : oneLine((await read($, agents)).find(snap => snap.id === e.agentId)?.description ?? 'subagent', 12)
    await update($, files, list => {
      const before = list.find(file => pathKey(file.path) === pathKey(path))
      const change: FileChange = {
        path,
        added: (before?.added ?? 0) + counts.added,
        removed: (before?.removed ?? 0) + counts.removed,
        edits: (before?.edits ?? 0) + 1,
        isNew: (before?.isNew ?? false) || counts.isNew,
        lastAt: now,
        by,
      }
      return [change, ...list.filter(file => pathKey(file.path) !== pathKey(path))].slice(0, 100)
    })
    const key = pathKey(path)
    await update($, patches, list => {
      const own = list.filter(patch => patch.key === key)
      const oldest = own.length >= MAX_FILE_PATCHES ? own[0] : undefined
      const kept = [...list.filter(patch => patch !== oldest), { key, by, ...diffOf(result) }].slice(-MAX_PATCHES)
      let chars = kept.reduce((sum, patch) => sum + patch.source.length, 0)
      while (chars > MAX_PATCH_CHARS && kept.length > 1) chars -= kept.shift()?.source.length ?? 0
      return kept
    })
  } catch (error) {
    logChange($, 'file record failed', errText(error))
  }
}

/** Turns the pane to a tab, from its top; `file` picks the diff tab's file, else the one picked stays. */
async function turnTo($: EngineInterface, tab: PaneTab, file?: string): Promise<void> {
  await update($, page, before => ({ tab, file: file ?? before.file }))
  try {
    await $.ui.scroll({ in: PANE, to: 'start' })
  } catch (error) {
    logChange($, 'pane scroll failed', errText(error))
  }
}

// ---------------------------------------------------------------------------
// Other sessions on this machine
//
// Claude Code keeps a registry file per running session in ~/.claude/sessions
// (`<pid>.json`: id, name, folder, busy or idle), beside `.key` files that hold
// keys and are never opened here. A session's latest activity is read from the
// end of its transcript, ~/.claude/projects/<folder>/<session id>.jsonl.

/** Claude Code's own folder (~/.claude): the mod's folder lives inside it (mods/ or dev-mods/). */
const claudeDirOf = ($: EngineInterface): string => $.plugin.root.replace(/([\\/]\.claude)[\\/].*$/i, '$1')

/** A folder with the home folder shown as `~`. */
function placeOf(claudeDir: string, path: string): string {
  const home = claudeDir.replace(/[\\/]\.claude$/i, '')
  return home.length > 0 && path.toLowerCase().startsWith(home.toLowerCase()) ? `~${path.slice(home.length)}` : path
}

type Registry = {
  sessionId?: unknown
  cwd?: unknown
  name?: unknown
  status?: unknown
  kind?: unknown
  spare?: unknown
  parkedJobId?: unknown
  statusUpdatedAt?: unknown
}

type TranscriptRecord = { type?: unknown; isMeta?: unknown; message?: { content?: unknown } }

/**
 * What a transcript's end says: the latest tool call since the latest prompt
 * (while the session is busy), and that prompt.
 */
export function activityIn(
  text: string,
  isCut: boolean,
  isBusy: boolean,
): { doing: string; prompt: string; toolKind: string } {
  const lines = text.split('\n')
  if (isCut) lines.shift()
  let doing = ''
  let toolKind = ''
  let prompt = ''
  for (let i = lines.length - 1; i >= 0 && prompt === ''; i--) {
    const line = lines[i]?.trim() ?? ''
    if (line.length === 0) continue
    let record: TranscriptRecord
    try {
      record = JSON.parse(line) as TranscriptRecord
    } catch {
      continue
    }
    const content = record.message?.content
    if (record.type === 'assistant' && doing === '' && isBusy && Array.isArray(content)) {
      for (let j = content.length - 1; j >= 0; j--) {
        const block = content[j] as { type?: unknown; name?: unknown; input?: unknown } | null
        if (block?.type === 'tool_use' && typeof block.name === 'string') {
          const input = typeof block.input === 'object' && block.input !== null ? block.input : {}
          const info = describeCall({ tool: block.name, ...input } as unknown as ToolCallInput)
          doing = info.detail.length > 0 ? `${info.verb} ${info.detail}` : info.verb
          toolKind = info.kind
          break
        }
      }
    }
    if (record.type === 'user' && record.isMeta !== true) {
      const said =
        typeof content === 'string'
          ? content
          : Array.isArray(content)
            ? content
                .map(block => (block as { type?: unknown; text?: unknown } | null))
                .filter(block => block?.type === 'text' && typeof block.text === 'string')
                .map(block => block?.text as string)
                .join(' ')
            : ''
      const words = oneLine(said, 60)
      if (words.length > 0 && !words.startsWith('<')) prompt = words
    }
  }
  if (isBusy && doing === '') doing = '思考中'
  return { doing, prompt, toolKind }
}

async function tailOf($: EngineInterface, claudeDir: string, id: string, cwd: string, isBusy: boolean) {
  const slug = cwd.replace(/[^A-Za-z0-9]/g, '-')
  const first = slug.charAt(0)
  const swapped = (first === first.toUpperCase() ? first.toLowerCase() : first.toUpperCase()) + slug.slice(1)
  for (const folder of [slug, swapped]) {
    const path = `${claudeDir}/projects/${folder}/${id}.jsonl`
    try {
      if (!(await $.fs.exists(path))) continue
      const { size } = await $.fs.stat(path)
      const offset = Math.max(0, size - TAIL_BYTES)
      const text = await $.fs.read(path, { offset, length: size - offset })
      return activityIn(text, offset > 0, isBusy)
    } catch {
      break
    }
  }
  return { doing: isBusy ? '思考中' : '', prompt: '', toolKind: '' }
}

/** Every other session's registry entry, with its latest activity: busy ones first. */
async function readPeers($: EngineInterface, claudeDir: string, ownId: string): Promise<PeerSession[]> {
  const dir = `${claudeDir}/sessions`
  const found: PeerSession[] = []
  for (const entry of await $.fs.list(dir)) {
    // Only the `<pid>.json` registry files: the `.key` files beside them hold keys.
    if (entry.kind !== 'file' || !entry.name.endsWith('.json')) continue
    let registry: Registry
    try {
      registry = JSON.parse(await $.fs.read(`${dir}/${entry.name}`)) as Registry
    } catch {
      continue
    }
    const id = typeof registry.sessionId === 'string' ? registry.sessionId : ''
    // Not this session, not a spare process kept warm, not a terminal that
    // hosts a session listed on its own (a parked job).
    if (id.length === 0 || id === ownId || registry.spare === true || typeof registry.parkedJobId === 'string') continue
    const cwd = typeof registry.cwd === 'string' ? registry.cwd : ''
    const status = typeof registry.status === 'string' ? registry.status : ''
    const activity = await tailOf($, claudeDir, id, cwd, status === 'busy')
    found.push({
      id,
      name: typeof registry.name === 'string' && registry.name.length > 0 ? registry.name : id.slice(0, 8),
      cwd,
      status,
      sessionKind: typeof registry.kind === 'string' ? registry.kind : '',
      since: typeof registry.statusUpdatedAt === 'number' ? registry.statusUpdatedAt : 0,
      ...activity,
    })
  }
  return found.sort(
    (a, b) => Number(b.status === 'busy') - Number(a.status === 'busy') || b.since - a.since,
  )
}

/**
 * The characters with only the actions named: a pixel character's every frame
 * is too much to send a surface at once, so a drawing gets what it shows now.
 */
function withActions(cast: CharacterData[], names: Set<string>): CharacterData[] {
  return slimmed(
    cast.map(one => ({
      ...one,
      actions: Object.fromEntries(Object.entries(one.actions).filter(([name]) => names.has(name))),
    })),
  )
}

/**
 * Under a surface's limit for a Client's props (100,000 characters), with room
 * for the rest: while the characters run over, every action keeps every other
 * frame, each kept frame holding on for the one it drops, so it lasts as long.
 */
function slimmed(cast: CharacterData[], budget = 40_000): CharacterData[] {
  let out = cast
  for (let pass = 0; pass < 5 && JSON.stringify(out).length > budget; pass++) {
    out = out.map(one => ({
      ...one,
      actions: Object.fromEntries(
        Object.entries(one.actions).map(([name, action]) => {
          if (action.frames.length <= 1) return [name, action]
          const kept = action.frames
            .filter((_, i) => i % 2 === 0)
            .map((frame, i) => ({ ...frame, ticks: frame.ticks + (action.frames[i * 2 + 1]?.ticks ?? 0) }))
          return [name, { ...action, frames: kept }]
        }),
      ),
    }))
  }
  return out
}

/**
 * The characters this session plays, from the `character` and `size` options:
 * one for everyone, or with `mix`, Clawd for the main conversation and the
 * rest dealt out by agent; each at the size picked.
 */
function castOf(choice: string, size: Size): { characters: CharacterData[]; charOf: (key: string) => number } {
  if (choice === MIX) {
    const characters = [
      characterById(DEFAULT_CHARACTER, size),
      ...CHARACTERS.filter(one => one.id !== DEFAULT_CHARACTER).map(one => characterById(one.id, size)),
    ]
    return {
      characters,
      charOf: key => {
        if (key === 'main') return 0
        let hash = 7
        for (let i = 0; i < key.length; i++) hash = (hash * 33 + key.charCodeAt(i)) | 0
        return Math.abs(hash) % characters.length
      },
    }
  }
  return { characters: [characterById(choice, size)], charOf: () => 0 }
}

function toSnap(agent: AgentInfo, previous: AgentSnap | undefined, now: number): AgentSnap {
  const isFinished = !isLiveStatus(agent.status) && agent.status !== 'idle'
  return {
    id: agent.id,
    type: agent.type,
    name: agent.name ?? '',
    description: agent.description,
    label: agent.label,
    status: agent.status,
    parentId: agent.parentId ?? '',
    startTime: agent.startTime,
    endedAt: isFinished ? previous?.endedAt || now : 0,
    tokens: agent.tokenCount,
    samples: agent.tokenSamples.slice(-9),
  }
}

/** Token growth between the last readings, as bar heights 0..7. */
function sparkOf(samples: number[]): number[] {
  const deltas: number[] = []
  for (let i = 1; i < samples.length; i++) {
    deltas.push(Math.max(0, (samples[i] ?? 0) - (samples[i - 1] ?? 0)))
  }
  const peak = Math.max(0, ...deltas)
  if (peak === 0) return []
  return deltas.map(delta => Math.round((delta / peak) * 7))
}

function activityOf(live: LiveCall[]): Pick<Row, 'kind' | 'verb' | 'detail' | 'more'> {
  const [latest] = live
  if (latest === undefined) return { kind: '', verb: '', detail: '', more: 0 }
  return { kind: latest.kind, verb: latest.verb, detail: latest.detail, more: live.length - 1 }
}

function agentRow(agent: AgentSnap, live: LiveCall[], parent: string, char: number): Row {
  const status = agent.status
  let phase: Phase
  let kind = ''
  let verb = ''
  let detail = ''
  let more = 0
  if (status === 'running') {
    if (live.length > 0) {
      phase = 'tool'
      ;({ kind, verb, detail, more } = activityOf(live))
    } else {
      phase = 'thinking'
      verb = '思考中'
    }
  } else if (status === 'pending') {
    phase = 'waiting'
    verb = '啟動中'
  } else if (status === 'waiting') {
    phase = 'waiting'
    verb = '等待中'
  } else if (status === 'idle') {
    phase = 'idle'
    verb = '閒置'
  } else if (status === 'completed') {
    phase = 'done'
    verb = '完成'
  } else if (status === 'failed') {
    phase = 'failed'
    verb = '失敗'
  } else {
    phase = 'killed'
    verb = '已停止'
  }

  const label = oneLine(agent.label.split('\n')[0] ?? '', 200)
  const title = agent.name.length > 0 ? `${agent.name} (${agent.type})` : agent.type

  return {
    key: agent.id,
    title,
    task: oneLine(agent.description, 80),
    note: label.length > 0 && label !== oneLine(agent.description, 200) ? label : '',
    color: colorOf(agent.id),
    parent,
    phase,
    kind,
    verb,
    detail,
    more,
    startedAt: agent.startTime,
    endedAt: agent.endedAt,
    tokens: agent.tokens,
    spark: phase === 'tool' || phase === 'thinking' ? sparkOf(agent.samples) : [],
    char,
  }
}

export function buildRows(
  list: AgentSnap[],
  live: LiveCall[],
  state: MainState,
  charOf: (key: string) => number = () => 0,
): Row[] {
  const callsOf = (id: string): LiveCall[] =>
    live.filter(call => call.agent === id).sort((a, b) => b.startedAt - a.startedAt)

  const mainCalls = callsOf('main')
  const mainPhase: Phase = mainCalls.length > 0 ? 'tool' : state.isBusy ? 'thinking' : 'idle'
  const mainRow: Row = {
    key: 'main',
    title: '主對話',
    task: '',
    note: '',
    color: 'claude',
    parent: '',
    phase: mainPhase,
    ...(mainPhase === 'tool'
      ? activityOf(mainCalls)
      : { kind: '', verb: mainPhase === 'thinking' ? '思考中' : '等你下指示', detail: '', more: 0 }),
    startedAt: state.isBusy ? state.since : 0,
    endedAt: 0,
    tokens: 0,
    spark: [],
    char: charOf('main'),
  }

  // Each agent branches off the one that started it, or off the main
  // conversation when the main loop did (or its starter is gone).
  const byId = new Map(list.map(agent => [agent.id, agent]))
  const parentOf = (agent: AgentSnap): string =>
    agent.parentId !== agent.id && byId.has(agent.parentId) ? agent.parentId : 'main'

  const working = list
    .filter(agent => isLiveStatus(agent.status) || agent.status === 'idle')
    .sort((a, b) => a.startTime - b.startTime)
  const finished = list
    .filter(agent => !isLiveStatus(agent.status) && agent.status !== 'idle')
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, MAX_FINISHED)

  return [
    mainRow,
    ...[...working, ...finished].map(agent =>
      agentRow(agent, callsOf(agent.id), parentOf(agent), charOf(agent.id)),
    ),
  ]
}

function statusLineOf(rows: Row[]): string | undefined {
  const working = rows.filter(isActive)
  if (working.length === 0) return undefined
  const names = working.map(row => (row.key === 'main' ? row.title : row.task || row.title))
  return `agent-watch: ${working.length} 個工作中（${names.join('、')}）`
}

/** More subagents at work than this are drawn small: large ones would outgrow what a surface takes. */
const MAX_LARGE_SUBAGENTS = 3

export const register: Register = (on, options) => {
  const choice = typeof options.character === 'string' ? options.character : DEFAULT_CHARACTER
  // `small`: each character scaled down, every part kept; `large`: full size.
  const size: Size = options.size === 'large' ? 'large' : 'small'
  const { characters, charOf } = castOf(choice, size)
  // The pane has room: its agents at full size; its rooms small.
  const paneCast = castOf(choice, 'large').characters
  const roomCast = castOf(choice, 'small').characters
  // Subagents: the `subagent` option's character at the `subagentSize` size; a
  // small Clawd unless picked. With many at work they are drawn small anyway.
  const subChoice = typeof options.subagent === 'string' ? options.subagent : DEFAULT_CHARACTER
  const subSize: Size = options.subagentSize === 'large' ? 'large' : 'small'
  const subCastOf = (rows: Row[]): CharacterData[] => {
    const working = rows.filter(row => row.key !== 'main' && isActive(row)).length
    return [characterById(subChoice, working > MAX_LARGE_SUBAGENTS ? 'small' : subSize)]
  }

  on('session.start', async ($, e, next) => {
    const root = $.plugin.root
    log(
      $,
      `session.start: root=${root} character=${choice} size=${size} cast=${characters.map(one => one.id).join(',')} subagent=${subChoice} subagentSize=${subSize}`,
    )

    try {
      const [version, surfaces, surface] = await Promise.all([
        $.session.version(),
        $.session.surfaces(),
        $.session.surface(),
      ])
      log($, `version=${version.version} surface=${String(surface)} surfaces=${JSON.stringify(surfaces)}`)
    } catch (error) {
      log($, `session info failed: ${errText(error)}`)
    }

    let ownId = ''
    try {
      ownId = await $.session.id()
    } catch (error) {
      log($, `session.id failed: ${errText(error)}`)
    }
    // Each session its own log: sessions sharing one file overwrote each other's lines.
    const logName = ownId.length > 0 ? ownId.slice(0, 8) : `unbound-${Math.random().toString(36).slice(2, 8)}`
    logPath = `${claudeDirOf($)}/agent-watch-debug-${logName}.log`

    // A reload can land before the session is bound again; what failed is tried
    // again on the poll's ticks until it takes.
    let hasCommand = false
    let hasTool = false
    let isRegistering = false
    const registerAll = async (): Promise<void> => {
      if (isRegistering) return
      isRegistering = true
      try {
        if (!hasCommand) {
          try {
            await $.command.register({
              name: 'agent-watch',
              description: '開關 Agents 面板：即時看每個 agent 正在做什麼',
            })
            hasCommand = true
            log($, 'command registered: /agent-watch')
          } catch (error) {
            logChange($, 'command.register failed', errText(error))
          }
        }
        if (!hasTool) {
          try {
            await $.tool.register({
              name: 'diagnose',
              description:
                'agent-watch mod diagnostics: reports the surfaces, panes, agent list, the mod state and its recent log lines. Read-only.',
              inputSchema: { type: 'object', properties: {} },
              isDeferred: false,
            })
            hasTool = true
            log($, `tool registered: ${DIAGNOSE}`)
          } catch (error) {
            logChange($, 'tool.register failed', errText(error))
          }
        }
      } finally {
        isRegistering = false
      }
    }
    await registerAll()

    $.ui.toast('agent-watch 已載入：有 agent 工作時，輸入框上方會出現動畫列', { timeoutMs: 8000 })

    void $.ui
      .open({ id: PANE, title: TITLE, columns: 48, backgroundColor: PANE_THEME.background })
      .then(opened => {
        log($, `ui.open at start: ${JSON.stringify(opened)}`)
        if (!opened.isPlaced) {
          $.ui.toast('Agents 面板要較寬的終端機才會自動出現；輸入 /agent-watch 打開它', {
            timeoutMs: 8000,
          })
        }
      })
      .catch(error => log($, `ui.open at start failed: ${errText(error)}`))

    // Poll the agent list; write only when something changed, so the pane
    // redraws on news, while its spinner animates on the surface by itself.
    let lastJson = ''
    let lastStatus: string | undefined
    let isPolling = false
    const poll = async (): Promise<void> => {
      if (isPolling) return
      isPolling = true
      if (!hasCommand || !hasTool) void registerAll()
      try {
        const [list, previous, live, state, now] = await Promise.all([
          $.agent.list(),
          read($, agents),
          read($, calls),
          read($, main),
          $.clock.now(),
        ])
        logChange(
          $,
          'agent.list',
          JSON.stringify(list.map(agent => `${agent.description}:${agent.status}`)),
        )
        const before = new Map(previous.map(snap => [snap.id, snap]))
        const snaps = list.map(agent => toSnap(agent, before.get(agent.id), now))
        const json = JSON.stringify(snaps)
        if (json !== lastJson) {
          lastJson = json
          await update($, agents, () => snaps)
        }

        // Drop calls whose loop is gone (a reload mid-call, an agent stopped).
        const alive = new Set(snaps.filter(snap => isLiveStatus(snap.status)).map(snap => snap.id))
        const kept = live.filter(
          call =>
            (call.agent === 'main' || alive.has(call.agent)) && now - call.startedAt < STALE_CALL_MS,
        )
        if (kept.length !== live.length) {
          const keptIds = new Set(kept.map(call => call.id))
          await update($, calls, list => list.filter(call => keptIds.has(call.id)))
        }

        const status = statusLineOf(buildRows(snaps, kept, state, charOf))
        if (status !== lastStatus) {
          lastStatus = status
          $.ui.status(status)
        }
      } catch (error) {
        logChange($, 'poll error', errText(error))
      } finally {
        isPolling = false
      }
    }
    void poll()
    $.clock.every(POLL_MS, () => void poll())
    log($, 'poll timer started')

    // The other sessions on this machine, every few seconds.
    const claudeDir = claudeDirOf($)
    let lastPeers = ''
    let isReadingPeers = false
    const pollPeers = async (): Promise<void> => {
      if (isReadingPeers) return
      isReadingPeers = true
      try {
        const found = await readPeers($, claudeDir, ownId)
        const json = JSON.stringify(found)
        if (json !== lastPeers) {
          lastPeers = json
          logChange($, 'peers', JSON.stringify(found.map(peer => `${peer.name}:${peer.status}`)))
          await update($, peers, () => found)
        }
      } catch (error) {
        logChange($, 'peers error', errText(error))
      } finally {
        isReadingPeers = false
      }
    }
    void pollPeers()
    $.clock.every(PEER_POLL_MS, () => void pollPeers())

    // The context window and the plan's usage.
    void refreshUsage($)
    $.clock.every(USAGE_POLL_MS, () => void refreshUsage($))

    return next(e)
  })

  // Each request of the main loop: the model and effort it really goes out with.
  // A streaming event: the hook is a generator that passes the response through untouched.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      const effort = e.effort === undefined ? '' : String(e.effort)
      void noteBrain($, { model: e.model, effort, source: 'request' }).catch(error =>
        logChange($, 'brain error', errText(error)),
      )
    }
    return yield* next(e)
  })

  // The engine measured the session (after a turn, or a rate-limit window moved).
  on('session.measure', async ($, e, next) => {
    void refreshUsage($)
    return next(e)
  })

  on('command.run', { command: 'agent-watch' }, async $ => {
    const panes = await $.ui.panes()
    log($, `/agent-watch: panes=${JSON.stringify(panes)}`)
    const pane = panes.find(one => one.id === PANE)
    if (pane !== undefined && pane.isShown) {
      await $.ui.close({ id: PANE })
      return { text: '已關閉 Agents 面板。輸入 /agent-watch 可再打開。' }
    }
    await update($, page, () => ({ tab: 'dashboard' as const, file: '' }))
    const opened = await $.ui.open({ id: PANE, title: TITLE, columns: 48, backgroundColor: PANE_THEME.background })
    log($, `/agent-watch: open=${JSON.stringify(opened)}`)
    return {
      text: opened.isPlaced ? '已打開 Agents 面板。' : `Agents 面板還沒顯示：${opened.reason}`,
    }
  })

  // The main conversation's turn: thinking between tool calls, idle after.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        const now = await $.clock.now()
        await update($, main, () => ({ isBusy: true, since: now }))
        log($, 'turn.start (main)')
      } catch (error) {
        log($, `turn.start failed: ${errText(error)}`)
      }
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        await update($, main, state => ({ ...state, isBusy: false }))
        await update($, calls, list => list.filter(call => call.agent !== 'main'))
        log($, 'turn.complete (main)')
      } catch (error) {
        log($, `turn.complete failed: ${errText(error)}`)
      }
    }
    return next(e)
  })

  on('tool.run', { tool: /^mcp__agent-watch__diagnose$/ }, async $ => {
    const report: Record<string, unknown> = { logPath }
    const take = async (key: string, work: () => Promise<unknown>): Promise<void> => {
      try {
        report[key] = await work()
      } catch (error) {
        report[key] = `failed: ${errText(error)}`
      }
    }
    await take('version', () => $.session.version())
    await take('surface', () => $.session.surface())
    await take('surfaces', () => $.session.surfaces())
    await take('panes', () => $.ui.panes())
    await take('agentList', async () =>
      (await $.agent.list()).map(agent => ({
        description: agent.description,
        type: agent.type,
        status: agent.status,
        hasRow: agent.hasRow,
      })),
    )
    await take('mainState', () => read($, main))
    await take('liveCalls', () => read($, calls))
    await take('agentSnaps', async () =>
      (await read($, agents)).map(snap => `${snap.description}:${snap.status}`),
    )
    await take('peers', () => read($, peers))
    await take('usage', () => read($, usage))
    await take('brain', () => read($, brain))
    await take('sessionModel', () => $.session.model())
    await take('files', async () =>
      (await read($, files)).map(file => `${file.path} +${file.added} -${file.removed} by ${file.by}`),
    )
    report.log = logLines.slice(-80)
    return { result: JSON.stringify(report, null, 2) }
  })

  // A tool call that is really running (allowed, past every check), in any loop.
  on('tool.run', async ($, e, next) => {
    if (String(e.tool) === DIAGNOSE) return next(e)
    const { kind, verb, detail } = describeCall(e)
    const call: LiveCall = {
      id: e.tool_use_id,
      agent: e.agentId ?? 'main',
      kind,
      verb,
      detail,
      startedAt: 0,
    }
    try {
      call.startedAt = await $.clock.now()
      await update($, calls, list => [...list.filter(one => one.id !== call.id), call].slice(-100))
    } catch (error) {
      logChange($, 'tool.run write failed', errText(error))
    }
    try {
      const ran = await next(e)
      // A file tool that went through: note the file, with its lines added and removed.
      if (FILE_TOOLS.has(String(e.tool)) && ran.deny === undefined && ran.isError !== true) {
        await recordFile($, e, ran.result)
      }
      return ran
    } finally {
      try {
        await update($, calls, list => list.filter(one => one.id !== call.id))
      } catch (error) {
        logChange($, 'tool.run clear failed', errText(error))
      }
    }
  }).catch(($, e, next) => next(e))

  // What a Client's surface module reports: that it mounted, or an error.
  on('ui.message', async ($, e, next) => {
    const said = (e.data ?? {}) as { kind?: unknown; key?: unknown }
    if (e.component === 'Pane' && said.kind === 'open-diff' && typeof said.key === 'string') {
      await turnTo($, 'diff', said.key)
      return next(e)
    }
    log($, `client ${e.component}/${e.element} on ${e.surface}: ${JSON.stringify(e.data)}`)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const [list, live, state, changed, others, measured, thinker, now, turned, edits] = await Promise.all([
      read($, agents),
      read($, calls),
      read($, main),
      read($, files),
      read($, peers),
      read($, usage),
      read($, brain),
      $.clock.now(),
      read($, page),
      read($, patches),
    ])
    const claudeDir = claudeDirOf($)
    const peerRows: PeerRow[] = others.map(peer => ({
      key: peer.id,
      name: peer.name,
      place: placeOf(claudeDir, peer.cwd),
      isBusy: peer.status === 'busy',
      doing: peer.doing,
      prompt: peer.prompt,
      toolKind: peer.toolKind,
      since: peer.since,
      char: charOf(peer.id),
    }))
    const fileRows: FileRow[] = changed.map(file => ({
      key: pathKey(file.path),
      name: baseName(file.path),
      dir: placeOf(claudeDir, file.path.replace(/[\\/][^\\/]*$/, '')),
      added: file.added,
      removed: file.removed,
      edits: file.edits,
      isNew: file.isNew,
      by: file.by,
      at: file.lastAt,
    }))
    const openFile = (key: string): Promise<void> => turnTo($, 'diff', key)
    const working = list.filter(agent => isLiveStatus(agent.status)).length
    const counts = { diff: fileRows.length, agents: working, sessions: others.length }
    const tabs = drawTabs($.ui.resolve(e), turned.tab, counts, e.props.bodyColumns, tab => turnTo($, tab))
    if (turned.tab === 'diff') {
      const { Box } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          {tabs}
          {drawDiff($.ui.resolve(e), fileRows, turned.file, edits, e.props.bodyColumns, openFile)}
        </Box>
      )
    }
    const paneRows = buildRows(list, live, state, charOf)
    const data: ViewData = {
      mode: 'pane',
      tab: turned.tab,
      peers: peerRows,
      files: fileRows,
      usage: measured,
      brain: thinker,
      rows: paneRows,
      characters: withActions(paneCast, new Set(['idle', ...paneRows.flatMap(actionChainOf)])),
      subCharacters: withActions(subCastOf(paneRows), new Set(['idle', ...paneRows.flatMap(actionChainOf)])),
      peerCharacters: withActions(
        roomCast,
        new Set(['idle', 'sleep', 'wait', 'think', 'work', ...peerRows.map(peer => `work.${peer.toolKind}`)]),
      ),
      now,
      columns: e.props.bodyColumns,
      maxRows: e.props.scroll.bodyRows,
    }
    logChange(
      $,
      'render Pane',
      `surface=${e.surface} placement=${e.props.placement} cols=${e.props.bodyColumns} rows=${data.rows.length}`,
    )

    if (e.surface === 'terminal' || e.surface === 'desktop') {
      const { Box, Client } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          {tabs}
          <Client key={PANE_CLIENT_KEY} module="./view.tsx" props={data} width="100%" />
        </Box>
      )
    }
    const { Box } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {tabs}
        {drawAgents($.ui.resolve(e), data, 0, openFile)}
      </Box>
    )
  })

  // The band above the prompt: only while the session is idle and agents still
  // work. During a turn the main screen's working line shows the whole tree
  // (the Spinner hook below), so the band steps aside rather than say it twice.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const [list, live, state, now] = await Promise.all([
      read($, agents),
      read($, calls),
      read($, main),
      $.clock.now(),
    ])
    const rows = buildRows(list, live, state, charOf)
    const working = rows.filter(row => row.key !== 'main' && isActive(row)).length
    logChange(
      $,
      'render AbovePrompt',
      `surface=${e.surface} survey=${e.props.hasSurvey} collapsed=${e.props.isCollapsed} cols=${e.props.bodyColumns} maxRows=${e.props.maxRows} busy=${state.isBusy} working=${working}`,
    )
    if (e.props.hasSurvey || state.isBusy || working === 0) return next(e)

    const data: ViewData = {
      mode: 'band',
      tab: 'dashboard',
      peers: [],
      files: [],
      usage: null,
      brain: null,
      peerCharacters: [],
      rows,
      characters: withActions(characters, new Set(['idle', ...rows.flatMap(actionChainOf)])),
      subCharacters: withActions(subCastOf(rows), new Set(['idle', ...rows.flatMap(actionChainOf)])),
      now,
      columns: e.props.bodyColumns,
      maxRows: e.props.maxRows,
    }
    if (e.surface === 'terminal' || e.surface === 'desktop') {
      const { Client } = $.ui.resolve(e)
      return <Client key={BAND_CLIENT_KEY} module="./view.tsx" props={data} width="100%" />
    }
    return drawBand($.ui.resolve(e), data, 0)
  })

  // On the main screen, under the line that animates while a turn runs: the
  // session's own character, saying what the turn does, and a line for each
  // other agent at work. The engine's own line stays on top. Terminal only:
  // the desktop's row for it carries the turn's mark.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const engine = await next(e)
    if (e.surface !== 'terminal') return engine

    const [list, live, state, now] = await Promise.all([
      read($, agents),
      read($, calls),
      read($, main),
      $.clock.now(),
    ])
    const rows = buildRows(list, live, state, charOf)
    const own = rows.find(row => row.key === e.requestId) ?? rows[0]
    if (own === undefined) return engine

    // The line shows, so the turn runs: between tool calls say what the
    // model does, as the engine's line knows it.
    const current: Row =
      own.phase === 'tool'
        ? own
        : {
            ...own,
            phase: e.props.mode === 'tool-use' ? 'tool' : 'thinking',
            kind: e.props.mode === 'tool-use' ? 'other' : '',
            verb: TURN_WORDS[e.props.mode],
            detail: '',
            more: 0,
            startedAt: own.startedAt > 0 ? own.startedAt : now,
          }
    const tree = rows.map(row => (row.key === current.key ? current : row))
    const others = tree.filter(row => row.key !== current.key && isActive(row)).length
    logChange($, 'render Spinner', `requestId=${e.requestId} mode=${e.props.mode} others=${others}`)

    const data: ViewData = {
      mode: 'spinner',
      tab: 'dashboard',
      peers: [],
      files: [],
      usage: null,
      brain: null,
      peerCharacters: [],
      rows: tree,
      characters: withActions(characters, new Set(['idle', ...tree.flatMap(actionChainOf)])),
      subCharacters: withActions(subCastOf(tree), new Set(['idle', ...tree.flatMap(actionChainOf)])),
      now,
      columns: e.viewport?.columns ?? 80,
      maxRows: 14,
    }
    const { Box, Client } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {engine}
        <Client key={SPINNER_CLIENT_KEY} module="./view.tsx" props={data} width="100%" />
      </Box>
    )
  }).catch(($, e, next) => next(e))
}

/** What a turn does between tool calls, by the working line's `mode`. */
const TURN_WORDS: Record<'requesting' | 'responding' | 'thinking' | 'tool-input' | 'tool-use', string> = {
  requesting: '等待回應',
  responding: '回覆中',
  thinking: '思考中',
  'tool-input': '準備工具',
  'tool-use': '用工具',
}
