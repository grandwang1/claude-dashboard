import { cyrene } from '../hooks/characters/cyrene'
import { ezreal } from '../hooks/characters/ezreal'
import { teemo } from '../hooks/characters/teemo'
import { firefly } from '../hooks/characters/firefly'
import { jhin } from '../hooks/characters/jhin'
import type { AgentInfo, On, ToolCallArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { CHARACTERS, characterById, problemsOf } from '../hooks/characters'
import { CODE_THEME, linesOf, runsOf } from '../hooks/code'
import { diffOf } from '../hooks/diff'
import { activityIn } from '../hooks/register'
import { BAND_CLIENT_KEY, PANE_CLIENT_KEY, PANE_THEME, ROOM_HEIGHT, ROOM_WIDTH, SPINNER_CLIENT_KEY, modelNameOf, roomPixels } from '../hooks/view'

// ---------------------------------------------------------------------------
// Fixtures

const PANE = {
  plugin: 'agent-watch',
  component: 'Pane',
  requestId: 'agent-watch',
  props: {
    title: 'Agents',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const BAND = {
  plugin: 'agent-watch',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const SPINNER = {
  plugin: 'agent-watch',
  component: 'Spinner',
  requestId: 'main',
  props: { word: 'Sauteing', message: null, suffix: '…', mode: 'thinking' },
} as const

const EXPLORE: AgentInfo = {
  id: 'a1',
  description: '找出登入流程',
  type: 'Explore',
  status: 'running',
  kind: 'local_agent',
  taskStatus: 'running',
  label: '找出登入流程',
  startTime: 1_000,
  cwd: '/',
  tokenCount: 4_200,
  tokenSamples: [0, 1_000, 2_500, 4_200],
  hasRow: true,
}

/** A subagent EXPLORE started: a branch off a branch. */
const NESTED: AgentInfo = {
  ...EXPLORE,
  id: 'a2',
  description: '讀設定檔',
  label: '讀設定檔',
  parentId: 'a1',
}

const CROWD: AgentInfo[] = ['甲', '乙', '丙', '丁', '戊'].map((name, i) => ({
  ...EXPLORE,
  id: `c${i}`,
  description: `小人${name}`,
  label: `小人${name}`,
}))

/** Starts a session whose agent list answers `agents`, and lets the first poll land. */
async function withAgents($: Engine, on: On, agents: AgentInfo[]): Promise<void> {
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'agent-watch' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: agents }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(1_000)
}

/** Runs one tool call held open, so a test can look at the drawings meanwhile. */
async function whileRunning($: Engine, on: On, input: ToolCallArgs, look: () => Promise<void>): Promise<void> {
  const clock = mock.clock(on)
  let release = (): void => {}
  const gate = new Promise<void>(resolve => {
    release = resolve
  })
  on('tool.run', async () => {
    await gate
    return { result: {} }
  })
  const call = $.tool.call(input)
  await clock.settle()
  await look()
  release()
  await call
}

// ---------------------------------------------------------------------------
// Characters

test('every character is well formed, at every size', () => {
  expect(CHARACTERS.length).toBeGreaterThan(0)
  for (const character of CHARACTERS) {
    expect({ id: character.id, problems: problemsOf(character) }).toEqual({
      id: character.id,
      problems: [],
    })
  }
})

test('small Clawd is the same creature scaled down, with every action', () => {
  const large = characterById('clawd', 'large')
  const small = characterById('clawd', 'small')
  expect([large.height, large.width]).toEqual([3, 9])
  expect([small.height, small.width]).toEqual([2, 5])
  expect(Object.keys(small.actions).sort()).toEqual(Object.keys(large.actions).sort())
})

test('a character with no small drawing keeps its own size', () => {
  expect(characterById('stick', 'small').height).toBe(characterById('stick', 'large').height)
})

test('the stick figure plays when picked, reading', { options: { character: 'stick' } }, async ($, on) => {
  await whileRunning($, on, { tool: 'Read', file_path: '/src/a.ts' }, async () => {
    const ui = await $.ui.mount({ ...SPINNER, props: { ...SPINNER.props, mode: 'tool-use' }, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /\(o\.o\)/, in: SPINNER_CLIENT_KEY }))?.text).toContain('[=]')
    await ui.unmount()
  })
})

test('an action a character lacks falls back to the general one', { options: { character: 'stick' } }, async ($, on) => {
  // The stick figure has no `work.search`: it plays `work`.
  await whileRunning($, on, { tool: 'Grep', pattern: 'login' }, async () => {
    const ui = await $.ui.mount({ ...SPINNER, props: { ...SPINNER.props, mode: 'tool-use' }, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /\(>_</, in: SPINNER_CLIENT_KEY }))?.text).toContain('(>_<)')
    await ui.unmount()
  })
})

// ---------------------------------------------------------------------------
// The main screen

test('the main screen shows the session and its agents as a tree of small Clawds', async ($, on) => {
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  const inSpinner = { in: SPINNER_CLIENT_KEY }
  expect((await ui.find({ type: 'Text', text: /^主對話$/, ...inSpinner }))?.text).toBe('主對話')
  expect((await ui.find({ type: 'Text', text: /^找出登入流程$/, ...inSpinner }))?.text).toBe('找出登入流程')
  // Both think: the session, from the working line's mode; the subagent, from its status.
  expect(await ui.find({ type: 'Text', text: /^思考中/, ...inSpinner })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ 思考中 $/, ...inSpinner })).toBeDefined()
  // Small Clawd thinking: eyes up, then its body and feet on the row below.
  expect(await ui.find({ type: 'Text', text: /▐▟█▙▌/, ...inSpinner })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /▜▜▀▛▛/, ...inSpinner })).toBeDefined()
  // The subagent's branch, under the trunk.
  expect(await ui.find({ type: 'Text', text: /^── $/, ...inSpinner })).toBeDefined()
  await ui.unmount()
})

test('a subagent of a subagent branches off its own starter', async ($, on) => {
  await withAgents($, on, [EXPLORE, NESTED])

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  // main ── 找出登入流程 ╰─ 讀設定檔: the second branch hangs under the first.
  expect(await ui.find({ type: 'Text', text: /^── $/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ {3}╰─ $/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  await ui.unmount()
})

test('the main screen says which tool the session runs, and animates', async ($, on) => {
  await whileRunning($, on, { tool: 'Bash', command: 'npm test', description: '跑測試' }, async () => {
    const ui = await $.ui.mount({ ...SPINNER, props: { ...SPINNER.props, mode: 'tool-use' }, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /^執行/, in: SPINNER_CLIENT_KEY }))?.text).toContain('跑測試')

    // Clawd runs a command: hands and prompt change on the frame clock
    // (three ticks a pose, so 270 ms is the next one).
    const head = async (): Promise<string | undefined> =>
      (await ui.find({ type: 'Text', text: /[▌▙]>/, in: SPINNER_CLIENT_KEY }))?.text
    const first = await head()
    expect(first).toBeDefined()
    await ui.advance(270)
    expect(await head()).not.toBe(first)
    await ui.unmount()
  })
})

test('the subagent option picks who the subagents are', { options: { subagent: 'cyrene' } }, async ($, on) => {
  await withAgents($, on, [EXPLORE])
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 78 }, surface: 'terminal' })
  // Her rose is drawn; the main conversation is still Clawd.
  const drawn = JSON.stringify(await ui.findAll({ type: 'Text', in: PANE_CLIENT_KEY }))
  expect(drawn).toContain('#8ea6ee')
  await ui.unmount()
})

test('the large size draws Clawd at full size', { options: { size: 'large' } }, async ($, on) => {
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  // Full-size Clawd's feet, the third row of its sprite.
  expect(await ui.find({ type: 'Text', text: /▘▘ ▝▝/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// The band above the prompt

test('the band shows the agents at work while the session is idle', async ($, on) => {
  await withAgents($, on, [EXPLORE])

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /^等你下指示/, in: BAND_CLIENT_KEY })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /^找出登入流程$/, in: BAND_CLIENT_KEY }))?.text).toBe('找出登入流程')
    await ui.unmount()
  }
})

test('the band stays out of the way when nobody works', async ($, on) => {
  await withAgents($, on, [])

  // The band hands the row back to the engine: no drawing of the mod's there.
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /主對話/ })).toBeUndefined()
  await ui.unmount()
})

test('the band fits its tree to its rows and counts the rest', async ($, on) => {
  await withAgents($, on, CROWD)

  // Ten rows, small Clawds: the trunk (2), two branches (1 + 2 each), the notice.
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, maxRows: 10 }, surface: 'terminal' })
  const names = await ui.findAll({ type: 'Text', text: /^小人.$/, in: BAND_CLIENT_KEY })
  expect(new Set(names.map(one => one.text)).size).toBe(2)
  expect((await ui.find({ type: 'Text', text: /還有/, in: BAND_CLIENT_KEY }))?.text).toContain('還有 3 個')
  await ui.unmount()
})

test('at the large size only the main conversation grows', { options: { size: 'large' } }, async ($, on) => {
  await withAgents($, on, CROWD)

  // Ten rows beside the main conversation, the subagents always small: two
  // branches (1 + 2 each) and the notice; only the main conversation grows.
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, maxRows: 10 }, surface: 'terminal' })
  const names = await ui.findAll({ type: 'Text', text: /^小人.$/, in: BAND_CLIENT_KEY })
  expect(new Set(names.map(one => one.text)).size).toBe(2)
  expect((await ui.find({ type: 'Text', text: /還有/, in: BAND_CLIENT_KEY }))?.text).toContain('還有 3 個')
  // The main conversation, at full size: Clawd's feet.
  expect(await ui.find({ type: 'Text', text: /▘▘ ▝▝/, in: BAND_CLIENT_KEY })).toBeDefined()
  await ui.unmount()
})

test('the subagentSize option grows the subagents alone', { options: { subagentSize: 'large' } }, async ($, on) => {
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  // The main conversation is small here, so full-size feet are the subagent's.
  expect(await ui.find({ type: 'Text', text: /▘▘ ▝▝/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  await ui.unmount()
})

test('a crowd of subagents is drawn small whatever the option', { options: { subagentSize: 'large' } }, async ($, on) => {
  await withAgents($, on, CROWD)

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /小人甲/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /▘▘ ▝▝/, in: SPINNER_CLIENT_KEY })).toBeUndefined()
  await ui.unmount()
})

test(
  'three large Castorices still fit every drawing',
  { options: { character: 'castorice', subagent: 'castorice', size: 'large', subagentSize: 'large' } },
  async ($, on) => {
    await withAgents($, on, CROWD.slice(0, 3))

    const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 80 }, surface: 'terminal' })
    expect(await pane.find({ type: 'Text', text: /小人丙/, in: PANE_CLIENT_KEY })).toBeDefined()
    await pane.advance(900)
    expect(await pane.find({ type: 'Text', text: /小人丙/, in: PANE_CLIENT_KEY })).toBeDefined()
    await pane.unmount()

    const spinner = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
    expect(await spinner.find({ type: 'Text', text: /小人甲/, in: SPINNER_CLIENT_KEY })).toBeDefined()
    await spinner.unmount()
  },
)

// ---------------------------------------------------------------------------
// The pane

test('a running tool call shows on the main row, on every surface', async ($, on) => {
  await whileRunning($, on, { tool: 'Bash', command: 'npm test', description: '跑測試' }, async () => {
    for (const surface of ['vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      expect((await ui.find({ type: 'Text', text: /主對話/ }))?.text).toContain('主對話')
      expect((await ui.find({ type: 'Text', text: /^執行/ }))?.text).toContain('跑測試')
      await ui.unmount()
    }

    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      const header = async (): Promise<string | undefined> =>
        (await ui.find({ type: 'Text', text: /工作中/, in: PANE_CLIENT_KEY }))?.text
      const first = await header()
      expect(first).toContain('1 個工作中')
      expect((await ui.find({ type: 'Text', text: /^執行/, in: PANE_CLIENT_KEY }))?.text).toContain('跑測試')

      // The header's spinner moves on the surface's own frame clock.
      await ui.advance(90)
      expect(await header()).not.toBe(first)
      await ui.unmount()
    }
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect((await ui.find({ type: 'Text', text: /^閒置$/ }))?.text).toBe('閒置')
  await ui.unmount()
})

test('the pane lists a subagent on its branch, with its tokens', async ($, on) => {
  await withAgents($, on, [EXPLORE, NESTED])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect((await ui.find({ type: 'Text', text: /^找出登入流程$/ }))?.text).toBe('找出登入流程')
  expect((await ui.find({ type: 'Text', text: /思考中/ }))?.text).toContain('思考中')
  expect((await ui.find({ type: 'Text', text: /tok/ }))?.text).toContain('4.2k tok')
  // Its branch, and the nested one under it.
  expect(await ui.find({ type: 'Text', text: /^── $/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ {3}╰─ $/ })).toBeDefined()
  await ui.unmount()
})

test('a finished agent folds to one row, the list titled with the counts', async ($, on) => {
  await withAgents($, on, [EXPLORE, { ...NESTED, parentId: undefined, status: 'completed' }])

  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 100 }, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /^✓ 讀設定檔$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1 進行 ✓ 1 · 8\.4k tok/ })).toBeDefined()
  // No badge for the one that is over.
  expect(await ui.find({ type: 'Text', text: /^ 完成 $/ })).toBeUndefined()
  await ui.unmount()
})

test('a pane too narrow for both puts the list under Castorice', { options: { character: 'castorice', size: 'large' } }, async ($, on) => {
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  // Below her the first branch hangs off a trunk instead of the line beside her.
  expect(await ui.find({ type: 'Text', text: /^╰─ $/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^── $/ })).toBeUndefined()
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// The pane's sections: other sessions, changed files

test('the pane is three sections: other sessions, changed files, this session', async ($, on) => {
  await withAgents($, on, [])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /其他 session/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /本 session 修改的檔案/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /目前 session/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /沒有其他 session 在執行/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /還沒有修改檔案/ })).toBeDefined()
  await ui.unmount()
})

test('an edit lands in the changed files, with its lines added and removed', async ($, on) => {
  mock.clock(on)
  on('tool.run', () => ({
    result: {
      filePath: '/src/app.ts',
      structuredPatch: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, lines: ['-old', '+new', '+more'] }],
    },
  }))
  await $.tool.call({ tool: 'Edit', file_path: '/src/app.ts', old_string: 'old', new_string: 'new' })
  await $.tool.call({ tool: 'Edit', file_path: '/src/app.ts', old_string: 'new', new_string: 'newer' })

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /^app\.ts$/ })).toBeDefined()
  // Two edits of +2 -1 each, by the main conversation.
  expect(await ui.find({ type: 'Text', text: /^\+4$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ -2$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /主對話 剛剛/ }))?.text).toContain('主對話')
  await ui.unmount()
})

/** The edits whose diff is drawn. */
async function editsIn(ui: { findAll: (query: { type: 'Box' }) => Promise<{ key?: unknown }[]> }): Promise<number> {
  return (await ui.findAll({ type: 'Box' })).filter(one => String(one.key).startsWith('edit-')).length
}

test('a changed file opens its diff in the pane, and back', async ($, on) => {
  mock.clock(on)
  on('ui.scroll', () => ({}))
  on('tool.run', (_, e) => {
    const path = String((e as unknown as { file_path?: unknown }).file_path)
    return path === '/src/new.ts'
      ? { result: { type: 'create', filePath: path, content: 'one\r\ntwo\r\n', structuredPatch: [] } }
      : {
          result: {
            filePath: path,
            structuredPatch: [{ oldStart: 7, oldLines: 2, newStart: 7, newLines: 2, lines: [' same', '-old', '+new'] }],
          },
        }
  })
  await $.tool.call({ tool: 'Edit', file_path: '/src/app.ts', old_string: 'old', new_string: 'new' })
  await $.tool.call({ tool: 'Edit', file_path: '/src/app.ts', old_string: 'old', new_string: 'new' })
  await $.tool.call({ tool: 'Write', file_path: '/src/new.ts', content: 'one\ntwo\n' })

  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The row itself, drawn by the surface module on the terminal.
    await ui.press({ key: 'file:\\src\\app.ts' })
    expect(await ui.find({ type: 'Text', text: /第 2 次修改/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /第 1 次修改/ })).toBeDefined()
    expect(await editsIn(ui)).toBe(2)
    expect(await ui.find({ type: 'Text', text: /其他 session/ })).toBeUndefined()
    // The created file is the latest, so it comes before.
    await ui.press({ key: 'pick:\\src\\new.ts' })
    expect(await ui.find({ type: 'Text', text: /^new\.ts$/ })).toBeDefined()
    expect(await editsIn(ui)).toBe(1)
    await ui.press({ key: 'diff-next' })
    expect(await editsIn(ui)).toBe(2)
    await ui.press({ key: 'tab-dashboard' })
    expect(await editsIn(ui)).toBe(0)
    await ui.unmount()
  }
})

test('the sessions tab lists every session, more of them in rooms', async ($, on) => {
  on('ui.scroll', () => ({}))
  on('session.id', () => ({ value: 'own-session' }))
  on('fs.list', () => ({
    value: Array.from({ length: 12 }, (_, i) => ({
      name: `${i}.json`,
      kind: 'file' as const,
      size: 300,
      mtimeMs: 0,
      isLink: false,
    })),
  }))
  on('fs.exists', () => ({ value: false }))
  on('fs.read', (_, e) => {
    const i = Number(/(\d+)\.json$/.exec(e.path)?.[1])
    const status = i < 2 ? 'busy' : 'idle'
    return { value: JSON.stringify({ sessionId: `peer-${i}`, name: `peer${i}`, cwd: 'C:\\work', status }) }
  })
  await withAgents($, on, [])

  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 78 }, surface: 'terminal' })
  const inPane = { type: 'Text', in: PANE_CLIENT_KEY } as const
  const names = async (): Promise<number> =>
    new Set((await ui.findAll({ ...inPane, text: /^peer\d+$/ })).map(one => one.text)).size
  // A room says 睡覺中 in its badge; a listed session only in its time.
  const sleepers = async (): Promise<number> => (await ui.findAll({ ...inPane, text: /^ 💤 睡覺中 $/ })).length
  expect(await names()).toBe(10)
  expect((await ui.find({ ...inPane, text: /還有/ }))?.text).toContain('還有 2 個')
  expect(await sleepers()).toBe(0)
  await ui.press({ key: 'tab-sessions' })
  expect(await names()).toBe(12)
  expect(await ui.find({ ...inPane, text: /還有/ })).toBeUndefined()
  expect(await sleepers()).toBeGreaterThan(0)
  expect(await ui.find({ ...inPane, text: /^目前 session$/ })).toBeUndefined()
  await ui.unmount()
})

test('the tabs turn the pane: each shows its own section', async ($, on) => {
  on('ui.scroll', () => ({}))
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const has = async (text: RegExp): Promise<boolean> => (await ui.find({ type: 'Text', text })) !== undefined
  expect([await has(/^其他 session$/), await has(/^目前 session$/), await has(/^Context 與用量$/)]).toEqual([true, true, true])
  // The dashboard's order, top to bottom.
  const titles = (await ui.findAll({ type: 'Text', text: /^(目前 session|Context 與用量|本 session 修改的檔案|其他 session)$/ })).map(one => one.text)
  expect([...new Set(titles)]).toEqual(['目前 session', 'Context 與用量', '本 session 修改的檔案', '其他 session'])
  await ui.press({ key: 'tab-agents' })
  expect([await has(/^其他 session$/), await has(/^目前 session$/), await has(/^Context 與用量$/)]).toEqual([false, true, false])
  await ui.press({ key: 'tab-usage' })
  expect([await has(/^其他 session$/), await has(/^目前 session$/), await has(/^Context 與用量$/)]).toEqual([false, false, true])
  await ui.press({ key: 'tab-diff' })
  expect(await has(/還沒有修改檔案；/)).toBe(true)
  await ui.press({ key: 'tab-dashboard' })
  expect(await has(/^其他 session$/)).toBe(true)
  await ui.unmount()
})

test('many changed files: the list follows the one picked, same names told apart', async ($, on) => {
  mock.clock(on)
  on('ui.scroll', () => ({}))
  on('tool.run', () => ({
    result: { structuredPatch: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-a', '+b'] }] },
  }))
  // Twelve files of one name, the latest (d11) first in the list.
  for (let i = 0; i < 12; i++) {
    await $.tool.call({ tool: 'Edit', file_path: `/src/d${i}/index.ts`, old_string: 'a', new_string: 'b' })
  }
  const pick = (i: number): string => `pick:\\src\\d${i}\\index.ts`

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-diff' })
  const listed = async (): Promise<number> =>
    (await ui.findAll({ type: 'Button' })).filter(one => String(one.key).startsWith('pick:')).length
  expect(await listed()).toBe(8)
  expect(await ui.find({ type: 'Text', text: /^1\/12$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /d11$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: pick(0) })).toBeUndefined()
  // Down to the last one: the list moves along, one diff shown throughout.
  for (let i = 0; i < 11; i++) await ui.press({ key: 'diff-next' })
  expect(await ui.find({ type: 'Text', text: /^12\/12$/ })).toBeDefined()
  expect(await listed()).toBe(8)
  expect(await ui.find({ type: 'Button', key: pick(0) })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'diff-next' })).toBeUndefined()
  expect(await editsIn(ui)).toBe(1)
  await ui.unmount()
})

test('a diff keeps its headers true when cut, and drops carriage returns', () => {
  const patch = { oldStart: 7, newStart: 7, lines: [' same\r', '-old\r', '+new\r'] }
  expect(diffOf({ structuredPatch: [patch] })).toEqual({ source: '@@ -7,2 +7,2 @@\n same\n-old\n+new', hidden: 0 })
  const long = diffOf({ type: 'create', content: Array.from({ length: 1_000 }, (_, i) => `line ${i}`).join('\n') })
  expect(long.hidden).toBe(600)
  expect(long.source.split('\n')[0]).toBe('@@ -0,0 +1,400 @@')
  expect(diffOf({})).toEqual({ source: '', hidden: 0 })
})

test('another session shows with what it does, its key files never opened', async ($, on) => {
  const reads: string[] = []
  on('session.id', () => ({ value: 'own-session' }))
  on('fs.list', () => ({
    value: [
      { name: '100.json', kind: 'file', size: 300, mtimeMs: 0, isLink: false },
      { name: '100.abc.key', kind: 'file', size: 100, mtimeMs: 0, isLink: false },
      { name: '200.json', kind: 'file', size: 300, mtimeMs: 0, isLink: false },
    ],
  }))
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 400, mtimeMs: 0, isLink: false } }))
  on('fs.read', (_, e) => {
    reads.push(e.path)
    if (e.path.endsWith('100.json')) {
      return {
        value: JSON.stringify({ sessionId: 'peer-1', name: 'demo-app', cwd: 'C:\\work\\demo-app', status: 'busy' }),
      }
    }
    if (e.path.endsWith('200.json')) {
      return { value: JSON.stringify({ sessionId: 'spare-1', spare: true, status: 'idle' }) }
    }
    return {
      value: [
        JSON.stringify({ type: 'user', message: { role: 'user', content: '幫我跑測試' } }),
        JSON.stringify({
          type: 'assistant',
          message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }] },
        }),
      ].join('\n'),
    }
  })
  await withAgents($, on, [])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  // A lit pixel room for it, its name and what it does below, its Clawd at a command inside.
  expect((await ui.find({ type: 'Text', text: /^demo-app$/ }))?.text).toBe('demo-app')
  expect((await ui.find({ type: 'Text', text: /npm test/ }))?.text).toContain('npm test')
  expect(await ui.find({ type: 'Text', text: /▀/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: />_/ })).toBeDefined()
  // The spare process is left out, and no key file is ever read.
  expect(await ui.find({ type: 'Text', text: /spare/ })).toBeUndefined()
  expect(reads.some(path => path.endsWith('.key'))).toBe(false)
  await ui.unmount()
})

test("a transcript's end tells the latest tool since the latest prompt", () => {
  const lines = [
    JSON.stringify({ type: 'user', message: { content: '先讀設定' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/a/old.ts' } }] } }),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'text', text: '再改 app.ts' }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/a/app.ts' } }] } }),
  ].join('\n')
  expect(activityIn(lines, false, true)).toEqual({ doing: '編輯 app.ts', prompt: '再改 app.ts', toolKind: 'edit' })
  // Idle: no doing, just the latest prompt.
  expect(activityIn(lines, false, false)).toEqual({ doing: '', prompt: '再改 app.ts', toolKind: '' })
  // Busy with nothing since the prompt: thinking.
  expect(activityIn(lines.split('\n').slice(0, 3).join('\n'), false, true)).toEqual({ doing: '思考中', prompt: '再改 app.ts', toolKind: '' })
})

// ---------------------------------------------------------------------------
// A pixel-art character

test('Castorice is pixel art at two sizes, every action from its own GIF', () => {
  const large = characterById('castorice', 'large')
  const small = characterById('castorice', 'small')
  expect([large.width, large.height]).toEqual([32, 10])
  expect([small.width, small.height]).toEqual([16, 8])
  expect(Object.keys(large.palette).length).toBeGreaterThan(5)
  expect(Object.keys(small.actions).sort()).toEqual(Object.keys(characterById('clawd', 'small').actions).sort())
  // Her idle GIF moves: its frames differ, each with its own duration.
  const idle = small.actions.idle?.frames ?? []
  expect(idle[0]?.pixels).not.toEqual(idle[idle.length - 1]?.pixels)
})

test('the hand-drawn busts have a prop for every action, large, and a bust, small', () => {
  for (const spec of [cyrene, firefly, jhin, ezreal, teemo]) {
  const large = characterById(spec.id, 'large')
  const small = characterById(spec.id, 'small')
  expect([large.width, large.height]).toEqual([32, 10])
  expect([small.width, small.height]).toEqual([13, 5])
  expect(Object.keys(large.actions).sort()).toEqual(Object.keys(characterById('clawd', 'large').actions).sort())
  // Every row is whole: no face left out, none too long.
  for (const action of Object.values(spec.actions)) {
    for (const frame of action.frames) for (const line of frame.pixels ?? []) expect(line).toMatch(/^[^#]{32}$/)
  }
  }
  // Asleep in a room, her own bed is drawn.
  expect(characterById('firefly', 'small').asleep.length).toBe(15)
})

test('picking Castorice draws her in colored half blocks', { options: { character: 'castorice' } }, async ($, on) => {
  await withAgents($, on, [EXPLORE])

  const ui = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  // Her rows: half blocks in her own colors.
  expect(await ui.find({ type: 'Text', text: /▀/, in: SPINNER_CLIENT_KEY })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^找出登入流程$/, in: SPINNER_CLIENT_KEY }))?.text).toBe('找出登入流程')
  await ui.unmount()
})

test('Castorice has no white background at her edges', () => {
  const isPaper = (letter: string, palette: Record<string, string>): boolean => {
    if (letter === '.') return false
    const hex = palette[letter] ?? '#000000'
    return Math.min(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)) >= 240
  }
  for (const size of ['large', 'small'] as const) {
    const character = characterById('castorice', size)
    for (const action of Object.values(character.actions)) {
      for (const frame of action.frames) {
        const rows = frame.pixels
        const first = rows[0] ?? ''
        const last = rows[rows.length - 1] ?? ''
        const letters = [...first, ...last, ...rows.flatMap(row => [row[0] ?? '.', row[row.length - 1] ?? '.'])]
        const paper = letters.filter(letter => isPaper(letter, character.palette)).length
        // Large, a white prop (her book, a letter) may touch the edge; a background would fill most of it.
        expect(paper).toBeLessThanOrEqual(size === 'large' ? letters.length / 4 : 0)
      }
    }
  }
})

test('the pane shows the context window as /context breaks it down, and the plan usage', async ($, on) => {
  on('session.usage', (_, e) => {
    const context = {
      tokens: 124_000,
      window: 200_000,
      percent: 62,
      ...(e?.breakdown === undefined
        ? {}
        : {
            breakdown: {
              model: 'claude-opus-5-5',
              totalTokens: 124_000,
              maxTokens: 200_000,
              rawMaxTokens: 200_000,
              percentage: 62,
              isAutoCompactEnabled: true,
              autoCompactThreshold: 167_000,
              categories: [
                { name: 'System prompt', tokens: 4_000, color: 'promptBorder', isDeferred: false, kind: 'used' },
                { name: 'Messages', tokens: 120_000, color: 'permission', isDeferred: false, kind: 'used' },
                { name: 'Free space', tokens: 43_000, color: 'inactive', isDeferred: false, kind: 'free' },
                { name: 'Autocompact buffer', tokens: 33_000, color: 'inactive', isDeferred: false, kind: 'buffer' },
                { name: 'MCP tools', tokens: 9_000, color: 'inactive', isDeferred: true, kind: 'deferred' },
              ],
            },
          }),
    }
    return {
      value: {
        startedAt: 0,
        context,
        rateLimits: [{ kind: 'five_hour', percentUsed: 23.5, resetsAt: new Date(2 * 3_600_000).toISOString() }],
        cost: { usd: 1.234 },
      },
    } as unknown as never
  })
  await withAgents($, on, [])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /Context 與用量/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^62%$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /124\.0k \/ 200\.0k tokens/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /對話訊息/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /剩餘空間/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /自動壓縮於 167\.0k，還有 43\.0k/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /5 小時/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /23\.5%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\$1\.23/ })).toBeDefined()
  // Tool schemas loaded on demand are outside the window: not listed.
  expect(await ui.find({ type: 'Text', text: /MCP 工具/ })).toBeUndefined()
  await ui.unmount()
})

test('before any response the usage section says it is waiting', async ($, on) => {
  await withAgents($, on, [])
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /還沒有用量資料/ })).toBeDefined()
  await ui.unmount()
})

test('a model id reads as people say it', () => {
  expect(modelNameOf('claude-opus-5-5')).toBe('Opus 5.5')
  expect(modelNameOf('claude-opus-5-5[1m]')).toBe('Opus 5.5 [1m]')
  expect(modelNameOf('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(modelNameOf('opus')).toBe('opus')
})

test('before any request the pane shows the model and the effort as set', async ($, on) => {
  on('session.model', () => ({ value: 'claude-opus-5-5' }) as unknown as never)
  on('settings.read', () => ({ value: { modelSettings: { 'claude-opus-5-5': { effortLevel: 'high' } } } }) as unknown as never)
  await withAgents($, on, [])

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: /^Opus 5\.5$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^●●●$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ high$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /設定值/ })).toBeDefined()
  await ui.unmount()
})

test('a room is lit and its monitor glows in the tool colour while busy, dark when idle', () => {
  const castorice = characterById('castorice', 'small')
  const shown = castorice.actions['work.run']?.frames[0]
  const busy = roomPixels(castorice, shown, true, 'run', 0)
  const idle = roomPixels(castorice, shown, false, 'run', 0)
  expect(busy.length).toBe(ROOM_HEIGHT)
  expect(busy.every(row => row.length === ROOM_WIDTH)).toBe(true)
  // The lamp is on, the monitor scrolls in the run colour.
  expect(busy[3]?.[20]).toBe('#ffe9a8')
  expect(busy.slice(8, 11).some(row => row.slice(22, 29).includes('#5eead4'))).toBe(true)
  // Idle: the lamp off, the monitor dark, Castorice dimmed in her own colours.
  expect(idle[3]?.[20]).not.toBe('#ffe9a8')
  expect(idle.slice(8, 11).every(row => row.slice(22, 29).every(hex => hex === '#0d0b12'))).toBe(true)
  expect(idle.slice(0, ROOM_HEIGHT).some((row, y) => row.slice(1, 17).some((hex, x) => hex !== busy[y]?.[x + 1]))).toBe(true)
  // Asleep: `z`s float over her, and her eyes are shut (no pink, dimmed or not).
  expect(idle[2]?.slice(2, 6)).toEqual(['#c9b0ff', '#c9b0ff', '#c9b0ff', '#c9b0ff'])
  expect(busy.flat()).not.toContain('#c9b0ff')
  const pink = '#ec9af1'
  expect(busy.flat()).toContain(pink)
  expect(idle.flat()).not.toContain('#634174')
  // Busy, Castorice stands in her own colours.
  const palette = Object.values(castorice.palette ?? {})
  expect(busy.some(row => row.slice(1, 17).some(hex => palette.includes(hex)))).toBe(true)
})

/** WCAG contrast of two #rrggbb colours. */
function contrastOf(a: string, b: string): number {
  const light = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [light(a), light(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

test('text and code can be read on the pane and on both tints', () => {
  const { addedTint, removedTint, ...inks } = CODE_THEME
  for (const ink of Object.values(inks)) {
    for (const under of [PANE_THEME.background, addedTint, removedTint]) expect(contrastOf(ink, under)).toBeGreaterThan(4.5)
  }
  for (const ink of [PANE_THEME.soft, PANE_THEME.text, PANE_THEME.title, PANE_THEME.added, PANE_THEME.removed]) {
    expect(contrastOf(ink, PANE_THEME.background)).toBeGreaterThan(7)
  }
})

test('a diff is numbered per side, its code coloured without losing a character', () => {
  expect(linesOf('@@ -7,2 +9,2 @@\n same\n-old\n+new\n@@ -20,1 +22,1 @@\n end').map(line => `${line.sign}${line.number}`)).toEqual([
    ' 9', '-8', '+10', '@0', ' 22',
  ])
  const kinds = (text: string, path: string): string[] => runsOf(text, path).map(run => `${run.kind}:${run.text.trim()}`)
  expect(kinds("const x = run('a // b') // why", 'a.ts')).toEqual([
    'keyword:const', 'plain:x =', 'call:run', 'plain:(', "string:'a // b'", 'plain:)', 'comment:// why',
  ])
  expect(kinds('return 3 # why', 'a.py')).toEqual(['keyword:return', 'plain:', 'number:3', 'plain:', 'comment:# why'])
  for (const text of ['', '  * in a comment', "it's `open ${x}", 'https://a.b/c?d=1#e', '個工作中（"字"）']) {
    expect(runsOf(text, 'a.ts').map(run => run.text).join('')).toBe(text)
  }
})

test('many long edits stay within what a tree may hold', async ($, on) => {
  mock.clock(on)
  on('ui.scroll', () => ({}))
  const lines = Array.from({ length: 390 }, (_, i) => `+const a${i} = go('x', ${i}) // n`)
  on('tool.run', () => ({ result: { structuredPatch: [{ oldStart: 1, oldLines: 0, newStart: 1, newLines: 390, lines }] } }))
  for (let i = 0; i < 6; i++) await $.tool.call({ tool: 'Edit', file_path: '/src/big.ts', old_string: 'a', new_string: 'b' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-diff' })
  expect(await editsIn(ui)).toBe(2)
  expect(await ui.find({ type: 'Text', text: /^390 \+ $/ })).toBeDefined()
  await ui.unmount()
})
