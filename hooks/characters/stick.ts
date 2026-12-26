// A stick figure in plain ASCII, for terminals whose font draws block
// elements oddly. It shows how little a character needs: `idle` plus whatever
// actions it wants to play; the rest fall back.
import type { CharacterSpec, FrameSpec } from './types'

const f = (head: string, body: string, legs: string, mark = ''): FrameSpec => ({
  lines: [` ${head} `, `  ${body}  `, `  ${legs}  `],
  mark,
})

export const stick: CharacterSpec = {
  id: 'stick',
  name: '火柴人',
  width: 7,
  height: 3,
  markWidth: 3,
  actions: {
    idle: {
      ticksPerFrame: 5,
      frames: [
        f('(o_o)', '/|\\', '/ \\'),
        f('(o_o)', '/|\\', '/ \\'),
        f('(o_o)', '/|\\', '/ \\'),
        f('(-_-)', '/|\\', '/ \\'),
      ],
    },
    think: {
      frames: [
        f('(o.o)', '/|\\', '/ \\'),
        f('(o.o)', '/|>', '/ \\', '?'),
        f('(o.o)', '/|>', '/ \\', '??'),
        f('(-.-)', '/|>', '/ \\', '?'),
        f('(o.o)', '<|\\', '/ \\'),
      ],
    },
    work: {
      ticksPerFrame: 3,
      frames: [
        f('(>_<)', '\\|/', '/ \\', '*'),
        f('(>_<)', '-|-', ' |\\', ' *'),
        f('(^_^)', '/|\\', '/ \\', '* *'),
        f('(^_^)', '-|-', '/| ', ' *'),
      ],
    },
    'work.read': {
      frames: [f('(o.o)', '/|\\', '/ \\', '[=]'), f('(o.o)', '/|\\', '/ \\', '[-]')],
    },
    'work.run': {
      ticksPerFrame: 3,
      frames: [f('(>_<)', '\\|/', '/ \\', '>_'), f('(^_^)', '-|-', ' |\\', '>')],
    },
    wait: {
      ticksPerFrame: 6,
      frames: [
        f('(-_-)', '/|\\', '/ \\', 'z'),
        f('(-_-)', '/|\\', '/ \\', 'zZ'),
        f('(-_-)', '/|\\', '/ \\', 'zZz'),
      ],
    },
    done: { frames: [f('(^o^)', '\\|/', '/ \\', '!')] },
    fail: { frames: [f('(x_x)', '/|\\', '/ \\')] },
    stop: { frames: [f('(-_-)', '/|\\', '| |')] },
  },
}
