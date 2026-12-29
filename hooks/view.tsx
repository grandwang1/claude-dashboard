// The drawings of agent-watch, three of them, each the same tree: the main
// conversation as the trunk and each subagent a branch off whoever started it.
// - `spinner`: on the main screen, under the line that animates while a turn runs;
// - `band`: above the prompt, while the session is idle and agents still work;
// - `pane`: the Agents pane, every agent, finished ones too.
//
// Two ways in: as a `Client` surface module (terminal, desktop), whose default
// export runs on the drawing thread and animates on the surface's frame clock,
// so no hook runs per frame; or as `drawAgents` / `drawBand`, which the hooks
// module calls with frame 0 where a surface has no `Client`.
//
// The characters are data (hooks/characters/), already at the size the person
// picked: this file only plays them. It imports their types alone, so as a
// surface module it needs nothing else at run time.
import type { ClientElements, ClientModule, RenderElement } from 'claude-code'

import type { ActionData, CharacterData, FrameData } from './characters/types'
import type { BrainState, PaneTab, UsageSnap } from '../types'

export type Phase =
  | 'tool'
  | 'thinking'
  | 'waiting'
  | 'idle'
  | 'done'
  | 'failed'
  | 'killed'

export type Row = {
  key: string
  /** The row it branches off: `''` for the main conversation, else `main` or the agent that started it. */
  parent: string
  title: string
  task: string
  note: string
  color: string
  phase: Phase
  /** While a tool runs: its kind (`read`, `run`, ...), naming the `work.<kind>` action. */
  kind: string
  verb: string
  detail: string
  more: number
  startedAt: number
  endedAt: number
  tokens: number
  spark: number[]
  /** Which of `ViewData.characters` plays this agent. */
  char: number
}

/** Another session on this machine, for the pane's first section. */
export type PeerRow = {
  key: string
  name: string
  /** Its working directory, the home folder shown as `~`. */
  place: string
  isBusy: boolean
  /** What it does now (`verb detail`), or ''. */
  doing: string
  /** Its latest prompt, or ''. */
  prompt: string
  /** The kind of tool it runs, which its character acts out; '' when none. */
  toolKind: string
  /** Since when it is busy, or idle; 0 unknown. */
  since: number
  /** Which of `ViewData.characters` sits in its room. */
  char: number
}

/** A file this session changed, for the pane's second section. */
export type FileRow = {
  key: string
  name: string
  dir: string
  added: number
  removed: number
  edits: number
  isNew: boolean
  by: string
  at: number
}

export type ViewData = {
  mode: 'pane' | 'band' | 'spinner'
  /** The pane alone: which tab shows (its diff tab is drawn in diff.tsx). */
  tab: PaneTab
  /** The pane alone: the other sessions, and the files this session changed. */
  peers: PeerRow[]
  files: FileRow[]
  /** The pane alone: the context window and the plan's usage; null elsewhere. */
  usage: UsageSnap | null
  /** The pane alone: the main conversation's model and effort; null elsewhere. */
  brain: BrainState | null
  rows: Row[]
  /** The characters, normalized at the size in force. */
  characters: CharacterData[]
  /** The pane alone: the characters for the other sessions' rooms, smaller. */
  peerCharacters: CharacterData[]
  /** The characters for the subagents, listed small beside the main conversation. */
  subCharacters: CharacterData[]
  now: number
  columns: number
  /** Rows the site may take; the band and the main screen fit their tree to it. */
  maxRows: number
}

type Draw = Pick<ClientElements, 'Box' | 'Text' | 'Button'>

/** Opens a changed file's diff page, by the file's key. */
type OpenFile = (key: string) => void | Promise<void>

// Bump VIEW_VERSION whenever ViewData changes shape. The Client keys carry it,
// so a reload mounts fresh instances instead of feeding new code old props.
const VIEW_VERSION = 18
export const PANE_CLIENT_KEY = `agents-v${VIEW_VERSION}`
export const BAND_CLIENT_KEY = `band-v${VIEW_VERSION}`
export const SPINNER_CLIENT_KEY = `spinner-v${VIEW_VERSION}`

export const TICK = 90
const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const DOTS = ['   ', '.  ', '.. ', '...', ' ..', '  .']
const BARS = '▁▂▃▄▅▆▇█'

// The branches, as Claude Code's own agent list draws them.
const BRANCH = '├─ '
const LAST = '╰─ '
const TRUNK = '│  '
const SPACE = '   '
/** Where the first branches leave the trunk: below the trunk character's feet. */
const ROOT_LEAD = '  '

/** The tallest the band or the main screen's tree grows, so the conversation keeps its room. */
const TREE_MAX_ROWS = 16
/** Nor wider than this, so each agent's time stays near its name. */
const TREE_MAX_COLUMNS = 100

export const isActive = (row: Row): boolean =>
  row.phase === 'tool' || row.phase === 'thinking' || row.phase === 'waiting'

/** The actions a row asks its character for, most specific first; see characters/types.ts. */
export function actionChainOf(row: Row): string[] {
  switch (row.phase) {
    case 'tool':
      return [`work.${row.kind}`, 'work', 'idle']
    case 'thinking':
      return ['think', 'idle']
    case 'waiting':
      return ['wait', 'idle']
    case 'done':
      return ['done', 'idle']
    case 'failed':
      return ['fail', 'idle']
    case 'killed':
      return ['stop', 'idle']
    default:
      return ['idle']
  }
}

export function actionOf(character: CharacterData, row: Row): ActionData | undefined {
  for (const name of actionChainOf(row)) {
    const action = character.actions[name]
    if (action !== undefined && action.frames.length > 0) return action
  }
  return character.actions.idle
}

export function fmtElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
}

/** How long ago, shortly: `剛剛`, `12s`, `3m`, `2h`, `1d`. */
export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 10) return '剛剛'
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86_400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86_400)}d`
}

export function fmtTokens(n: number): string {
  if (n < 1000) return `${n}`
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

function stateColorOf(row: Row): string {
  switch (row.phase) {
    case 'waiting':
      return 'warning'
    case 'done':
      return 'success'
    case 'failed':
    case 'killed':
      return 'error'
    case 'idle':
      return 'inactive'
    default:
      return row.color
  }
}

function verbColorOf(row: Row): string {
  return row.phase === 'tool' || row.phase === 'thinking' ? row.color : stateColorOf(row)
}

const BLANK: FrameData = { lines: [], mark: '', pixels: [], ticks: 1 }

function characterOf(data: ViewData, row: Row): CharacterData | undefined {
  return data.characters[row.char] ?? data.characters[0]
}

/** A stretch of one sprite row in one pair of colors; `fg` '' for the mark and gaps. */
type Run = { text: string; fg: string; bg: string }

/** A sprite as drawn: its rows as text, and for pixel art, each row as colored runs. */
type Sprite = { lines: string[]; runs: Run[][] | null; color: string; width: number }

/** The frame on screen at `tick`, each frame held for its own ticks, the action looping. */
function frameAt(frames: FrameData[], tick: number, fallback: number): FrameData {
  const ticksOf = (one: FrameData): number => (typeof one.ticks === 'number' && one.ticks > 0 ? one.ticks : fallback)
  const cycle = frames.reduce((sum, one) => sum + ticksOf(one), 0)
  if (cycle === 0) return frames[0] ?? BLANK
  let at = tick % cycle
  for (const one of frames) {
    at -= ticksOf(one)
    if (at < 0) return one
  }
  return frames[frames.length - 1] ?? BLANK
}

/** A pixel frame's silhouette: half blocks where its pixels are, one row per two pixel rows. */
function shapeOf(pixels: readonly string[], width: number, height: number): string[] {
  return Array.from({ length: height }, (_, row) => {
    const top = pixels[row * 2] ?? ''
    const bottom = pixels[row * 2 + 1] ?? ''
    let line = ''
    for (let x = 0; x < width; x++) {
      const isTop = (top[x] ?? '.') !== '.'
      const isBottom = (bottom[x] ?? '.') !== '.'
      line += isTop && isBottom ? '█' : isTop ? '▀' : isBottom ? '▄' : ' '
    }
    return line
  })
}

/**
 * A pixel frame's rows as runs of half blocks: each cell shows two pixels, the
 * upper in the text's color and the lower in its background's.
 */
function runsOf(character: CharacterData, shown: FrameData): Run[][] {
  const palette = character.palette ?? {}
  return Array.from({ length: character.height }, (_, row) => {
    const top = shown.pixels[row * 2] ?? ''
    const bottom = shown.pixels[row * 2 + 1] ?? ''
    const runs: Run[] = []
    for (let x = 0; x < character.width; x++) {
      const up = palette[top[x] ?? '.'] ?? ''
      const down = palette[bottom[x] ?? '.'] ?? ''
      const cell: Run =
        up === '' && down === ''
          ? { text: ' ', fg: '', bg: '' }
          : up === ''
            ? { text: '▄', fg: down, bg: '' }
            : down === '' || down === up
              ? { text: down === '' ? '▀' : '█', fg: up, bg: '' }
              : { text: '▀', fg: up, bg: down }
      const last = runs[runs.length - 1]
      if (last !== undefined && last.fg === cell.fg && last.bg === cell.bg) last.text += cell.text
      else runs.push(cell)
    }
    runs.push({ text: row === 0 ? shown.mark.padEnd(character.markWidth) : ' '.repeat(character.markWidth), fg: '', bg: '' })
    return runs
  })
}

/** The frame a row's character shows now, and the color to draw it in. */
function spriteOf(data: ViewData, row: Row, index: number, frame: number): Sprite {
  const character = characterOf(data, row)
  if (character === undefined) return { lines: [], runs: null, color: row.color, width: 0 }
  const action = actionOf(character, row)
  const frames = action?.frames ?? []
  const isMoving = isActive(row) || row.phase === 'idle'
  const shown = isMoving ? frameAt(frames, frame + index * 3, action?.ticksPerFrame ?? 4) : (frames[0] ?? BLANK)
  const width = character.width + character.markWidth
  const isPixel = Array.isArray(shown.pixels) && shown.pixels.length > 0
  const shape = isPixel && shown.lines.length === 0 ? shapeOf(shown.pixels, character.width, character.height) : shown.lines
  const lines = shape.map((line, i) =>
    i === 0 ? line + shown.mark.padEnd(character.markWidth) : line.padEnd(width),
  )
  const runs = isPixel ? runsOf(character, shown) : null
  const color = action !== undefined && action.color.length > 0 ? action.color : stateColorOf(row)
  return { lines, runs, color, width }
}

/**
 * One row of a sprite: a text character in its color, a pixel one in its own
 * colors. `dark` draws either as a gray silhouette (a room with its lights off).
 */
function drawSpriteRow(el: Draw, sprite: Sprite, i: number, dark = false): RenderElement {
  const { Text } = el
  const runs = sprite.runs?.[i]
  if (runs === undefined || dark) {
    return <Text color={dark ? 'inactive' : sprite.color}>{sprite.lines[i] ?? ''}</Text>
  }
  return (
    <Text>
      {runs.map(run =>
        run.fg.length === 0 ? (
          <Text color={sprite.color}>{run.text}</Text>
        ) : run.bg.length === 0 ? (
          <Text color={run.fg}>{run.text}</Text>
        ) : (
          <Text color={run.fg} backgroundColor={run.bg}>
            {run.text}
          </Text>
        ),
      )}
    </Text>
  )
}

function timeOf(row: Row, now: number): string {
  if (row.startedAt === 0) return ''
  if (isActive(row)) return fmtElapsed(now - row.startedAt)
  if (row.endedAt > 0) return fmtElapsed(row.endedAt - row.startedAt)
  return ''
}

function nameOf(row: Row): string {
  return row.key === 'main' || row.task.length === 0 ? row.title : row.task
}

function dotsOf(row: Row, frame: number): string {
  return isActive(row) && row.phase !== 'tool' ? (DOTS[Math.floor(frame / 3) % DOTS.length] ?? '') : ''
}

// ---------------------------------------------------------------------------
// The tree

/** One row in drawing order, with the branch lines that lead to it. */
export type TreeItem = {
  row: Row
  /** The trunk lines of its ancestors, drawn before its own branch. */
  lead: string
  isLast: boolean
  isRoot: boolean
}

/**
 * The rows as a tree in drawing order: the main conversation as the trunk, each
 * agent under the one that started it (under the trunk when that one is gone).
 * Only the rows `keep` picks are shown, with every ancestor they need, and the
 * trunk whenever anything shows; siblings keep the order they came in.
 */
export function treeOf(rows: Row[], keep: (row: Row) => boolean = () => true, rootLead = ''): TreeItem[] {
  const byKey = new Map(rows.map(row => [row.key, row]))
  const hasMain = byKey.has('main')
  const parentOf = (row: Row): string => {
    if (row.key === 'main') return ''
    if (typeof row.parent === 'string' && row.parent !== row.key && byKey.has(row.parent)) return row.parent
    return hasMain ? 'main' : ''
  }

  const shown = new Set<string>()
  for (const row of rows) {
    if (!keep(row)) continue
    let at: Row | undefined = row
    for (let hops = 0; at !== undefined && !shown.has(at.key) && hops < 16; hops++) {
      shown.add(at.key)
      const up = parentOf(at)
      at = up.length > 0 ? byKey.get(up) : undefined
    }
  }
  if (shown.size > 0 && hasMain) shown.add('main')

  const roots: Row[] = []
  const children = new Map<string, Row[]>()
  for (const row of rows) {
    if (!shown.has(row.key)) continue
    const up = parentOf(row)
    if (up.length === 0) roots.push(row)
    else children.set(up, [...(children.get(up) ?? []), row])
  }

  const items: TreeItem[] = []
  const seen = new Set<string>()
  const visit = (row: Row, lead: string, isLast: boolean, isRoot: boolean): void => {
    if (seen.has(row.key)) return
    seen.add(row.key)
    items.push({ row, lead, isLast, isRoot })
    const kids = children.get(row.key) ?? []
    const nextLead = isRoot ? rootLead : lead + (isLast ? SPACE : TRUNK)
    kids.forEach((kid, i) => visit(kid, nextLead, i === kids.length - 1, false))
  }
  roots.forEach(root => visit(root, '', true, true))
  return items
}

/** Whether an agent is over: its block folds to a single row. */
const isEnded = (row: Row): boolean => row.phase === 'done' || row.phase === 'failed' || row.phase === 'killed'

/** The rows one item takes: its block, and a row joining it to the branch above. */
function costOf(data: ViewData, item: TreeItem): number {
  if (isEnded(item.row)) return 2
  return Math.max(characterOf(data, item.row)?.height ?? 3, 2) + (item.isRoot ? 0 : 1)
}

/** The items that fit in `room` rows, keeping two for the notice when some do not. */
function fit(data: ViewData, items: TreeItem[], room: number): { shown: TreeItem[]; hidden: number } {
  const total = items.reduce((sum, item) => sum + costOf(data, item), 0)
  const budget = total <= room ? room : room - 2
  const shown: TreeItem[] = []
  let used = 0
  for (const item of items) {
    const cost = costOf(data, item)
    if (used + cost > budget && shown.length > 0) break
    shown.push(item)
    used += cost
  }
  return { shown, hidden: items.length - shown.length }
}

// ---------------------------------------------------------------------------
// Drawing

/** The pane's look: deep aubergine, lavender titles, teal for what moves. */
export const PANE_THEME = {
  background: '#0f1c36',
  title: '#a9c8ff',
  accent: '#5eead4',
  line: '#4d6da8',
  soft: '#a9bce0',
  text: '#e4edff',
  added: '#5eead4',
  removed: '#f49ac1',
  room: '#6ea2ff',
  warn: '#f5c46b',
} as const

/** Rows between two lights running down a branch line, and frames a light stays on a row. */
const LIGHT_GAP = 12
const LIGHT_TICKS = 2

/**
 * A stretch of branch line, `at` rows from the main conversation. While agents
 * work a light runs down it, from the main conversation toward them.
 */
function drawWire({ Text }: Draw, text: string, at: number, frame: number, isLive: boolean): RenderElement {
  const step = Math.floor(frame / LIGHT_TICKS) - at
  const isLit = isLive && step >= 0 && step % LIGHT_GAP < 2
  return <Text color={isLit ? PANE_THEME.accent : PANE_THEME.line}>{text}</Text>
}

function drawScanner({ Text }: Draw, width: number, frame: number, isOn: boolean): RenderElement {
  if (!isOn)
    return (
      <Text color={PANE_THEME.line} wrap="clip">
        {'─'.repeat(width)}
      </Text>
    )
  const seg = Math.min(10, Math.max(3, Math.floor(width / 5)))
  const span = Math.max(1, width - seg)
  const t = frame % (span * 2)
  const pos = t < span ? t : span * 2 - t
  const rest = Math.max(0, width - seg - pos)

  return (
    <Text wrap="clip">
      {pos > 0 && <Text color={PANE_THEME.line}>{'─'.repeat(pos)}</Text>}
      <Text color={PANE_THEME.accent}>{'━'.repeat(seg)}</Text>
      {rest > 0 && <Text color={PANE_THEME.line}>{'─'.repeat(rest)}</Text>}
    </Text>
  )
}

/** The colour of what an agent does now: its tool's, or its state's. */
function badgeColorOf(row: Row): string {
  if (row.phase === 'tool') return SCREEN_GLOW[row.kind] ?? PANE_THEME.accent
  if (row.phase === 'thinking') return PANE_THEME.text
  if (row.phase === 'waiting') return PANE_THEME.warn
  return PANE_THEME.soft
}

/** Where a block stands in the list. */
type Place = {
  index: number
  frame: number
  /** The columns the list has. */
  width: number
  /** Whether the line out of the main conversation runs into this block. */
  joinsMain: boolean
  /** Whether a row of branch line parts it from the block above. */
  isSpaced: boolean
  /** Its first row, counted from the main conversation: where the light is due. */
  at: number
  isLive: boolean
}

/**
 * One agent as a block on its branch. At work, two rows beside its character:
 * its task, with its type and time on the right; then what it does as a
 * coloured badge, with its tokens and their growth on the right. The pane adds
 * its latest progress note. Once over, a single row: how it ended, its task,
 * and what it took.
 */
function drawBlock(el: Draw, data: ViewData, item: TreeItem, place: Place): RenderElement {
  const { Box, Text } = el
  const { row } = item
  const { frame, isLive } = place
  const first = place.joinsMain ? (item.isLast ? '── ' : '┬─ ') : item.lead + (item.isLast ? LAST : BRANCH)
  const rest = item.lead + (item.isLast ? SPACE : TRUNK)
  const time = timeOf(row, data.now)
  const top = place.at + (place.isSpaced ? 1 : 0)
  const spacer = place.isSpaced && drawWire(el, `${item.lead}│`, place.at, frame, isLive)
  const tag = row.title.length > 18 ? `${row.title.slice(0, 17)}…` : row.title

  if (isEnded(row)) {
    const mark = row.phase === 'done' ? '✓' : row.phase === 'failed' ? '✗' : '■'
    const color = row.phase === 'done' ? PANE_THEME.added : row.phase === 'failed' ? PANE_THEME.removed : PANE_THEME.warn
    const isRoomy = place.width - first.length >= 50
    return (
      <Box key={row.key} flexDirection="column">
        {spacer}
        <Box flexDirection="row">
          <Box flexShrink={0}>{drawWire(el, first, top, frame, isLive)}</Box>
          <Box flexGrow={1} flexShrink={1}>
            <Text wrap="truncate-end">
              <Text color={color} weight="bold">
                {mark}{' '}
              </Text>
              <Text color={PANE_THEME.soft}>{nameOf(row)}</Text>
            </Text>
          </Box>
          <Box flexShrink={0} marginLeft={1}>
            <Text color={PANE_THEME.soft} tabular>
              {[isRoomy && row.task.length > 0 ? tag : '', row.tokens > 0 ? fmtTokens(row.tokens) : '', time]
                .filter(part => part.length > 0)
                .join(' · ')}
            </Text>
          </Box>
        </Box>
      </Box>
    )
  }

  const sprite = spriteOf(data, row, place.index, frame)
  const room = place.width - first.length - sprite.width - 1
  const spark = row.spark.map(level => BARS[Math.max(0, Math.min(7, level))] ?? '').join('')
  const color = badgeColorOf(row)
  const hasNote = data.mode === 'pane' && row.note.length > 0
  // Outside the pane a thinking agent's note stands where a tool's detail would.
  const detail = row.detail.length > 0 ? row.detail : hasNote ? '' : row.note
  const height = Math.max(sprite.lines.length, hasNote ? 3 : 2)

  return (
    <Box key={row.key} flexDirection="column">
      {spacer}
      <Box flexDirection="row">
        <Box flexDirection="column" flexShrink={0}>
          {Array.from({ length: height }, (_, i) => drawWire(el, i === 0 ? first : rest, top + i, frame, isLive))}
        </Box>
        <Box flexDirection="column" flexShrink={0} width={sprite.width} marginRight={1}>
          {sprite.lines.map((_, i) => drawSpriteRow(el, sprite, i))}
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={1}>
              <Text wrap="truncate-end">
                <Text weight="bold" color={row.color}>
                  {nameOf(row)}
                </Text>
              </Text>
            </Box>
            <Box flexShrink={0} marginLeft={1}>
              <Text tabular>
                {room >= 44 && row.task.length > 0 && <Text color={PANE_THEME.soft}>{tag} · </Text>}
                {time}
              </Text>
            </Box>
          </Box>
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={1}>
              <Text wrap="truncate-end">
                <Text color={PANE_THEME.background} backgroundColor={color} weight="bold">
                  {` ${row.verb} `}
                </Text>
                <Text color={color}>{dotsOf(row, frame)}</Text>
                {detail.length > 0 && <Text> {detail}</Text>}
                {row.more > 0 && <Text color={PANE_THEME.soft}> +{row.more}</Text>}
              </Text>
            </Box>
            {row.tokens > 0 && room >= 16 && (
              <Box flexShrink={0} marginLeft={1}>
                <Text>
                  {spark.length > 0 && room >= 44 && <Text color={color}>{spark} </Text>}
                  <Text color={PANE_THEME.soft}>{fmtTokens(row.tokens)} tok</Text>
                </Text>
              </Box>
            )}
          </Box>
          {hasNote && (
            <Text color={PANE_THEME.soft} italic wrap="truncate-end">
              {row.note}
            </Text>
          )}
        </Box>
      </Box>
    </Box>
  )
}

/** The most agents the list's title gives a mark of their own. */
const MAX_MARKS = 10

/** The list's title: a mark for each agent, filled once it is over; the counts, and the tokens. */
function drawListTitle(el: Draw, data: ViewData, frame: number, width: number): RenderElement {
  const { Box, Text } = el
  const subs = data.rows.filter(row => row.key !== 'main')
  const working = subs.filter(isActive).length
  const done = subs.filter(row => row.phase === 'done').length
  const bad = subs.filter(row => row.phase === 'failed' || row.phase === 'killed').length
  const tokens = subs.reduce((sum, row) => sum + row.tokens, 0)
  // The ones over first, so the marks fill from the left.
  const marks = [...subs.filter(isEnded), ...subs.filter(row => !isEnded(row))].slice(0, MAX_MARKS)

  return (
    <Box flexDirection="row">
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end">
          <Text color={PANE_THEME.title} weight="bold">
            Subagents{' '}
          </Text>
          {width >= 44 &&
            marks.map(row => (
              <Text
                color={row.phase === 'done' ? PANE_THEME.added : isEnded(row) ? PANE_THEME.removed : badgeColorOf(row)}
              >
                {isEnded(row) ? '▰' : '▱'}
              </Text>
            ))}
        </Text>
      </Box>
      <Box flexShrink={0} marginLeft={1}>
        <Text>
          {working > 0 && (
            <Text color={PANE_THEME.accent}>
              {SPIN[frame % SPIN.length]} {working} 進行
            </Text>
          )}
          {done > 0 && <Text color={PANE_THEME.added}> ✓ {done}</Text>}
          {bad > 0 && <Text color={PANE_THEME.removed}> ✗ {bad}</Text>}
          {tokens > 0 && width >= 36 && <Text color={PANE_THEME.soft}> · {fmtTokens(tokens)} tok</Text>}
        </Text>
      </Box>
    </Box>
  )
}

const TABS: readonly { tab: PaneTab; name: string }[] = [
  { tab: 'dashboard', name: 'Dashboard' },
  { tab: 'diff', name: 'Diff' },
  { tab: 'agents', name: 'Agents' },
  { tab: 'usage', name: 'Usage' },
  { tab: 'sessions', name: 'Sessions' },
]

/** The pane's tabs, the one showing filled in; a digit presses each while the pane has the focus. */
export function drawTabs(
  { Box, Text, Button }: Draw,
  current: PaneTab,
  counts: Partial<Record<PaneTab, number>>,
  columns: number,
  turn: (tab: PaneTab) => Promise<void>,
): RenderElement {
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" flexWrap="wrap">
        {TABS.map(({ tab, name }, i) => {
          const count = counts[tab] ?? 0
          const label = count > 0 ? `${name} ${count}` : name
          return (
            <Box key={`at-${tab}`} flexShrink={0} marginRight={1}>
              <Button key={`tab-${tab}`} label={label} hotkey={`${i + 1}`} plain onPress={() => turn(tab)}>
                {tab === current ? (
                  <Text color={PANE_THEME.background} backgroundColor={PANE_THEME.title} weight="bold">
                    {` ${label} `}
                  </Text>
                ) : (
                  <Text color={PANE_THEME.soft}>{` ${label} `}</Text>
                )}
              </Button>
            </Box>
          )
        })}
      </Box>
      <Text color={PANE_THEME.line} wrap="clip">
        {'─'.repeat(Math.max(12, columns - 1))}
      </Text>
    </Box>
  )
}

/** A section's title row: its name, a count, and optionally a note on the right. */
function drawSectionTitle(el: Draw, title: string, count: string, right?: RenderElement): RenderElement {
  const { Box, Text } = el
  return (
    <Box flexDirection="row">
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end">
          <Text color={PANE_THEME.accent}>{'▌ '}</Text>
          <Text color={PANE_THEME.title} weight="bold">
            {title}
          </Text>
          {count.length > 0 && <Text color={PANE_THEME.soft}> {count}</Text>}
        </Text>
      </Box>
      {right !== undefined && (
        <Box flexShrink={0} marginLeft={1}>
          {right}
        </Box>
      )}
    </Box>
  )
}

/**
 * At most this many sessions get a whole pixel room, the busy ones first: a
 * room is about 14,000 characters of drawing, and a pane may not pass 100,000.
 */
const MAX_ROOMS = 3
/** The other sessions past the rooms, a line each. */
const MAX_PEERS = 10
/** The same two in the sessions tab, which has the pane to itself. */
const MAX_TAB_ROOMS = 5
const MAX_TAB_PEERS = 50
const MAX_FILES = 8

/**
 * A peer as the row its character is played from: busy, it acts out its tool
 * (or thinks); idle, it dozes in its room.
 */
function peerAsRow(peer: PeerRow): Row {
  const phase: Phase = !peer.isBusy ? 'waiting' : peer.toolKind.length > 0 ? 'tool' : 'thinking'
  return {
    key: peer.key,
    parent: '',
    title: peer.name,
    task: '',
    note: '',
    color: 'claude',
    phase,
    kind: peer.toolKind,
    verb: '',
    detail: '',
    more: 0,
    startedAt: 0,
    endedAt: 0,
    tokens: 0,
    spark: [],
    char: peer.char,
  }
}

// ---------------------------------------------------------------------------
// Rooms: each other session as a little pixel-art room, drawn in half blocks.

/** The room in pixels: 34 across, 20 down (10 rows of half blocks). */
export const ROOM_WIDTH = 34
export const ROOM_HEIGHT = 20

/** What every room holds, its lights on; with them off each colour is darkened. */
const ROOM_LIT = {
  lamp: '#ffe9a8',
  shade: '#f0b36b',
  frame: '#6b568f',
  sky: '#162447',
  star: '#f5f0ff',
  moon: '#efe6c4',
  city: '#0e1730',
  cityLight: '#f5c46b',
  desk: '#8a6549',
  deskFront: '#664936',
  leg: '#4a3628',
  monitor: '#3a3350',
  screen: '#10202b',
  mug: '#f49ac1',
  steam: '#8f83ad',
  cat: '#e8a868',
  catDark: '#b87a42',
} as const

/** A room's own colours. */
type RoomTheme = { edge: string; wall: string; glow: string; trim: string; panel: string; base: string; floor: string; rug: string }

/** Each session keeps one of these, so its room is known at a glance. */
const ROOM_THEMES: readonly RoomTheme[] = [
  { edge: '#b48cff', wall: '#2b2142', glow: '#3d2f5c', trim: '#54417a', panel: '#241b38', base: '#4a3a6b', floor: '#33264a', rug: '#7a5bb0' },
  { edge: '#5eead4', wall: '#17303a', glow: '#22454f', trim: '#2f6068', panel: '#13272f', base: '#2a5058', floor: '#1d363c', rug: '#2f8f86' },
  { edge: '#f49ac1', wall: '#3a1f35', glow: '#532d49', trim: '#74405f', panel: '#30192c', base: '#643752', floor: '#42253a', rug: '#a8527c' },
  { edge: '#7db4ff', wall: '#1b2748', glow: '#293962', trim: '#3c5285', panel: '#16203c', base: '#34476f', floor: '#212e4f', rug: '#4a6fb5' },
  { edge: '#f5c46b', wall: '#352a1e', glow: '#4d3d2a', trim: '#6e583a', panel: '#2b2218', base: '#5d4a31', floor: '#3b2f21', rug: '#a07838' },
]

/** The theme a session's id picks. */
function themeOf(key: string): RoomTheme {
  let hash = 7
  for (let i = 0; i < key.length; i++) hash = (hash * 33 + key.charCodeAt(i)) | 0
  return ROOM_THEMES[Math.abs(hash) % ROOM_THEMES.length] ?? (ROOM_THEMES[0] as RoomTheme)
}

/** The monitor's glow by what the session's tool does. */
const SCREEN_GLOW: Record<string, string> = {
  read: '#7dd3fc',
  edit: '#fbbf24',
  run: '#5eead4',
  search: '#c4b5fd',
  web: '#93c5fd',
  agent: '#f0abfc',
  talk: '#f9a8d4',
  plan: '#a7f3d0',
  ask: '#fde68a',
}

/** A colour at `share` of its brightness, a little toward blue: the lights off. */
function dimmed(hex: string, share = 0.45): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * share)
  const g = Math.round(((n >> 8) & 255) * share)
  const b = Math.min(255, Math.round((n & 255) * share * 1.15))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

/** The frame a row's character shows now, as `spriteOf` picks it, with its character. */
function shownOf(
  data: ViewData,
  row: Row,
  index: number,
  frame: number,
): { character: CharacterData; shown: FrameData } | undefined {
  const character = characterOf(data, row)
  if (character === undefined) return undefined
  const action = actionOf(character, row)
  const frames = action?.frames ?? []
  const shown = frameAt(frames, frame + index * 3, action?.ticksPerFrame ?? 4)
  return { character, shown }
}

/** A `z` as pixels, large and small, and where each floats beside a sleeper's head. */
const SLEEP_MARKS: readonly { x: number; y: number; rows: readonly string[] }[] = [
  { x: 2, y: 2, rows: ['####', '..#.', '.#..', '####'] },
  { x: 1, y: 8, rows: ['###', '.#.', '###'] },
]
const SLEEP_COLOR = '#c9b0ff'

/** Castorice's eyes, by colour, and what covers them asleep: her skin, the lashes left as shut lids. */
const SHUT_EYES: Record<string, string> = { '#ec9af1': '#fef6ed', '#8347a1': '#fef6ed' }

/** The monitor's screen, seven pixels by three: whether one glows, by what the tool does. */
function isScreenOn(kind: string, x: number, y: number, step: number): boolean {
  switch (kind) {
    // A page, the line being read marked by its full width.
    case 'read':
      return x < (y === step % 3 ? 7 : 4 + (y % 2))
    // Lines being typed, the last one growing.
    case 'edit':
      return y < 2 ? x < 5 - y : x <= step % 7
    // A bar sweeping over.
    case 'search':
      return x === step % 7 || (y + x) % 4 === 0
    // Three dots, one lit after another.
    case '':
      return y === 1 && x % 2 === 1 && (x - 1) / 2 <= step % 4
    // Output scrolling by.
    default:
      return x < 2 + (((y + step) * 5) % 6)
  }
}

/**
 * The room as a grid of colours, in a round-cornered frame: its pixel character
 * on a rug at the left under the lamp; at the right a window on the city at
 * night, and below it a desk with a monitor, a mug and a cat.
 *
 * Busy, the lamp glows, the mug steams and the monitor shows the tool at work;
 * idle, the room is dark, the monitor off, the character asleep in bed with
 * `z`s floating over, the cat curled up.
 */
export function roomPixels(
  character: CharacterData | undefined,
  shown: FrameData | undefined,
  isBusy: boolean,
  toolKind: string,
  frame: number,
  theme: RoomTheme = ROOM_THEMES[0] as RoomTheme,
): string[][] {
  const tone = (hex: string): string => (isBusy ? hex : dimmed(hex))
  const c = ROOM_LIT
  const right = ROOM_WIDTH - 1
  const bottom = ROOM_HEIGHT - 1
  const surfaceAt = (y: number): string =>
    y < 12 ? theme.wall : y === 12 ? theme.trim : y < 16 ? theme.panel : y === 16 ? theme.base : theme.floor
  const grid: string[][] = Array.from({ length: ROOM_HEIGHT }, (_, y) =>
    Array.from({ length: ROOM_WIDTH }, () => tone(surfaceAt(y))),
  )
  const put = (x: number, y: number, hex: string): void => {
    const line = grid[y]
    if (line !== undefined && x >= 0 && x < ROOM_WIDTH) line[x] = hex
  }
  const box = (x0: number, y0: number, x1: number, y1: number, hex: string): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, hex)
  }

  // The lamp between the character and the window, and its light on the wall.
  if (isBusy) for (let y = 4; y < 12; y++) box(Math.max(1, 20 - y), y, 20 + Math.min(y, 12), y, theme.glow)
  put(20, 1, tone(c.frame))
  box(19, 2, 21, 2, tone(c.shade))
  put(20, 3, isBusy ? c.lamp : dimmed(c.frame))
  // The window: the moon, stars that twinkle, the city with a light or two.
  box(24, 1, 31, 6, tone(c.frame))
  box(25, 2, 30, 5, c.sky)
  put(29, 2, c.moon)
  const twinkle = Math.floor(frame / 10) % 3
  if (twinkle !== 0) put(26, 2, c.star)
  if (twinkle !== 1) put(28, 3, c.star)
  box(25, 5, 30, 5, c.city)
  put(26, 4, c.city)
  put(27, 4, c.city)
  put(30, 4, c.city)
  put(27, 5, c.cityLight)
  if (twinkle !== 2) put(30, 5, c.cityLight)
  // The rug.
  box(3, 18, 17, 18, tone(theme.rug))
  // The desk, and its legs.
  box(20, 13, 32, 13, tone(c.desk))
  box(20, 14, 32, 14, tone(c.deskFront))
  box(21, 15, 21, 17, tone(c.leg))
  box(31, 15, 31, 17, tone(c.leg))
  // The monitor.
  box(21, 7, 29, 11, tone(c.monitor))
  box(24, 12, 26, 12, tone(c.monitor))
  const glow = SCREEN_GLOW[toolKind] ?? PANE_THEME.title
  // Every other line of the screen is fainter, so they read as lines.
  const faint = dimmed(glow, 0.6)
  const step = Math.floor(frame / 3)
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 7; x++) {
      put(22 + x, 8 + y, !isBusy ? '#0d0b12' : isScreenOn(toolKind, x, y, step) ? (y === 1 && toolKind !== '' ? faint : glow) : c.screen)
    }
  }
  // The mug, steaming while busy.
  put(31, 12, tone(c.mug))
  if (isBusy) put(31, 10 + (Math.floor(frame / 6) % 2), c.steam)
  // The cat under the desk, its tail flicking while the lights are on.
  const isTailUp = isBusy && Math.floor(frame / 8) % 2 === 0
  box(24, 17, 28, 17, tone(c.cat))
  box(25, 16, 27, 16, tone(c.cat))
  put(24, 16, tone(c.catDark))
  if (isBusy) {
    put(24, 15, c.cat)
    put(26, 15, c.cat)
  }
  put(26, 16, tone(c.catDark))
  put(29, isTailUp ? 16 : 17, tone(c.catDark))

  // The character, standing on the floor at the left; asleep in the dark, a
  // pillow behind and a blanket up to the chin.
  const scene = isBusy ? [] : (character?.asleep ?? [])
  if (scene.length > 0) {
    // Its own bed, softly lit.
    scene.forEach((line, y) =>
      Array.from(line).forEach((cell, x) => {
        const own = character?.palette[cell]
        if (own !== undefined) put(1 + x, 19 - scene.length + y, dimmed(own, 0.78))
      }),
    )
  } else if (character !== undefined && shown !== undefined && shown.pixels.length > 0) {
    const palette = character.palette ?? {}
    const tall = shown.pixels.length
    // A short drawing is a bust: in bed it lies higher, its face over the blanket.
    const isBust = tall < 14
    const top = !isBusy && isBust ? 16 - tall : 18 - tall
    const left = !isBusy && isBust ? 5 : 2
    if (!isBusy) {
      box(1, 8, 1, 17, dimmed(c.desk))
      box(2, 10, 18, 15, dimmed('#cfc3ea', 0.4))
    }
    for (let py = 0; py < tall; py++) {
      const line = shown.pixels[py] ?? ''
      for (let px = 0; px < Math.min(line.length, 16); px++) {
        // Asleep, what the character holds up at the top left makes room for the `z`s.
        if (!isBusy && !isBust && px < 4 && py < 5) continue
        const own = palette[line[px] ?? '.']
        const hex = !isBusy && own !== undefined && py >= 9 ? (SHUT_EYES[own] ?? own) : own
        if (hex === undefined || top + py < 1) continue
        put(left + px, top + py, isBusy ? hex : dimmed(hex, 0.42))
      }
    }
  }

  if (!isBusy && character !== undefined && shown !== undefined && shown.pixels.length > 0) {
    if (scene.length === 0) {
      box(1, 15, 19, 15, dimmed(theme.edge, 0.6))
      box(1, 16, 19, 18, dimmed(theme.rug, 0.65))
      for (let x = 3; x < 19; x += 4) put(x, 17, dimmed(theme.rug, 0.85))
    }
    const drift = Math.floor(frame / 8) % 2
    // Over a scene the small `z` moves up beside the large one, off the sleeper.
    const marks = scene.length === 0 ? SLEEP_MARKS : SLEEP_MARKS.map((mark, i) => (i === 0 ? { ...mark, x: 1, y: 1 } : { ...mark, x: 6, y: 2 }))
    marks.forEach(({ x, y, rows }, i) =>
      rows.forEach((line, dy) =>
        Array.from(line).forEach((cell, dx) => {
          if (cell === '#') put(x + dx, y + dy - (i === 0 ? 0 : drift), i === 0 ? SLEEP_COLOR : dimmed(SLEEP_COLOR, 0.7))
        }),
      ),
    )
  }

  // The frame, its corners round.
  const edge = dimmed(theme.edge, isBusy ? 0.62 : 0.3)
  box(0, 0, right, 0, edge)
  box(0, bottom, right, bottom, edge)
  box(0, 0, 0, bottom, edge)
  box(right, 0, right, bottom, edge)
  for (const [x, y] of [[0, 0], [right, 0], [0, bottom], [right, bottom]] as const) put(x, y, PANE_THEME.background)
  return grid
}

/** A grid of colours as rows of half-block runs: each cell the upper pixel over the lower. */
function roomRuns(grid: string[][]): Run[][] {
  const rows: Run[][] = []
  for (let y = 0; y + 1 < grid.length; y += 2) {
    const top = grid[y] ?? []
    const bottom = grid[y + 1] ?? []
    const runs: Run[] = []
    for (let x = 0; x < top.length; x++) {
      const up = top[x] ?? ''
      const down = bottom[x] ?? up
      const cell: Run = up === down ? { text: '█', fg: up, bg: '' } : { text: '▀', fg: up, bg: down }
      const last = runs[runs.length - 1]
      if (last !== undefined && last.fg === cell.fg && last.bg === cell.bg) last.text += cell.text
      else runs.push(cell)
    }
    rows.push(runs)
  }
  return rows
}

/** What a session does, as a coloured badge and its detail. */
function drawDoing({ Text }: Draw, peer: PeerRow): RenderElement {
  if (!peer.isBusy) {
    return (
      <Text color={PANE_THEME.soft} backgroundColor="#22345c">
        {' 💤 睡覺中 '}
      </Text>
    )
  }
  const cutAt = peer.doing.indexOf(' ')
  const verb = peer.doing.length === 0 ? '思考中' : cutAt < 0 ? peer.doing : peer.doing.slice(0, cutAt)
  const detail = cutAt < 0 ? '' : peer.doing.slice(cutAt + 1)
  const color = peer.doing.length === 0 ? PANE_THEME.text : (SCREEN_GLOW[peer.toolKind] ?? PANE_THEME.accent)
  return (
    <Text wrap="truncate-end">
      <Text color={PANE_THEME.background} backgroundColor={color} weight="bold">
        {` ${verb} `}
      </Text>
      {detail.length > 0 && <Text color={PANE_THEME.text}> {detail}</Text>}
    </Text>
  )
}

/** How long a session has been as it is: `4m12s` at work, `30m` asleep; '' unknown. */
function peerTimeOf(peer: PeerRow, now: number): string {
  if (peer.since <= 0 || now < peer.since) return ''
  return peer.isBusy ? fmtElapsed(now - peer.since) : fmtAgo(now - peer.since)
}

/** The fewest columns a room's text needs beside it; with less it goes below. */
const MIN_BESIDE_ROOM = 26

/**
 * One other session as a card: its room in pixel art, and beside it (below, in
 * a narrow pane) its name and time, its folder, what it does and its latest
 * prompt. A text character (Clawd, the stick figure) stands in the room as text.
 */
function drawRoom(el: Draw, data: ViewData, peer: PeerRow, index: number, frame: number): RenderElement {
  const { Box, Text } = el
  const row = peerAsRow(peer)
  const found = shownOf(data, row, index, frame)
  const isPixel = found !== undefined && found.shown.pixels.length > 0
  // Its own sleeping picture, where the character has one.
  const asleep = peer.isBusy ? undefined : found?.character.actions.sleep?.frames[0]
  const theme = themeOf(peer.key)
  const grid = roomPixels(found?.character, isPixel ? (asleep ?? found?.shown) : undefined, peer.isBusy, peer.toolKind, frame, theme)
  const rows = roomRuns(grid)
  // A text character: its lines over the room's rows above the floor, left.
  const sprite = isPixel ? null : spriteOf(data, row, index, frame)
  const textTop = sprite === null ? 0 : Math.max(1, 8 - sprite.lines.length)
  const isBeside = data.columns - ROOM_WIDTH - 3 >= MIN_BESIDE_ROOM
  const time = peerTimeOf(peer, data.now)

  const room = (
    <Box flexDirection="column" flexShrink={0} width={ROOM_WIDTH}>
      {rows.map((runs, i) => {
        const textLine = sprite === null ? undefined : sprite.lines[i - textTop]
        if (textLine === undefined || sprite === null) return drawRuns(el, runs)
        // Text over the wall: the room's own pixels either side of it.
        const back = grid[i * 2 + 1]?.[3] ?? theme.wall
        return (
          <Text wrap="clip">
            <Text color={grid[i * 2]?.[0] ?? theme.edge}>{'█'}</Text>
            <Text color={back}>{'██'}</Text>
            <Text color={peer.isBusy ? sprite.color : '#4a3d63'} backgroundColor={back}>
              {textLine}
            </Text>
            <Text color={back}>{'█'.repeat(Math.max(0, 14 - textLine.length))}</Text>
            {roomTail(el, grid, i, 17)}
          </Text>
        )
      })}
    </Box>
  )
  const title = (
    <Box flexDirection="row">
      <Box flexGrow={1} flexShrink={1}>
        <Text weight="bold" color={peer.isBusy ? theme.edge : PANE_THEME.soft} wrap="truncate-end">
          {peer.name}
        </Text>
      </Box>
      {time.length > 0 && (
        <Box flexShrink={0} marginLeft={1}>
          <Text color={peer.isBusy ? PANE_THEME.text : PANE_THEME.soft} tabular>
            {time}
          </Text>
        </Box>
      )}
    </Box>
  )
  const place = (
    <Text color={PANE_THEME.soft} wrap="truncate-middle">
      {peer.place}
    </Text>
  )

  if (!isBeside) {
    return (
      <Box key={peer.key} flexDirection="column" width={ROOM_WIDTH} marginBottom={1}>
        {room}
        {title}
        {drawDoing(el, peer)}
        {peer.prompt.length > 0 && (
          <Text color={PANE_THEME.soft} italic wrap="truncate-end">
            「{peer.prompt}」
          </Text>
        )}
      </Box>
    )
  }
  const prompt = Array.from(peer.prompt)
  return (
    <Box key={peer.key} flexDirection="row" marginBottom={1}>
      {room}
      <Box flexDirection="column" flexGrow={1} flexShrink={1} marginLeft={2} marginTop={1}>
        {title}
        {place}
        <Box marginTop={1}>{drawDoing(el, peer)}</Box>
        {prompt.length > 0 && (
          <Box marginTop={1} flexDirection="column">
            <Text color={PANE_THEME.soft}>{peer.isBusy ? '正在處理' : '上次的要求'}</Text>
            <Text color={PANE_THEME.text} italic>
              「{prompt.length > 48 ? `${prompt.slice(0, 47).join('')}…` : peer.prompt}」
            </Text>
          </Box>
        )}
      </Box>
    </Box>
  )
}

/** One row of a room. */
function drawRuns({ Text }: Draw, runs: Run[]): RenderElement {
  return (
    <Text wrap="clip">
      {runs.map(run =>
        run.bg.length === 0 ? (
          <Text color={run.fg}>{run.text}</Text>
        ) : (
          <Text color={run.fg} backgroundColor={run.bg}>
            {run.text}
          </Text>
        ),
      )}
    </Text>
  )
}

/** A room row from pixel column `from` on, as half blocks. */
function roomTail(el: Draw, grid: string[][], row: number, from: number): RenderElement {
  return drawRuns(el, roomRuns([grid[row * 2]?.slice(from) ?? [], grid[row * 2 + 1]?.slice(from) ?? []])[0] ?? [])
}

/**
 * Section four: the other Claude Code sessions on this machine. Those at work
 * get a room each; the idle ones a row, save that with nobody at work the
 * latest of them keeps its room, the lights off. The sessions tab gives a room
 * to as many as fit, the idle ones too, and lists all the rest.
 */
function drawPeers(el: Draw, data: ViewData, frame: number, roomCap = MAX_ROOMS): RenderElement {
  const { Box, Text } = el
  const busy = data.peers.filter(peer => peer.isBusy)
  const idle = data.peers.filter(peer => !peer.isBusy)
  const ordered = [...busy, ...idle]
  const isTab = data.tab === 'sessions'
  const roomCount = Math.min(roomCap, isTab ? ordered.length : Math.max(1, busy.length))
  const rooms = ordered.slice(0, roomCount)
  const listed = ordered.slice(roomCount, isTab ? MAX_TAB_PEERS : MAX_PEERS)
  const shown = rooms.length + listed.length
  const roomData = data.peerCharacters.length > 0 ? { ...data, characters: data.peerCharacters } : data
  const counts =
    data.peers.length === 0 ? undefined : (
      <Text>
        {busy.length > 0 && <Text color={PANE_THEME.accent}>● {busy.length} 忙碌</Text>}
        {idle.length > 0 && (
          <Text color={PANE_THEME.soft}>
            {busy.length > 0 ? '  ' : ''}💤 {idle.length} 睡覺中
          </Text>
        )}
      </Text>
    )

  return (
    <Box flexDirection="column">
      {drawSectionTitle(el, '其他 session', '', counts)}
      {data.peers.length === 0 && <Text color={PANE_THEME.soft}>{'  '}沒有其他 session 在執行</Text>}
      {rooms.length > 0 && (
        <Box flexDirection="column" marginTop={1}>
          {rooms.map((peer, index) => drawRoom(el, roomData, peer, index, frame))}
        </Box>
      )}
      {listed.map((peer, index) => {
        const glyph = SPIN[(frame + index * 3) % SPIN.length] ?? '*'
        const time = peerTimeOf(peer, data.now)
        return (
          <Box key={peer.key} flexDirection="row">
            <Box flexShrink={0}>
              <Text color={PANE_THEME.accent}>{peer.isBusy ? `${glyph}  ` : '💤 '}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>
              <Text wrap="truncate-end">
                <Text color={dimmed(themeOf(peer.key).edge, peer.isBusy ? 1 : 0.8)} weight={peer.isBusy ? 'bold' : 'regular'}>
                  {peer.name}
                </Text>
                {!peer.isBusy && <Text color={PANE_THEME.soft}> {peer.place}</Text>}
              </Text>
            </Box>
            {peer.isBusy && (
              <Box flexShrink={1} marginLeft={1}>
                {drawDoing(el, peer)}
              </Box>
            )}
            <Box flexShrink={0} marginLeft={1}>
              <Text color={PANE_THEME.soft} tabular>
                {peer.isBusy ? time : time.length > 0 ? `睡了 ${time}` : '睡覺中'}
              </Text>
            </Box>
          </Box>
        )
      })}
      {data.peers.length > shown && (
        <Text color={PANE_THEME.soft}>{'  '}還有 {data.peers.length - shown} 個{isTab ? '' : '；到 Sessions 分頁看全部'}</Text>
      )}
    </Box>
  )
}

/** Section three: the files this session changed, the latest first. */
function drawFiles(el: Draw, data: ViewData, openFile: OpenFile): RenderElement {
  const { Box, Text, Button } = el
  const shown = data.files.slice(0, MAX_FILES)
  const added = data.files.reduce((sum, file) => sum + file.added, 0)
  const removed = data.files.reduce((sum, file) => sum + file.removed, 0)
  const totals =
    data.files.length === 0 ? undefined : (
      <Text>
        <Text color={PANE_THEME.added}>+{added}</Text>
        <Text color={PANE_THEME.removed}> -{removed}</Text>
      </Text>
    )

  return (
    <Box flexDirection="column">
      {drawSectionTitle(el, '本 session 修改的檔案', data.files.length > 0 ? `${data.files.length}` : '', totals)}
      {data.files.length === 0 && <Text color={PANE_THEME.soft}>{'  '}這個 session 還沒有修改檔案</Text>}
      {shown.map(file => (
        // A press anywhere on the row opens its diff; the button keeps one column at its left.
        <Button
          key={`file:${file.key}`}
          label={`${file.name} +${file.added} -${file.removed}`}
          plain
          onPress={() => openFile(file.key)}
        >
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={1}>
              <Text wrap="truncate-end">
                {' '}
                <Text weight="bold" color={PANE_THEME.text}>
                  {file.name}
                </Text>
                {file.isNew && <Text color={PANE_THEME.accent}> 新</Text>}
                <Text color={PANE_THEME.soft}> {file.dir}</Text>
              </Text>
            </Box>
            <Box flexShrink={0} marginLeft={1}>
              <Text>
                {file.added > 0 && <Text color={PANE_THEME.added}>+{file.added}</Text>}
                {file.removed > 0 && <Text color={PANE_THEME.removed}> -{file.removed}</Text>}
                <Text color={PANE_THEME.soft}>
                  {' '}
                  {file.by} {fmtAgo(data.now - file.at)}
                </Text>
                <Text color={PANE_THEME.accent}> ›</Text>
              </Text>
            </Box>
          </Box>
        </Button>
      ))}
      {data.files.length > shown.length && (
        <Text color={PANE_THEME.soft}>{'  '}還有 {data.files.length - shown.length} 個檔案</Text>
      )}
    </Box>
  )
}

/** The /context rows by their Chinese names; others keep the engine's. */
const CATEGORY_NAMES: Record<string, string> = {
  'System prompt': '系統提示',
  'System tools': '系統工具',
  'MCP tools': 'MCP 工具',
  'MCP server instructions': 'MCP 伺服器說明',
  'Custom agents': '自訂 agent',
  'Memory files': '記憶檔',
  Skills: '技能',
  'Slash commands': '斜線指令',
  Messages: '對話訊息',
  'Free space': '剩餘空間',
  'Autocompact buffer': '自動壓縮保留',
}

const LIMIT_NAMES: Record<string, string> = {
  five_hour: '5 小時',
  seven_day: '7 天',
  seven_day_opus: '7 天 Opus',
  seven_day_sonnet: '7 天 Sonnet',
  spend_limit: '花費上限',
}

const MAX_CATEGORIES = 6

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

/** A model id as people say it: `claude-opus-5-5[1m]` → `Opus 5.5 [1m]`; anything else as given. */
export function modelNameOf(id: string): string {
  const found = /^claude-([a-z]+)-(\d+)-(\d+)(?:-\d{8})?(.*)$/i.exec(id)
  if (found === null) return id
  const [, family = '', major = '', minor = '', rest = ''] = found
  const tail = rest.length > 0 ? ` ${rest}` : ''
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}.${minor}${tail}`
}

/** The main conversation's model, and its effort as five dots: `模型 Opus 5.5  effort ●●●○○ high`. */
function drawBrain({ Text }: Draw, brain: BrainState | null): RenderElement | null {
  if (brain === null || brain.model.length === 0) return null
  const level = EFFORTS.indexOf(brain.effort)
  const hasEffort = brain.effort.length > 0
  return (
    <Text wrap="truncate-end">
      {'  '}
      <Text color={PANE_THEME.soft}>模型 </Text>
      <Text color={PANE_THEME.text} weight="bold">
        {modelNameOf(brain.model)}
      </Text>
      {hasEffort && <Text color={PANE_THEME.soft}>{'  '}effort </Text>}
      {level >= 0 && <Text color={level === 4 ? PANE_THEME.removed : PANE_THEME.accent}>{'●'.repeat(level + 1)}</Text>}
      {level >= 0 && <Text color={PANE_THEME.line}>{'○'.repeat(4 - level)}</Text>}
      {hasEffort && <Text color={PANE_THEME.text}> {brain.effort}</Text>}
      {brain.source === 'settings' && <Text color={PANE_THEME.soft}>（設定值）</Text>}
    </Text>
  )
}

/** Teal while there is room, amber past 65%, pink past 85%. */
function levelColorOf(percent: number): string {
  return percent >= 85 ? PANE_THEME.removed : percent >= 65 ? PANE_THEME.warn : PANE_THEME.accent
}

/** How many of `width` cells each part takes, by its share of `total` (largest remainder). */
export function cellsOf(parts: number[], total: number, width: number): number[] {
  if (total <= 0 || width <= 0) return parts.map(() => 0)
  const exact = parts.map(part => (Math.max(0, part) / total) * width)
  const cells = exact.map(Math.floor)
  let left = Math.min(width, Math.round(exact.reduce((sum, x) => sum + x, 0))) - cells.reduce((sum, n) => sum + n, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    cells[i] = (cells[i] ?? 0) + 1
    left -= 1
  }
  return cells
}

/** Until a reset, shortly: `25m`, `2h10m`, `3d4h`. */
export function fmtUntil(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h${String(m % 60).padStart(2, '0')}m`
  return `${Math.floor(h / 24)}d${h % 24}h`
}

/** A plain bar: `percent` of `width` filled in its level's colour. */
function drawMeter({ Text }: Draw, percent: number, width: number): RenderElement {
  const filled = Math.max(0, Math.min(width, Math.round((Math.min(100, percent) / 100) * width)))
  return (
    <Text>
      <Text color={levelColorOf(percent)}>{'█'.repeat(filled)}</Text>
      <Text color={PANE_THEME.line}>{'░'.repeat(width - filled)}</Text>
    </Text>
  )
}

/** The window as /context colours it: used rows in their colour, then the reserve and the free space. */
function drawContextBar(el: Draw, usage: UsageSnap, width: number): RenderElement {
  const { Text } = el
  const parts = usage.categories
  const total = parts.reduce((sum, part) => sum + part.tokens, 0)
  if (parts.length === 0 || total <= 0) return drawMeter(el, Math.max(0, usage.percent), width)
  const cells = cellsOf(
    parts.map(part => part.tokens),
    Math.max(total, usage.window),
    width,
  )
  const used = cells.reduce((sum, n) => sum + n, 0)
  return (
    <Text wrap="clip">
      {parts.map((part, i) => {
        const n = cells[i] ?? 0
        if (n === 0) return null
        if (part.kind === 'free') return <Text color={PANE_THEME.line}>{'░'.repeat(n)}</Text>
        if (part.kind === 'buffer') return <Text color={PANE_THEME.soft}>{'▒'.repeat(n)}</Text>
        return <Text color={part.color}>{'█'.repeat(n)}</Text>
      })}
      {used < width && <Text color={PANE_THEME.line}>{'░'.repeat(width - used)}</Text>}
    </Text>
  )
}

/** One label-and-figure row of the section. */
function drawFigure(el: Draw, mark: RenderElement, name: string, figure: string): RenderElement {
  const { Box, Text } = el
  return (
    <Box flexDirection="row">
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end">
          {'  '}
          {mark}
          <Text color={PANE_THEME.text}> {name}</Text>
        </Text>
      </Box>
      <Box flexShrink={0} marginLeft={1}>
        <Text color={PANE_THEME.soft}>{figure}</Text>
      </Box>
    </Box>
  )
}

/** Section two: the context window as /context breaks it down, and the plan's usage. */
function drawUsage(el: Draw, data: ViewData): RenderElement {
  const { Box, Text } = el
  const usage = data.usage
  const hasContext = usage !== null && (usage.percent >= 0 || usage.categories.length > 0)
  const right =
    usage !== null && usage.percent >= 0 ? (
      <Text color={levelColorOf(usage.percent)} weight="bold">
        {usage.percent}%
      </Text>
    ) : undefined
  const barWidth = Math.max(10, Math.min(40, data.columns - 4))
  const brainRow = drawBrain(el, data.brain)

  if (usage === null || (!hasContext && usage.limits.length === 0)) {
    return (
      <Box flexDirection="column">
        {drawSectionTitle(el, 'Context 與用量', '')}
        {brainRow}
        <Text color={PANE_THEME.soft}>{'  '}還沒有用量資料；第一個回覆之後就會出現。</Text>
      </Box>
    )
  }

  const used = usage.categories
    .filter(part => part.kind === 'used')
    .sort((a, b) => b.tokens - a.tokens)
  const shownUsed = used.slice(0, MAX_CATEGORIES)
  const others = used.slice(MAX_CATEGORIES).reduce((sum, part) => sum + part.tokens, 0)
  const free = usage.categories.find(part => part.kind === 'free')
  const reserve = usage.categories.find(part => part.kind === 'buffer')
  const toCompact = usage.autoCompactAt > 0 ? usage.autoCompactAt - usage.tokens : 0
  const limitBar = Math.max(6, Math.min(12, data.columns - 30))

  return (
    <Box flexDirection="column">
      {drawSectionTitle(el, 'Context 與用量', '', right)}
      {brainRow}
      {hasContext && (
        <Box flexDirection="column">
          <Text>
            {'  '}
            {drawContextBar(el, usage, barWidth)}
          </Text>
          <Text color={PANE_THEME.soft} wrap="truncate-end">
            {'  '}
            {fmtTokens(usage.tokens)} / {fmtTokens(usage.window)} tokens
          </Text>
          {shownUsed.map(part =>
            drawFigure(el, <Text color={part.color}>■</Text>, CATEGORY_NAMES[part.name] ?? part.name, fmtTokens(part.tokens)),
          )}
          {others > 0 && drawFigure(el, <Text color={PANE_THEME.soft}>■</Text>, '其他', fmtTokens(others))}
          {free !== undefined &&
            drawFigure(el, <Text color={PANE_THEME.line}>░</Text>, CATEGORY_NAMES[free.name] ?? free.name, fmtTokens(free.tokens))}
          {reserve !== undefined &&
            drawFigure(
              el,
              <Text color={PANE_THEME.soft}>▒</Text>,
              CATEGORY_NAMES[reserve.name] ?? reserve.name,
              fmtTokens(reserve.tokens),
            )}
          {usage.autoCompactAt > 0 && (
            <Text color={toCompact <= 0 ? PANE_THEME.removed : PANE_THEME.soft} wrap="truncate-end">
              {'  '}自動壓縮於 {fmtTokens(usage.autoCompactAt)}
              {toCompact > 0 ? `，還有 ${fmtTokens(toCompact)}` : '，即將壓縮'}
            </Text>
          )}
        </Box>
      )}
      {usage.limits.length > 0 && (
        <Box flexDirection="column" marginTop={hasContext ? 1 : 0}>
          <Text color={PANE_THEME.title}>{'  '}方案用量</Text>
          {usage.limits.map(limit => {
            const resetsAt = limit.resetsAt.length > 0 ? Date.parse(limit.resetsAt) : NaN
            const until = Number.isNaN(resetsAt) ? '' : ` ${fmtUntil(resetsAt - data.now)} 後重置`
            return (
              <Box key={limit.kind} flexDirection="row">
                <Box flexShrink={0} width={12}>
                  <Text color={PANE_THEME.text} wrap="truncate-end">
                    {'  '}
                    {LIMIT_NAMES[limit.kind] ?? limit.kind}
                  </Text>
                </Box>
                <Box flexGrow={1} flexShrink={1}>
                  <Text wrap="truncate-end">
                    {drawMeter(el, limit.percent, limitBar)}
                    <Text color={levelColorOf(limit.percent)}> {limit.percent}%</Text>
                    <Text color={PANE_THEME.soft}>{until}</Text>
                  </Text>
                </Box>
              </Box>
            )
          })}
        </Box>
      )}
      {usage.costUsd >= 0 && (
        <Text color={PANE_THEME.soft} wrap="truncate-end">
          {'  '}估計費用 ${usage.costUsd.toFixed(2)}（本機估算，不是帳單）
        </Text>
      )}
    </Box>
  )
}

/** Section one: what this session does, every agent as a tree. */
function drawSession(el: Draw, data: ViewData, frame: number): RenderElement {
  const { Box, Text } = el
  const active = data.rows.filter(isActive).length
  const done = data.rows.filter(row => row.phase === 'done').length
  // One column short of the pane: a line that fills it exactly wraps when the width shifts.
  const width = Math.max(12, data.columns - 1)
  const hasSubagents = data.rows.some(row => row.key !== 'main')
  const items = treeOf(data.rows, () => true, '')
  const right =
    active > 0 ? (
      <Text color={PANE_THEME.accent}>
        {SPIN[frame % SPIN.length]} {active} 個工作中
      </Text>
    ) : (
      <Text color={PANE_THEME.soft}>{done > 0 ? `${done} 個已完成` : '閒置'}</Text>
    )

  return (
    <Box flexDirection="column">
      {drawSectionTitle(el, '目前 session', '', right)}
      {drawScanner(el, width, frame, active > 0)}
      {drawMainAside(el, data, items, frame, width, 999)}
      {!hasSubagents && <Text color={PANE_THEME.soft}>{'  '}還沒有 subagent；派工之後會從主對話分支出來。</Text>}
    </Box>
  )
}

/**
 * What the pane's drawing may come to: the engine refuses a Client tree past
 * 100,000 characters, and a frame's size moves a little with the animation.
 */
const PANE_BUDGET = 80_000

/** How many rooms fit the budget, worked out once per peer list. */
const roomCaps = new WeakMap<readonly PeerRow[], number>()

/** The size of a drawing as the engine counts it, near enough. */
function sizeOf(tree: RenderElement): number {
  try {
    return JSON.stringify(tree)?.length ?? 0
  } catch {
    return 0
  }
}

/** The most rooms, up to MAX_ROOMS, that keep the pane under PANE_BUDGET; fewer the busier the rest. */
function roomCapOf(el: Draw, data: ViewData): number {
  const known = roomCaps.get(data.peers)
  if (known !== undefined) return known
  let cap = Math.min(data.tab === 'sessions' ? MAX_TAB_ROOMS : MAX_ROOMS, data.peers.length)
  while (cap > 0 && sizeOf(drawPane(el, data, 0, cap)) > PANE_BUDGET) cap -= 1
  roomCaps.set(data.peers, cap)
  return cap
}

/** The pane body, for one frame of the animation: this session, its usage, its changed files, the other sessions. */
export function drawAgents(el: Draw, data: ViewData, frame: number, openFile: OpenFile = () => {}): RenderElement {
  return drawPane(el, data, frame, roomCapOf(el, data), openFile)
}

function drawPane(
  el: Draw,
  data: ViewData,
  frame: number,
  roomCap: number,
  openFile: OpenFile = () => {},
): RenderElement {
  if (data.tab === 'agents') return drawSession(el, data, frame)
  if (data.tab === 'usage') return drawUsage(el, data)
  if (data.tab === 'sessions') return drawPeers(el, data, frame, roomCap)
  const { Box, Text } = el
  const rule = (
    <Text color={PANE_THEME.line} wrap="clip">
      {'┄'.repeat(Math.max(12, data.columns - 1))}
    </Text>
  )
  return (
    <Box flexDirection="column">
      {drawSession(el, data, frame)}
      <Box marginTop={1} marginBottom={1}>
        {rule}
      </Box>
      {drawUsage(el, data)}
      <Box marginTop={1} marginBottom={1}>
        {rule}
      </Box>
      {drawFiles(el, data, openFile)}
      <Box marginTop={1} marginBottom={1}>
        {rule}
      </Box>
      {drawPeers(el, data, frame, roomCap)}
    </Box>
  )
}

/** The fewest columns the list needs beside the main conversation; with less it goes below. */
const MIN_LIST = 28

/**
 * The main conversation large on the left, its character over its name and
 * what it does; the agents it started listed down the right, each on
 * its branch, or below it where `width` is too narrow for both. `room`: the
 * rows the list may take.
 */
function drawMainAside(
  el: Draw,
  data: ViewData,
  items: TreeItem[],
  frame: number,
  width: number,
  room: number,
): RenderElement {
  const { Box, Text } = el
  const [root, ...branches] = items
  if (root === undefined) return <Text color={PANE_THEME.soft}> </Text>
  const sprite = spriteOf(data, root.row, 0, frame)
  const row = root.row
  const time = timeOf(row, data.now)
  const mainWidth = Math.max(16, sprite.width)
  // A wide subagent needs room for its text beside it too.
  const minList = Math.max(MIN_LIST, (data.subCharacters[0]?.width ?? 0) + 22)
  const isBeside = width - mainWidth - 2 >= minList
  const main = (
    <Box flexDirection="column" flexShrink={0} width={mainWidth} marginRight={branches.length > 0 ? 0 : 2}>
      {sprite.lines.map((_, i) => drawSpriteRow(el, sprite, i))}
      <Text wrap="truncate-end">
        <Text weight="bold" color={row.color}>
          {row.title}
        </Text>
        {time.length > 0 && <Text color={PANE_THEME.soft}> {time}</Text>}
      </Text>
      <Text wrap="truncate-end">
        <Text color={verbColorOf(row)} weight={row.phase === 'tool' ? 'bold' : 'regular'}>
          {row.verb}
          {dotsOf(row, frame)}
        </Text>
        {row.detail.length > 0 && <Text color={PANE_THEME.soft}> {row.detail}</Text>}
      </Text>
    </Box>
  )
  if (branches.length === 0) return main

  const subData: ViewData = data.subCharacters.length > 0 ? { ...data, characters: data.subCharacters } : data
  // One row goes to the list's title.
  const { shown, hidden } = fit(subData, branches, Math.max(3, room - 1))
  const isLive = branches.some(item => isActive(item.row))
  const listWidth = isBeside ? width - mainWidth - 2 : width
  let at = 1
  const blocks = shown.map((item, i) => {
    const above = shown[i - 1]
    const isSpaced = above === undefined ? !isBeside : !(isEnded(item.row) && isEnded(above.row))
    const block = drawBlock(el, subData, item, {
      index: i + 1,
      frame,
      width: listWidth,
      joinsMain: isBeside && i === 0,
      isSpaced,
      at,
      isLive,
    })
    at += costOf(subData, item)
    return block
  })
  const list = (
    <Box flexDirection="column" flexGrow={1} flexShrink={1}>
      {drawListTitle(el, data, frame, listWidth)}
      {blocks}
      {hidden > 0 && (
        <Box marginTop={1}>
          <Text color={PANE_THEME.soft}>還有 {hidden} 個 agent 在工作；輸入 /agent-watch 看全部</Text>
        </Box>
      )}
    </Box>
  )

  if (!isBeside) {
    return (
      <Box flexDirection="column">
        {main}
        <Box marginTop={1}>{list}</Box>
      </Box>
    )
  }
  return (
    <Box flexDirection="row">
      {main}
      <Box flexDirection="column" flexShrink={0} width={2}>
        <Text> </Text>
        {drawWire(el, '──', 0, frame, isLive)}
      </Box>
      {list}
    </Box>
  )
}

/** The agents at work, fitted to the site's rows: the band and the main screen. */
function drawWorkingTree(el: Draw, data: ViewData, frame: number): RenderElement {
  const { Box } = el
  const items = treeOf(data.rows, isActive, '')
  const subs = data.subCharacters.length > 0 ? data.subCharacters : data.characters
  // Room for the site's rows, up to a cap; but always for two branches.
  const tallest = Math.max(2, ...subs.map(one => one.height))
  const room = Math.max(Math.min(TREE_MAX_ROWS, Math.max(3, data.maxRows)), tallest * 2 + 2)
  const width = Math.min(TREE_MAX_COLUMNS, Math.max(24, data.columns))

  return (
    <Box flexDirection="column" width={width}>
      {drawMainAside(el, data, items, frame, width, room)}
    </Box>
  )
}

/** Above the prompt: the agents at work, branching off the main conversation. */
export function drawBand(el: Draw, data: ViewData, frame: number): RenderElement {
  return drawWorkingTree(el, data, frame)
}

/** Under the main screen's working line: the session, and the agents at work branching off it. */
export function drawSpinner(el: Draw, data: ViewData, frame: number): RenderElement {
  return drawWorkingTree(el, data, frame)
}

// ---------------------------------------------------------------------------
// The animated surface module

type Local = {
  frame: number
  /** Mutable bookkeeping kept across calls without a redraw. */
  live: { isActive: boolean; seenNow: number; baseFrame: number; hasReported: boolean }
}

/** Props as they arrived, made whole: an instance may be handed an older shape. */
function wholeOf(raw: Partial<ViewData> | undefined): ViewData {
  const given = raw ?? {}
  return {
    mode: given.mode === 'pane' || given.mode === 'spinner' ? given.mode : 'band',
    tab: given.tab === 'agents' || given.tab === 'usage' || given.tab === 'sessions' ? given.tab : 'dashboard',
    peers: Array.isArray(given.peers) ? given.peers : [],
    files: Array.isArray(given.files) ? given.files : [],
    usage:
      given.usage !== null && typeof given.usage === 'object' && Array.isArray(given.usage.categories)
        ? given.usage
        : null,
    brain:
      given.brain !== null && typeof given.brain === 'object' && typeof given.brain.model === 'string'
        ? given.brain
        : null,
    rows: Array.isArray(given.rows) ? given.rows : [],
    characters: Array.isArray(given.characters) ? given.characters : [],
    peerCharacters: Array.isArray(given.peerCharacters) ? given.peerCharacters : [],
    subCharacters: Array.isArray(given.subCharacters) ? given.subCharacters : [],
    now: typeof given.now === 'number' ? given.now : 0,
    columns: typeof given.columns === 'number' ? given.columns : 40,
    maxRows: typeof given.maxRows === 'number' ? given.maxRows : 12,
  }
}

/** The animated surface module: ticks only while some agent is working. */
const AgentsView: ClientModule<ViewData, Local> = (raw, surface) => {
  try {
    const data = wholeOf(raw)
    let state = surface.state
    if (state === undefined) {
      state = { frame: 0, live: { isActive: false, seenNow: data.now, baseFrame: 0, hasReported: false } }
      surface.every(TICK, () => {
        const current = surface.state
        if (current !== undefined && current.live.isActive) {
          surface.setState({ frame: current.frame + 1, live: current.live })
        }
      })
      surface.setState(state)
      surface.post({
        kind: 'mounted',
        mode: data.mode,
        rows: data.rows.length,
        characters: data.characters.map(one => `${one.id}:${one.height}x${one.width}`),
        columns: surface.columns,
      })
    }

    const { live } = state
    if (data.characters.length === 0 && !live.hasReported) {
      live.hasReported = true
      const keys = raw !== null && typeof raw === 'object' ? Object.keys(raw) : [typeof raw]
      surface.post({ kind: 'no-characters', keys })
    }
    if (live.seenNow !== data.now) {
      live.seenNow = data.now
      live.baseFrame = state.frame
    }
    live.isActive = data.rows.some(isActive) || data.peers.some(peer => peer.isBusy)

    const now = data.now + (state.frame - live.baseFrame) * TICK
    const columns = surface.columns > 0 ? surface.columns : data.columns

    const shown = { ...data, now, columns }
    if (data.mode === 'pane') {
      return drawAgents(surface.elements, shown, state.frame, key => surface.post({ kind: 'open-diff', key }))
    }
    return (data.mode === 'band' ? drawBand : drawSpinner)(surface.elements, shown, state.frame)
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    surface.post({ kind: 'error', message })
    const { Text } = surface.elements
    return <Text color="error">agent-watch 畫面出錯：{message}</Text>
  }
}

export default AgentsView
