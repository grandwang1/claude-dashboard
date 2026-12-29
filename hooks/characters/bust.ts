// Every action for a large pixel bust, from its picture and seven faces: the
// bust stands right, 23 pixels wide, and a prop left of it (9 pixels) tells what
// the character does. cyrene.ts and firefly.ts only draw the bust and the faces.
import type { ActionSpec, FrameSpec, ScaleSpec } from './types'

/** The props' colors: a character's palette takes these in, its own letters beside them. */
export const PROP_PALETTE: Record<string, string> = {
  W: '#ffffff', // paper, clouds
  w: '#d5cbe8', // paper, in shade
  P: '#b49af0', // frames, dots
  k: '#2a2140', // a screen
  T: '#86e0ec', // what glows on it
  B: '#8ea6ee', // book, sea
  D: '#5f76cf', // the book's spine
  b: '#e3eaff', // the lens, its shine
  F: '#f7b3e2', // stars
  Y: '#ffe08a', // pencil, sparks
  M: '#c4476a', // hearts
  m: '#ff9aa8', // hearts, in light
  g: '#8d8798', // a broken heart
  z: '#ffcfe1', // a `z`
}

export type Face = 'open' | 'side' | 'down' | 'shut' | 'wink' | 'laugh' | 'sad'

/** What a character does, nine pixels wide. */
const PROPS = {
  cloud1: ['..WWWWW..', '.WWWWWWW.', 'WWPWWWWWW', '.WWWWWWW.', '..WWWWW..', '.........', '.......WW', '........w'],
  cloud2: ['..WWWWW..', '.WWWWWWW.', 'WWPWPWWWW', '.WWWWWWW.', '..WWWWW..', '.........', '.......WW', '........w'],
  cloud3: ['..WWWWW..', '.WWWWWWW.', 'WWPWPWPWW', '.WWWWWWW.', '..WWWWW..', '.........', '.......WW', '........w'],
  shell1: ['PPPPPPPPP', 'PkkkkkkkP', 'PkTkkkkkP', 'PkkTkkkkP', 'PkTkWWkkP', 'PkkkkkkkP', 'PPPPPPPPP'],
  shell2: ['PPPPPPPPP', 'PkkkkkkkP', 'PkTkkkkkP', 'PkkTkkkkP', 'PkTkkkkkP', 'PkkkkkkkP', 'PPPPPPPPP'],
  shell3: ['PPPPPPPPP', 'PkTTTkkkP', 'PkkkkkkkP', 'PkTTTTTkP', 'PkkkkkkkP', 'PkTTkWWkP', 'PPPPPPPPP'],
  book1: ['BBBB.BBBB', 'BWWWBWWWB', 'BWPwBwwWB', 'BWWWBWWWB', 'BWwwBwwWB', 'BWWWBWWWB', 'BBBBDBBBB'],
  book2: ['BBBB.BBBB', 'BWWWBWWWB', 'BWwwBwwWB', 'BWWWBWWWB', 'BWPPBwwWB', 'BWWWBWWWB', 'BBBBDBBBB'],
  book3: ['BBBB.BBBB', 'BWWWBWWWB', 'BWwwBPPWB', 'BWWWBWWWB', 'BWwwBwwWB', 'BWWWBWWWB', 'BBBBDBBBB'],
  pen1: ['WWWWWWW..', 'WWWWWWWYY', 'WPWWWWYY.', 'WWkWWYYWW', 'WWWWkWWW.', 'WWWWWWW..', 'WWWWWWW..'],
  pen2: ['WWWWWWW..', 'WPPPWWW..', 'WWWWWWWYY', 'WPPWWWYY.', 'WWWWkYYW.', 'WWWWkWW..', 'WWWWWWW..'],
  lens: ['.PPPP....', 'PbTTTP...', 'PTTTTP...', 'PTTTTP...', '.PPPP....', '.....PP..', '......PP.'],
  globe1: ['..BBBBB..', '.BTTBBBB.', 'BBTTTBBTB', 'BBBTBBTTB', 'BTBBBBTBB', '.BTTBBBB.', '..BBBBB..'],
  globe2: ['..BBBBB..', '.BBBTTBB.', 'BBBBTTTBB', 'BTBBBTBBB', 'BTTBBBBBB', '.BBBTTBB.', '..BBBBB..'],
  note1: ['.WWWWWWW.', 'WWWMWMWWW', 'WWMMMMMWW', 'WWWMMMWWW', 'WWWWMWWWW', '.WWWWWWW.', '......WW.', '.......W.'],
  note2: ['.WWWWWWW.', 'WWWWWWWWW', 'WWWMWMWWW', 'WWWMMMWWW', 'WWWWMWWWW', '.WWWWWWW.', '......WW.', '.......W.'],
  list1: ['WWWWWWWWW', 'WTWwwwwWW', 'WWWWWWWWW', 'WwWwwwWWW', 'WWWWWWWWW', 'WwWwwwwWW', 'WWWWWWWWW'],
  list2: ['WWWWWWWWW', 'WTWwwwwWW', 'WWWWWWWWW', 'WTWwwwWWW', 'WWWWWWWWW', 'WwWwwwwWW', 'WWWWWWWWW'],
  list3: ['WWWWWWWWW', 'WTWwwwwWW', 'WWWWWWWWW', 'WTWwwwWWW', 'WWWWWWWWW', 'WTWwwwwWW', 'WWWWWWWWW'],
  query: ['.WWWWWWW.', 'WWWMMMWWW', 'WWWWWMWWW', 'WWWWMMWWW', 'WWWWWWWWW', 'WWWWMWWWW', '.WWWWWWW.', '......WW.'],
  heart1: ['.........', '.MM.MM...', 'MmMMMMM..', 'MMMMMMM..', '.MMMMM...', '..MMM....', '...M.....'],
  heart2: ['.MM...MM.', 'MmmM.MMMM', 'MmMMMMMMM', 'MMMMMMMMM', '.MMMMMMM.', '..MMMMM..', '...MMM...', '....M....'],
  broken: ['.gg...gg.', 'gggg.gggg', 'gggg..ggg', 'ggggg.ggg', '.gg..ggg.', '..gg.gg..', '...g.g...', '....g....'],
  star1: ['....F....', '....F....', '...FFF...', '.FFFWFFF.', '...FFF...', '....F....', '....F....', '........T'],
  star2: ['T........', '....F....', '....F....', '..FFWFF..', '....F....', '....F....', '.......Y.', '.........'],
  send1: ['.........', '.........', '.........', '.....M.M.', '.....MMM.', '......M..', '.........'],
  send2: ['.........', '.........', '..M.M....', '..MMM..T.', '...M.....', '.........', '.........'],
  send3: ['.M.M.....', '.MMM.....', '..M..T...', '.........', '.....M.M.', '.....MMM.', '......M..'],
  zed1: ['.........', '.........', '....zzz..', '.....z...', '....zzz..', '.........', '.........'],
  zed2: ['zzzz.....', '..z......', '.z.......', 'zzzz.zzz.', '......z..', '.....zzz.', '.........'],
  spark: ['.........', '.........', '.........', '......M.M', '......MMM', '.......M.', '.........'],
}
type Prop = keyof typeof PROPS

const PROP_WIDTH = 9
const NONE = '.'.repeat(PROP_WIDTH)

/**
 * The actions of a bust: 20 rows, its face left out as six rows of `#`, which
 * each of `faces` fills. `own`: props the character draws itself, over PROPS.
 */
export function bustActions(
  bust: readonly string[],
  faces: Readonly<Record<Face, readonly string[]>>,
  own: Readonly<Partial<Record<Prop, readonly string[]>>> = {},
): ScaleSpec['actions'] {
  /** The bust's first row a face fills. */
  const faceTop = bust.findIndex(line => line.includes('#'))
  /** The bust with a face on, and a prop left of it, `drop` pixels down. */
  const large = (face: Face, prop?: Prop, drop = 4, ticks?: number): FrameSpec => {
    const rows: readonly string[] = prop === undefined ? [] : (own[prop] ?? PROPS[prop])
    const pixels = bust.map(
      (line, y) => `${rows[y - drop] ?? NONE}${line.replace(/#+/, faces[face][y - faceTop] ?? '')}`,
    )
    return ticks === undefined ? { pixels } : { pixels, ticks }
  }
  const loop = (ticksPerFrame: number, ...frames: FrameSpec[]): ActionSpec => ({ ticksPerFrame, frames })

  return {
    // Looks on, blinks, and now and then winks with a heart.
    idle: loop(5, large('open', undefined, 4, 25), large('shut', undefined, 4, 2), large('open', undefined, 4, 25), large('wink', 'spark', 5, 10)),
    think: loop(5, large('side', 'cloud1', 2), large('side', 'cloud2', 2), large('side', 'cloud3', 2), large('shut', 'cloud3', 2, 2)),
    work: loop(4, large('open', 'star1'), large('open', 'star2')),
    'work.read': loop(6, large('down', 'book1', 9), large('down', 'book2', 9), large('down', 'book3', 9)),
    'work.edit': loop(3, large('down', 'pen1', 9), large('down', 'pen2', 9)),
    'work.run': loop(4, large('side', 'shell1', 6), large('side', 'shell2', 6), large('side', 'shell1', 6), large('side', 'shell3', 6, 8)),
    'work.search': loop(4, large('side', 'lens', 5), large('side', 'lens', 7), large('side', 'lens', 9), large('side', 'lens', 7)),
    'work.web': loop(5, large('side', 'globe1', 6), large('side', 'globe2', 6)),
    'work.agent': loop(4, large('wink', 'send1', 6), large('wink', 'send2', 5), large('wink', 'send3', 4)),
    'work.talk': loop(5, large('open', 'note1', 6), large('laugh', 'note2', 6)),
    'work.plan': loop(6, large('open', 'list1', 6), large('open', 'list2', 6), large('laugh', 'list3', 6)),
    'work.ask': loop(6, large('open', 'query', 6), large('open', 'query', 5)),
    wait: loop(8, large('shut', 'zed1', 5), large('shut', 'zed2', 4)),
    done: loop(5, large('laugh', 'heart1', 6), large('laugh', 'heart2', 6)),
    fail: loop(5, large('sad', 'broken', 6)),
    stop: loop(5, large('shut')),
  }
}
