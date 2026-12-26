/** A tool call that is running right now, in the main loop or a subagent's. */
export type LiveCall = {
  id: string
  /** `main`, or the subagent's id as `$.agent.list()` gives it. */
  agent: string
  /** What the tool does (`read`, `run`, ...): its character plays `work.<kind>`. */
  kind: string
  verb: string
  detail: string
  startedAt: number
}

/** One subagent as last polled from `$.agent.list()`. */
export type AgentSnap = {
  id: string
  type: string
  name: string
  description: string
  label: string
  status: string
  parentId: string
  startTime: number
  /** When the poll first saw it finished; 0 while it still runs. */
  endedAt: number
  tokens: number
  samples: number[]
}

/** Whether the main conversation is in a turn, and since when. */
export type MainState = { isBusy: boolean; since: number }

/** A file this session changed with a file tool (Edit, Write, NotebookEdit). */
export type FileChange = {
  path: string
  added: number
  removed: number
  edits: number
  /** Whether a Write created it. */
  isNew: boolean
  lastAt: number
  /** Who changed it last: `主對話`, or the subagent's task. */
  by: string
}

/** One edit of a file, as unified-diff hunks, for the pane's diff page. */
export type FilePatch = {
  /** The file, as the changed files list keys it. */
  key: string
  /** Who made it: `主對話`, or the subagent's task. */
  by: string
  /** The hunks; '' when the tool gave none. */
  source: string
  /** Lines left out of `source` for its size. */
  hidden: number
}

/** The pane's tabs. */
export type PaneTab = 'dashboard' | 'diff' | 'agents' | 'usage' | 'sessions'

/** The tab the pane shows, and the file picked in its diff tab: its key, or '' for the latest changed. */
export type PageState = { tab: PaneTab; file: string }

/** Another Claude Code session on this machine, from its registry file. */
export type PeerSession = {
  id: string
  name: string
  cwd: string
  status: string
  /** How Claude Code runs it (`interactive`, `bg`). */
  sessionKind: string
  since: number
  /** Its latest tool call since its latest prompt, as `verb detail`; '' when none. */
  doing: string
  /** That call's kind (`read`, `run`, ...), the action its character plays; '' when none. */
  toolKind: string
  /** Its latest prompt, cut short; '' when none was found. */
  prompt: string
}

/** One row of the context window's breakdown, as /context lists it. */
export type UsageCategory = {
  name: string
  tokens: number
  /** Its theme colour, by key (`promptBorder`, `inactive`). */
  color: string
  /** `used`, `free` (the window left) or `buffer` (the compaction reserve). */
  kind: string
}

/** A rate-limit window of the plan (`five_hour`, `seven_day`, ...). */
export type UsageLimit = {
  kind: string
  /** 0 to 100, past it on an exceeded spend limit. */
  percent: number
  /** When it resets (ISO 8601); '' when not told. */
  resetsAt: string
}

/** The context window and the plan's usage, as /context and the status line have them. */
export type UsageSnap = {
  /** When it was measured; 0 before the first measurement. */
  at: number
  model: string
  /** Tokens in the window, out of `window`. */
  tokens: number
  window: number
  /** `tokens` over `window`, 0 to 100; -1 before the first response. */
  percent: number
  /** The token count auto-compaction runs at; 0 when it is off or not known. */
  autoCompactAt: number
  /** The window by category, estimated locally; [] when no breakdown came. */
  categories: UsageCategory[]
  limits: UsageLimit[]
  /** The session's cost so far in US dollars, an estimate; -1 when none. */
  costUsd: number
}

/** The main conversation's model and effort: as its latest request sent them, else as set. */
export type BrainState = {
  /** The model id (`claude-opus-5-5`), or `/model`'s name before any request. */
  model: string
  /** `low` ... `max`, a number, or '' when the model takes none. */
  effort: string
  /** `request`: the latest request's; `settings`: as set, before any request; '' unknown. */
  source: string
}

declare module 'claude-code' {
  interface PluginState {
    'agent-watch': {
      agents: Shaped<AgentSnap[]>
      calls: Shaped<LiveCall[]>
      main: Shaped<MainState>
      files: Shaped<FileChange[]>
      patches: Shaped<FilePatch[]>
      page: Shaped<PageState>
      peers: Shaped<PeerSession[]>
      usage: Shaped<UsageSnap>
      brain: Shaped<BrainState>
    }
  }
}
