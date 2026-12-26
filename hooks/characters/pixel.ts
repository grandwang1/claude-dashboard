// Every action for a pixel-art character, from just two pictures of it: as it
// is, and with its eyes shut. The rest is made here: a blink, a little hop (the
// picture one pixel higher), and the marks beside its head. A new pixel
// character only draws those two pictures; see castorice.ts.
import type { ActionSpec, FrameSpec, ScaleSpec } from './types'

/** The picture one pixel higher: its top row drops off, a clear row comes in below. */
function hopOf(picture: readonly string[]): string[] {
  const width = picture[0]?.length ?? 0
  return [...picture.slice(1), '.'.repeat(width)]
}

export function pixelActions(base: readonly string[], shut: readonly string[]): ScaleSpec['actions'] {
  const hop = hopOf(base)
  const f = (pixels: readonly string[], mark = ''): FrameSpec => ({ pixels, mark })

  /** Hops in place, `marks` floating beside its head. */
  const busy = (marks: readonly string[], ticksPerFrame = 3): ActionSpec => {
    const mark = (i: number): string => marks[i % marks.length] ?? ''
    return { ticksPerFrame, frames: [f(hop, mark(0)), f(base, mark(1)), f(hop, mark(2)), f(base, mark(3))] }
  }

  return {
    // Looks on, and blinks now and then.
    idle: { ticksPerFrame: 5, frames: [f(base), f(base), f(base), f(base), f(base), f(shut)] },
    // A "..." bubble that fills, and a slow blink.
    think: {
      ticksPerFrame: 4,
      frames: [f(base, '.'), f(base, '..'), f(base, '...'), f(shut, '...'), f(base, '..')],
    },
    work: busy(['*', ' *', '* *', ' *']),
    'work.read': { ticksPerFrame: 5, frames: [f(base, '[=]'), f(base, '[-]'), f(base, '[=]'), f(shut, '[=]')] },
    'work.edit': { ticksPerFrame: 2, frames: [f(base, '_'), f(base, '__'), f(base, '___'), f(base, '__')] },
    'work.run': busy(['>_', '>', '>_', '> ']),
    'work.search': { ticksPerFrame: 3, frames: [f(base, 'o-'), f(hop, '-o'), f(base, 'o-'), f(hop, '-o')] },
    'work.web': busy(['~', '~~', '~~~', ' ~~']),
    'work.agent': busy(['>', '>>', '>>>', ' >>']),
    'work.talk': { ticksPerFrame: 4, frames: [f(base, '"'), f(base, '""'), f(base, '"""')] },
    'work.plan': { ticksPerFrame: 5, frames: [f(base, '[ ]'), f(base, '[v]')] },
    'work.ask': { ticksPerFrame: 4, frames: [f(hop, '?!'), f(base, '?')] },
    wait: { ticksPerFrame: 6, frames: [f(shut, 'z'), f(shut, 'zZ'), f(shut, 'zZz')] },
    done: { frames: [f(hop, '!'), f(base, '*!')] },
    fail: { frames: [f(shut, 'x')] },
    stop: { frames: [f(shut)] },
  }
}
