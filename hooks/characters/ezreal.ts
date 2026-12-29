// 伊澤瑞爾 (Ezreal, League of Legends), drawn by hand after his splash art: tousled golden hair with
// goggles pushed up, a smirk, a blue scarf, a brown jacket over a white shirt,
// and his gauntlet's fist wreathed in blue light in every action.
// Large: a 23x20 pixel bust with seven faces, which bust.ts turns into actions.
// Small: a 13x10 bust.
import { PROP_PALETTE, bustActions } from './bust'
import { pixelActions } from './pixel'
import type { CharacterSpec, FrameSpec, ScaleSpec } from './types'

const PALETTE: Record<string, string> = {
  ...PROP_PALETTE,
  H: '#eebf62', // hair
  h: '#b5803a', // hair, in shade
  l: '#ffe9a6', // hair, its shine
  S: '#fbd9bd', // skin
  c: '#f2ab94', // cheeks
  E: '#5a3524', // brows, mouth
  v: '#2f7fd6', // eyes
  e: '#7fd0f7', // eyes, their lower rim
  N: '#6b4631', // the goggles' strap
  G: '#c39a55', // brass
  n: '#3a7fb8', // scarf
  u: '#235580', // scarf, in shade
  J: '#96623c', // jacket
  j: '#633d25', // jacket, in shade
  X: '#7385ad', // gauntlet
  x: '#48577d', // gauntlet, in shade
  t: '#58b4ff', // its light
}

const f = (pixels: readonly string[], mark = '', ticks?: number): FrameSpec =>
  ticks === undefined ? { pixels, mark } : { pixels, mark, ticks }

// ---------------------------------------------------------------------------
// The small drawing

const bust = (upper: string, eyes: string, lower: string, mouth: string): string[] => [
  '.....H.HH.H..',
  '....HHlHHHHH.',
  '...HNTbNTbNHH',
  '...HHlHHHlHHH',
  `.tt.H${upper}H`,
  `tXXtH${eyes}H`,
  `XxXTh${lower}h`,
  `XXXtnn${mouth}nn`,
  'tXx.JnnnnnnnJ',
  '.tt.JjWnuWjJJ',
]

const OPEN = bust('EESSSEE', 'WvSSSWv', 'evSSSev', 'cSEEc')
const SHUT = bust('SSSSSSS', 'EESSSEE', 'SSSSSSS', 'cSEEc')
const WINK = bust('SSSSSEE', 'EESSSWv', 'SSSSSev', 'cSEEc')
const LAUGH = bust('SESSSES', 'ESESESE', 'SSSSSSS', 'cMMMc')

const small: ScaleSpec = {
  width: 13,
  height: 5,
  markWidth: 3,
  palette: PALETTE,
  actions: {
    ...pixelActions(OPEN, SHUT),
    idle: { ticksPerFrame: 5, frames: [f(OPEN, '', 25), f(SHUT, '', 2), f(OPEN, '', 25), f(WINK, '', 8)] },
    // A mystic shot flies off.
    work: { ticksPerFrame: 3, frames: [f(OPEN, '-'), f(OPEN, '=>'), f(WINK, ' =>')] },
    'work.talk': { ticksPerFrame: 4, frames: [f(OPEN, '"'), f(LAUGH, '""'), f(LAUGH, '"""')] },
    'work.agent': { ticksPerFrame: 4, frames: [f(WINK, '>'), f(WINK, '>>'), f(OPEN, '>>>')] },
    // Asleep in another session's room.
    sleep: { frames: [f(SHUT)] },
    done: { ticksPerFrame: 5, frames: [f(LAUGH, '*'), f(LAUGH, '*!')] },
  },
}

// ---------------------------------------------------------------------------
// The large drawing

/** His bust, the glowing fist at the left. The face is left out: six rows of `#` that a face fills. */
const BUST = [
  '............H..H.H.....',
  '..........H.HHHHHH.H...',
  '.........HHHlHHHlHHH...',
  '........HHNGGGNGGGNHH..',
  '........HhNGTbNTbGNhH..',
  '........HHlNGGNGGNHHH..',
  '.........HHHlHHHHlHHh..',
  '...tt...HHHSHHSHSHhHH..',
  '.tT..tt.HH#########HH..',
  't..ttt.tHH#########HH..',
  't.tXXXtThH#########Hh..',
  '.tXXXXXt.h#########h...',
  'tTbXbXbtnn.#######.nn..',
  't.XxXxXtnnnn#####nnnn..',
  'tXXxXxXTnnunnnnnnnunnn.',
  '.xXxXxXtJJunnnnnnnuJJJ.',
  't.XXXXt.JJJjWunnuWjJJJj',
  '.tT.tTtjJjJjWWnuWWjJJjJ',
  '..ttTt.jjJJjWWnnWwjJJjJ',
  '....tt..jJJjwWWWWwjJJjJ',
]

const FACES = {
  open: ['EEESSSEEE', 'SWvSSSWvS', 'SevSSSevS', 'cSSSSSSSc', 'SSSSSES', 'SEEES'],
  side: ['EEESSSEEE', 'WvSSSWvSS', 'evSSSevSS', 'cSSSSSSSc', 'SSSSSES', 'SEEES'],
  down: ['SSSSSSSSS', 'EEESSSEEE', 'SevSSSevS', 'cSSSSSSSc', 'SSSSSSS', 'SEEES'],
  shut: ['SSSSSSSSS', 'SSSSSSSSS', 'EEESSSEEE', 'cSSSSSSSc', 'SSSSSSS', 'SEEES'],
  wink: ['SSSSSSEEE', 'SEESSSWvS', 'ESSESSevS', 'cSSSSSSSc', 'SSSSSES', 'SEEES'],
  laugh: ['SSSSSSSSS', 'SEESSSEES', 'ESSESESSE', 'cSSSSSSSc', 'SMMMMMS', 'SMmMS'],
  sad: ['SSSSSSSSS', 'SSESSSESS', 'EEvSSSvEE', 'cSSSSSSSc', 'SSEEESS', 'SESES'],
}

/** Props of his own, over bust.ts's: a mystic shot for its star, a treasure for its heart. */
const PROPS = {
  star1: ['.........', '.........', '.........', '.........', '.........', '.........', '......tt.', '....tTWWt', '......tt.'],
  star2: ['.........', '.........', '.........', '.........', '.........', '..t......', '.tTt.....', 'tTWWTt.tt', '.tTt.....', '..t......'],
  heart1: ['.........', '.........', '..GGGGG..', '.GNNNNNG.', '.GGGYGGG.', '.GNNNNNG.', '.GGGGGGG.'],
  heart2: ['..Y.t.Y..', '.GGGGGGG.', 'GNNNNNNNG', '.YtYYMYY.', 'GGGGYGGGG', 'GNNNNNNNG', 'GNNNNNNNG', 'GGGGGGGGG'],
}

export const ezreal: CharacterSpec = {
  id: 'ezreal',
  name: '伊澤瑞爾',
  width: 32,
  height: 10,
  markWidth: 0,
  palette: PALETTE,
  small,
  actions: bustActions(BUST, FACES, PROPS),
}
