// The pane's diff tab: what this session did to one file, edit by edit, the
// latest first. Drawn by the hooks module itself (nothing in it animates), so
// its buttons answer to the pane's focus and hotkeys as well as to a click.
import type { Elements, RenderElement } from 'claude-code'

import type { FilePatch } from '../types'
import { PAGE_RUNS, drawPatch, type Budget } from './code'
import { PANE_THEME, type FileRow } from './view'

/** Lines one edit's diff keeps; a drawing may hold 100,000 characters of code in all. */
const MAX_LINES = 400
const MAX_CHARS = 16_000
/** What the page draws in all, the latest edits first. */
const PAGE_CHARS = 60_000
const PAGE_LINES = 1_000

type Hunk = { oldStart: number; newStart: number; lines: string[] }

/** The hunks of a file tool's result: its structured patch, or a created file as all added. */
function hunksOf(result: unknown): Hunk[] {
  const given = (result ?? {}) as { structuredPatch?: unknown; type?: unknown; content?: unknown }
  const hunks: Hunk[] = []
  for (const raw of Array.isArray(given.structuredPatch) ? given.structuredPatch : []) {
    const one = (raw ?? {}) as { oldStart?: unknown; newStart?: unknown; lines?: unknown }
    if (!Array.isArray(one.lines)) continue
    hunks.push({
      oldStart: typeof one.oldStart === 'number' ? one.oldStart : 1,
      newStart: typeof one.newStart === 'number' ? one.newStart : 1,
      lines: one.lines.filter((line): line is string => typeof line === 'string' && /^[ +-]/.test(line)),
    })
  }
  if (hunks.length === 0 && given.type === 'create' && typeof given.content === 'string' && given.content.length > 0) {
    const lines = given.content.replace(/\n$/, '').split('\n')
    hunks.push({ oldStart: 0, newStart: 1, lines: lines.map(line => `+${line}`) })
  }
  return hunks
}

/**
 * A file tool's result as unified-diff hunks, cut to a size worth keeping:
 * each header counts the lines kept, so a cut diff still parses. `hidden` is
 * how many lines went.
 */
export function diffOf(result: unknown): { source: string; hidden: number } {
  const out: string[] = []
  let kept = 0
  let chars = 0
  let hidden = 0
  for (const hunk of hunksOf(result)) {
    const lines: string[] = []
    for (const raw of hunk.lines) {
      // Control characters, a CRLF file's \r among them, are refused in a drawing.
      const line = raw.replace(/[\u0000-\u0008\u000a-\u001f\u007f-\u009f]/g, '')
      if (hidden > 0 || kept >= MAX_LINES || chars + line.length > MAX_CHARS) {
        hidden++
        continue
      }
      lines.push(line)
      kept++
      chars += line.length + 1
    }
    if (lines.length === 0) continue
    const before = lines.filter(line => !line.startsWith('+')).length
    const after = lines.filter(line => !line.startsWith('-')).length
    out.push(`@@ -${hunk.oldStart},${before} +${hunk.newStart},${after} @@`, ...lines)
  }
  return { source: out.join('\n'), hidden }
}

/** The changed files the tab lists above the diff. */
const MAX_LISTED = 8

type Draw = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button'>

/** The diff tab: the changed files, and the diff of the one picked (the latest changed when none is). */
export function drawDiff(
  el: Draw,
  files: FileRow[],
  picked: string,
  patches: FilePatch[],
  columns: number,
  open: (key: string) => Promise<void>,
): RenderElement {
  const { Box, Text, Button } = el
  const at = Math.max(0, files.findIndex(one => one.key === picked))
  const file = files[at]
  if (file === undefined) {
    return <Text color={PANE_THEME.soft}>這個 session 還沒有修改檔案；有修改之後，diff 會出現在這裡。</Text>
  }
  // The list's window, the picked file always in it.
  const from = Math.max(0, Math.min(at - MAX_LISTED + 1, files.length - MAX_LISTED))
  const previous = files[at - 1]
  const next = files[at + 1]
  const rule = (
    <Text color={PANE_THEME.line} wrap="clip">
      {'─'.repeat(Math.max(12, columns - 1))}
    </Text>
  )

  // The latest edits that fit the page.
  const latest = patches.filter(patch => patch.key === file.key).reverse()
  const shown: FilePatch[] = []
  let chars = 0
  let lines = 0
  for (const patch of latest) {
    const size = patch.source.split('\n').length
    if (shown.length > 0 && (chars + patch.source.length > PAGE_CHARS || lines + size > PAGE_LINES)) break
    shown.push(patch)
    chars += patch.source.length
    lines += size
  }
  const budget: Budget = { runs: PAGE_RUNS }
  const earlier = file.edits - shown.length

  return (
    <Box flexDirection="column">
      <Box flexDirection="row">
        <Box flexGrow={1} flexShrink={1}>
          <Text color={PANE_THEME.title} weight="bold">
            修改的檔案
          </Text>
        </Box>
        {previous !== undefined && (
          <Box flexShrink={0} marginLeft={2}>
            <Button key="diff-previous" hotkey="p" plain onPress={() => open(previous.key)}>
              上一個
            </Button>
          </Box>
        )}
        {next !== undefined && (
          <Box flexShrink={0} marginLeft={2}>
            <Button key="diff-next" hotkey="n" plain onPress={() => open(next.key)}>
              下一個
            </Button>
          </Box>
        )}
        <Box flexShrink={0} marginLeft={2}>
          <Text color={PANE_THEME.soft}>{`${at + 1}/${files.length}`}</Text>
        </Box>
      </Box>
      {files.slice(from, from + MAX_LISTED).map(one => {
        const isPicked = one.key === file.key
        return (
          <Button
            key={`pick:${one.key}`}
            label={`${one.name} +${one.added} -${one.removed}`}
            plain
            onPress={() => open(one.key)}
          >
            <Box flexDirection="row">
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="truncate-end">
                  <Text color={PANE_THEME.accent}>{isPicked ? '▸ ' : '  '}</Text>
                  <Text color={PANE_THEME.text} weight={isPicked ? 'bold' : 'regular'}>
                    {one.name}
                  </Text>
                  <Text color={PANE_THEME.soft}> {one.dir}</Text>
                </Text>
              </Box>
              <Box flexShrink={0} marginLeft={1}>
                <Text>
                  <Text color={PANE_THEME.added}>+{one.added}</Text>
                  <Text color={PANE_THEME.removed}> -{one.removed}</Text>
                </Text>
              </Box>
            </Box>
          </Button>
        )
      })}
      {files.length > MAX_LISTED && (
        <Text color={PANE_THEME.soft}>
          {'   '}顯示第 {from + 1}–{from + MAX_LISTED} 個，共 {files.length} 個；用「上一個 / 下一個」看其他檔案
        </Text>
      )}
      {rule}
      <Box flexDirection="row">
        <Box flexGrow={1} flexShrink={1}>
          <Text wrap="truncate-end">
            <Text color={PANE_THEME.accent}>{'▌ '}</Text>
            <Text color={PANE_THEME.title} weight="bold">
              {file.name}
            </Text>
            {file.isNew && <Text color={PANE_THEME.accent}> 新</Text>}
          </Text>
        </Box>
        <Box flexShrink={0} marginLeft={1}>
          <Text>
            <Text color={PANE_THEME.added}>+{file.added}</Text>
            <Text color={PANE_THEME.removed}> -{file.removed}</Text>
          </Text>
        </Box>
      </Box>
      <Text color={PANE_THEME.soft} wrap="truncate-start">
        {'  '}
        {file.dir}
      </Text>
      {shown.map((patch, i) => (
        <Box key={`edit-${file.edits - i}`} flexDirection="column" marginTop={1}>
          <Text wrap="truncate-end">
            <Text color={PANE_THEME.title}>第 {file.edits - i} 次修改</Text>
            <Text color={PANE_THEME.soft}> · {patch.by}</Text>
          </Text>
          {patch.source.length > 0 ? (
            drawPatch(el, patch.source, file.name, budget)
          ) : (
            <Text color={PANE_THEME.soft}>{'  '}這次修改沒有提供 diff（例如 notebook）</Text>
          )}
          {patch.hidden > 0 && (
            <Text color={PANE_THEME.soft}>
              {'  '}⋯ 內容太長，還有 {patch.hidden} 行沒顯示
            </Text>
          )}
        </Box>
      ))}
      {earlier > 0 && (
        <Box marginTop={1}>
          <Text color={PANE_THEME.soft}>{'  '}還有 {earlier} 次較早的修改沒有保留 diff</Text>
        </Box>
      )}
    </Box>
  )
}
