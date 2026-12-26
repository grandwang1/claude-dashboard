// The character system: every character is plain data, so the hooks module can
// hand it to the animated surface (the `Client` in view.tsx) as props.
//
// ADD A CHARACTER
//   1. Write `hooks/characters/<id>.ts` exporting one `CharacterSpec`.
//   2. List it in `CHARACTERS` in `hooks/characters/index.ts`.
//   3. Add its id to `userConfig.character.options` in `.claude-plugin/plugin.json`
//      so it shows in the /config picker.
//   The test "every character is well formed" checks the shapes for you.
//
// ADD AN ACTION
//   Give a character an entry under `actions`. The player asks for the most
//   specific name first and falls back step by step (see ACTION NAMES), so an
//   action a character leaves out costs nothing: the next one plays instead.
//   To make a new name reachable, add it to `actionChainOf` in view.tsx (and,
//   for a new tool kind, a case in `describeCall` in register.tsx).
//
// ACTION NAMES, most specific first, each chain ending at `idle`:
//   work.<kind> → work → idle    while a tool runs; <kind> is one of TOOL_KINDS
//   think → idle                 between tool calls (the model is writing)
//   wait → idle                  starting up, or waiting (a permission, a message)
//   done → idle | fail → idle | stop → idle
//   idle                         nothing to do (required)

/** What a running tool is doing, as `work.<kind>` actions name it. */
export const TOOL_KINDS = [
  'read',
  'edit',
  'run',
  'search',
  'web',
  'agent',
  'talk',
  'plan',
  'ask',
  'other',
] as const
export type ToolKind = (typeof TOOL_KINDS)[number]

/**
 * One frame as an author writes it, in one of two forms:
 * - `lines`: text, drawn in one color (the agent's): characters one cell wide
 *   (ASCII, block elements like █▛▜▐▌▝▘▗▖); shorter rows are padded to `width`;
 * - `pixels`: colored pixel art, rows of letters from the scale's `palette`
 *   (`.` is transparent). Two pixel rows make one row on screen, drawn with half
 *   blocks, so a scale of `height` rows holds `height * 2` pixel rows.
 */
export type FrameSpec = {
  lines?: readonly string[]
  pixels?: readonly string[]
  /** Text beside the top row (a thought bubble, zZ, sparks), up to `markWidth` cells. */
  mark?: string
  /** Ticks (90 ms each) this frame stays on screen, over the action's `ticksPerFrame`. */
  ticks?: number
}

/** One action as an author writes it: frames played in a loop. */
export type ActionSpec = {
  frames: readonly FrameSpec[]
  /** Animation ticks (90 ms each) one frame stays on screen; default 4. */
  ticksPerFrame?: number
  /** A theme color for the sprite during this action, over the agent's own. */
  color?: string
}

/** The sizes a character is drawn at: the `size` option. */
export type Size = 'small' | 'large'

/** A character's drawing at one size. */
export type ScaleSpec = {
  /** Cells across every sprite row. */
  width: number
  /** Rows in every frame. */
  height: number
  /** Cells kept beside the top row for a frame's `mark`; default 3. */
  markWidth?: number
  /** For `pixels` frames: each letter's color (`#rrggbb`). */
  palette?: Readonly<Record<string, string>>
  /** Every action it can play, by name; `idle` is required. */
  actions: { readonly idle: ActionSpec } & Readonly<Record<string, ActionSpec>>
  /**
   * For another session's room, at the small size: the character asleep with its
   * bed, up to 19x15 pixels of the palette's letters. Without it, its `sleep` (or
   * `idle`) picture lies in the room's own bed.
   */
  asleep?: readonly string[]
}

/**
 * A character as an author writes it: its large drawing, and optionally the
 * same character scaled down for the `small` size. Without `small` it is drawn
 * at its own size there too. Writing the poses once and drawing them with each
 * size's parts (as clawd.ts does) keeps the two sizes' actions in step.
 */
export type CharacterSpec = ScaleSpec & {
  /** Its id in config and code: lowercase letters, digits, hyphens. */
  id: string
  /** What the picker and the docs call it. */
  name: string
  /** The same character, smaller: every part kept, in proportion. */
  small?: ScaleSpec
}

// The forms the player draws from: every field filled, rows padded. Plain data
// (JSON), so they travel to the surface as a `Client`'s props.

/**
 * A text frame's `lines`, one row on screen each; a pixel frame's `pixels`
 * (its `lines` left empty, the player draws its silhouette from the pixels).
 * `ticks`: how long it stays on screen.
 */
export type FrameData = { lines: string[]; mark: string; pixels: string[]; ticks: number }
export type ActionData = { frames: FrameData[]; ticksPerFrame: number; color: string }
export type CharacterData = {
  id: string
  name: string
  width: number
  height: number
  markWidth: number
  /** Pixel letters' colors; `{}` for a text character. */
  palette: Record<string, string>
  actions: Record<string, ActionData>
  /** Asleep, bed and all; `[]` when it has no such picture. */
  asleep: string[]
}
