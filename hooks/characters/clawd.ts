// Clawd, the little Claude creature from Claude Code's welcome screen, drawn in
// block elements the way the welcome screen draws it, at two sizes:
//
//   large (3 rows × 9)     small (2 rows × 5), the same creature in proportion
//    ▐▛███▜▌               ▐▜█▛▌    head; the notches are its eyes
//   ▝▜█████▛▘              ▜▜▀▛▛    body, arms out, and below it four feet
//     ▘▘ ▝▝
//
// Each block cell is 2×2 pixels, so moving a notch from one quadrant to
// another moves an eye: ▛ (open bottom-right) ▙ (top-right) ▟ (top-left) ▜
// (bottom-left). The poses are written once, in `actionsOf`, out of named
// parts (where the eyes look, where the arms are, how the feet stand); each
// size is a kit that draws those parts, so both sizes always move alike.
import type { ActionSpec, CharacterSpec, FrameSpec, ScaleSpec } from './types'

type Head = 'eyes' | 'up' | 'left' | 'right' | 'shut' | 'handsUp' | 'upHandsUp'
type Body = 'arms' | 'armsDown' | 'bare'
type Feet = 'feet' | 'step' | 'together'

/** How one size draws the named parts as sprite rows. */
type Kit = { width: number; height: number; draw: (head: Head, body: Body, feet: Feet) => string[] }

// Large: three rows of nine cells, as the welcome screen draws it.
const LARGE_HEADS: Record<Head, string> = {
  eyes: ' ▐▛███▜▌ ',
  up: ' ▐▙███▟▌ ',
  left: ' ▐▜██▛█▌ ',
  right: ' ▐█▜██▛▌ ',
  shut: ' ▐█████▌ ',
  handsUp: '▗▐▛███▜▌▖',
  upHandsUp: '▗▐▙███▟▌▖',
}
const LARGE_BODIES: Record<Body, string> = {
  arms: '▝▜█████▛▘',
  armsDown: '▗▜█████▛▖',
  bare: ' ▜█████▛ ',
}
const LARGE_FEET: Record<Feet, string> = {
  feet: '  ▘▘ ▝▝  ',
  step: '  ▝▝ ▘▘  ',
  together: '   ▘ ▝   ',
}
const LARGE: Kit = {
  width: 9,
  height: 3,
  draw: (head, body, feet) => [LARGE_HEADS[head], LARGE_BODIES[body], LARGE_FEET[feet]],
}

// Small: two rows of five cells, ten by four pixels. The top row is the head
// (eyes at its inner bottom corners; hands, when raised, at its sides); the
// bottom row's upper pixels are the body with its arms, its lower ones the feet.
const SMALL_HEADS: Record<Head, string> = {
  eyes: '▐▜█▛▌',
  up: '▐▟█▙▌',
  left: '▐▜█▜▌',
  right: '▐▛█▛▌',
  shut: '▐███▌',
  handsUp: '▟▜█▛▙',
  upHandsUp: '▟▟█▙▙',
}
const SMALL_LOWER: Record<Body, Record<Feet, string>> = {
  arms: { feet: '▜▜▀▛▛', step: '▀▛█▜▀', together: '▀▜▀▛▀' },
  armsDown: { feet: '▟▜▀▛▙', step: '▞▛█▜▚', together: '▞▜▀▛▚' },
  bare: { feet: '▐▜▀▛▌', step: '▝▛█▜▘', together: '▝▜▀▛▘' },
}
const SMALL: Kit = {
  width: 5,
  height: 2,
  draw: (head, body, feet) => [SMALL_HEADS[head], SMALL_LOWER[body][feet]],
}

/** Clawd's every action, drawn with one size's kit. A new action goes here once. */
function actionsOf(kit: Kit): ScaleSpec['actions'] {
  const f = (head: Head, body: Body, feet: Feet, mark = ''): FrameSpec => ({
    lines: kit.draw(head, body, feet),
    mark,
  })

  /** Runs in place with its arms pumping, `marks` floating beside its head. */
  const busy = (marks: readonly string[], ticksPerFrame = 3): ActionSpec => {
    const mark = (i: number): string => marks[i % marks.length] ?? ''
    return {
      ticksPerFrame,
      frames: [
        f('handsUp', 'bare', 'feet', mark(0)),
        f('eyes', 'armsDown', 'step', mark(1)),
        f('handsUp', 'bare', 'step', mark(2)),
        f('eyes', 'arms', 'feet', mark(3)),
      ],
    }
  }

  return {
    // Stands about, looks left and right, blinks.
    idle: {
      ticksPerFrame: 5,
      frames: [
        f('eyes', 'arms', 'feet'),
        f('eyes', 'arms', 'feet'),
        f('left', 'arms', 'feet'),
        f('eyes', 'arms', 'feet'),
        f('right', 'arms', 'feet'),
        f('eyes', 'arms', 'feet'),
        f('shut', 'arms', 'feet'),
      ],
    },
    // Looks up and wonders; question marks pile up.
    think: {
      ticksPerFrame: 4,
      frames: [
        f('up', 'arms', 'feet', '?'),
        f('up', 'arms', 'feet', '??'),
        f('up', 'arms', 'feet', '???'),
        f('shut', 'arms', 'feet', '...'),
        f('left', 'arms', 'feet', '?'),
        f('right', 'arms', 'feet', '?'),
      ],
    },
    // Any tool: runs in place, sparks fly.
    work: busy(['*', ' *', '* *', ' *']),
    // Reading: eyes scan left and right over a page.
    'work.read': {
      ticksPerFrame: 4,
      frames: [
        f('left', 'armsDown', 'feet', '[=]'),
        f('eyes', 'armsDown', 'feet', '[=]'),
        f('right', 'armsDown', 'feet', '[=]'),
        f('eyes', 'armsDown', 'feet', '[-]'),
      ],
    },
    // Editing: arms tapping at a keyboard, the line growing.
    'work.edit': {
      ticksPerFrame: 2,
      frames: [
        f('eyes', 'armsDown', 'feet', '_'),
        f('eyes', 'arms', 'feet', '__'),
        f('eyes', 'armsDown', 'feet', '___'),
        f('eyes', 'arms', 'feet', '__'),
      ],
    },
    // A command: hands up, a prompt blinking.
    'work.run': busy(['>_', '>', '>_', '> ']),
    // Searching: darting eyes and a magnifier.
    'work.search': {
      ticksPerFrame: 3,
      frames: [
        f('left', 'arms', 'feet', 'o-'),
        f('right', 'arms', 'step', '-o'),
        f('left', 'arms', 'step', 'o-'),
        f('right', 'arms', 'feet', '-o'),
      ],
    },
    // The web: waves going out.
    'work.web': busy(['~', '~~', '~~~', ' ~~']),
    // Handing work to another agent: arrows going out.
    'work.agent': busy(['>', '>>', '>>>', ' >>']),
    // Sending a message: a speech bubble.
    'work.talk': {
      ticksPerFrame: 4,
      frames: [f('eyes', 'arms', 'feet', '"'), f('eyes', 'armsDown', 'feet', '""'), f('eyes', 'arms', 'feet', '"""')],
    },
    // Planning: ticking a checklist.
    'work.plan': {
      ticksPerFrame: 5,
      frames: [f('up', 'arms', 'feet', '[ ]'), f('eyes', 'armsDown', 'feet', '[v]')],
    },
    // Asking the person: waving both hands.
    'work.ask': {
      ticksPerFrame: 4,
      frames: [f('upHandsUp', 'bare', 'feet', '?!'), f('up', 'arms', 'step', '?')],
    },
    // Waiting: dozing.
    wait: {
      ticksPerFrame: 6,
      frames: [
        f('shut', 'armsDown', 'together', 'z'),
        f('shut', 'armsDown', 'together', 'zZ'),
        f('shut', 'armsDown', 'together', 'zZz'),
      ],
    },
    // Done: hands up, cheering.
    done: { frames: [f('handsUp', 'bare', 'feet', '!'), f('handsUp', 'bare', 'step', '*!')] },
    // Failed: eyes shut, arms down.
    fail: { frames: [f('shut', 'armsDown', 'together', 'x')] },
    // Stopped: standing still.
    stop: { frames: [f('shut', 'armsDown', 'together')] },
  }
}

export const clawd: CharacterSpec = {
  id: 'clawd',
  name: 'Clawd（Claude 的小螃蟹）',
  width: LARGE.width,
  height: LARGE.height,
  markWidth: 3,
  actions: actionsOf(LARGE),
  small: { width: SMALL.width, height: SMALL.height, markWidth: 3, actions: actionsOf(SMALL) },
}
