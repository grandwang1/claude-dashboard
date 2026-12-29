// A diff drawn in the pane's own colours. The engine's Code element takes its
// colours from the person's theme, never from the plugin: under a light theme
// its plain text is black, which cannot be read on the pane's dark background.
import type { Elements, RenderElement } from 'claude-code'

import { PANE_THEME } from './view'

/** The colours of the code, all readable on the pane's background and on both tints. */
export const CODE_THEME = {
  plain: PANE_THEME.text,
  comment: '#9fb0cf',
  string: '#b9e78f',
  number: '#ffc48a',
  keyword: '#d3b3ff',
  type: '#ffdf8a',
  call: '#8fc7ff',
  gutter: '#8fa6cf',
  addedTint: '#123c42',
  removedTint: '#47233f',
} as const

type Kind = 'plain' | 'comment' | 'string' | 'number' | 'keyword' | 'type' | 'call'
type Run = { text: string; kind: Kind }
type Line = { sign: ' ' | '+' | '-' | '@'; number: number; text: string }

/**
 * Coloured runs one page may still draw, shared by its diffs. A tree holds
 * 20,000 nodes and a run is two, so lines past it are drawn in one colour.
 */
export type Budget = { runs: number }
export const PAGE_RUNS = 4_000

const PROSE = /\.(md|markdown|txt|log|csv)$/i
const HASH = /(\.(py|sh|zsh|bash|rb|ya?ml|toml|ini|conf|ghostty|r|pl)|(^|\/)(Dockerfile|Makefile|\.gitignore|\.env.*))$/i
const REST = '|("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|\x60(?:\\\\.|[^\x60\\\\])*\x60?)|(\\b\\d[\\w.]*)|([A-Za-z_$][\\w$]*)'
const SLASH_TOKENS = new RegExp('((?<!:)//.*|/\\*.*?(?:\\*/|$))' + REST, 'g')
const HASH_TOKENS = new RegExp('((?<![\\w$])#.*)' + REST, 'g')

const KEYWORDS = new Set(
  (
    'abstract and as assert async await break case catch class const continue def default defer del delete do elif else ' +
    'enum except export extends false False final finally fn for from func function global go if impl implements import in ' +
    'instanceof interface is lambda let match mod mut new nil None nonlocal not null of or package pass private protected ' +
    'pub public raise readonly return satisfies select self static struct super switch this throw trait true True try type ' +
    'typeof undefined union unsafe use var void where while with yield'
  ).split(' '),
)

/** One line of code as runs of one colour each; neighbours of a kind are one run. */
export function runsOf(text: string, path: string): Run[] {
  if (PROSE.test(path)) return [{ text, kind: 'plain' }]
  const isHash = HASH.test(path)
  // A line inside a block comment, by how such lines are usually written.
  if (!isHash && /^\s*\*(\s|\/|$)/.test(text)) return [{ text, kind: 'comment' }]
  const runs: Run[] = []
  const add = (part: string, kind: Kind): void => {
    if (part.length === 0) return
    const last = runs[runs.length - 1]
    if (last !== undefined && last.kind === kind) last.text += part
    else runs.push({ text: part, kind })
  }
  let at = 0
  for (const found of text.matchAll(isHash ? HASH_TOKENS : SLASH_TOKENS)) {
    const token = found[0]
    const end = found.index + token.length
    add(text.slice(at, found.index), 'plain')
    if (found[1] !== undefined) add(token, 'comment')
    else if (found[2] !== undefined) add(token, 'string')
    else if (found[3] !== undefined) add(token, 'number')
    else if (KEYWORDS.has(token) && text[found.index - 1] !== '.') add(token, 'keyword')
    else if (text[end] === '(') add(token, 'call')
    else if (/^[A-Z][A-Za-z0-9]*[a-z]/.test(token)) add(token, 'type')
    else add(token, 'plain')
    at = end
  }
  add(text.slice(at), 'plain')
  return runs
}

/** The lines of a unified diff, each with the number it has in its file; '@' stands between two hunks. */
export function linesOf(source: string): Line[] {
  const lines: Line[] = []
  let before = 0
  let after = 0
  for (const raw of source.split('\n')) {
    const header = /^@@ -(\d+),\d+ \+(\d+),\d+ @@/.exec(raw)
    if (header !== null) {
      if (lines.length > 0) lines.push({ sign: '@', number: 0, text: '' })
      before = Number(header[1])
      after = Number(header[2])
      continue
    }
    const text = raw.slice(1).replace(/\t/g, '    ')
    if (raw.startsWith('-')) lines.push({ sign: '-', number: before++, text })
    else if (raw.startsWith('+')) lines.push({ sign: '+', number: after++, text })
    else {
      lines.push({ sign: ' ', number: after++, text })
      before++
    }
  }
  return lines
}

/** A diff: line numbers, a mark and a tint for each changed line, the code beside them. */
export function drawPatch(
  el: Pick<Elements['terminal'], 'Box' | 'Text'>,
  source: string,
  path: string,
  budget: Budget,
): RenderElement {
  const { Box, Text } = el
  const lines = linesOf(source)
  const digits = lines.reduce((most, line) => Math.max(most, String(line.number).length), 1)
  return (
    <Box flexDirection="column">
      {lines.map(line => {
        if (line.sign === '@') return <Text color={CODE_THEME.gutter}>{' '.repeat(digits) + ' ⋯'}</Text>
        const color = line.sign === '+' ? PANE_THEME.added : line.sign === '-' ? PANE_THEME.removed : CODE_THEME.gutter
        const tint = line.sign === '+' ? CODE_THEME.addedTint : line.sign === '-' ? CODE_THEME.removedTint : PANE_THEME.background
        const text = line.text.length > 0 ? line.text : ' '
        const coloured = budget.runs > 0 ? runsOf(text, path) : []
        const isColoured = coloured.length > 0 && coloured.length <= budget.runs
        if (isColoured) budget.runs -= coloured.length
        const runs: Run[] = isColoured ? coloured : [{ text, kind: 'plain' }]
        return (
          <Box flexDirection="row" backgroundColor={tint}>
            <Box flexShrink={0}>
              <Text color={color}>{String(line.number).padStart(digits) + ' ' + line.sign + ' '}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>
              <Text>
                {runs.map(run => (
                  <Text color={CODE_THEME[run.kind]}>{run.text}</Text>
                ))}
              </Text>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}
