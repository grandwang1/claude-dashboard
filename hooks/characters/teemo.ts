// 提摩 (Teemo, League of Legends), drawn by hand after his splash art: a blue plume on a wide green
// helmet, red goggles, cream fur with brown patches round his eyes, a laughing
// mouth, a red scarf, and his bamboo blowgun over his shoulder in every action.
// Large: a 23x20 pixel bust with seven faces, which bust.ts turns into actions.
// Small: a 13x10 bust.
import { PROP_PALETTE, bustActions } from './bust'
import { pixelActions } from './pixel'
import type { CharacterSpec, FrameSpec, ScaleSpec } from './types'

const PALETTE: Record<string, string> = {
  ...PROP_PALETTE,
  O: '#efcfa2', // fur
  S: '#fff1da', // muzzle
  f: '#b8743f', // patches round his eyes
  p: '#e8808a', // nose, inside his ears
  E: '#3a2320', // eyes, mouth
  n: '#4a7fe0', // plume
  u: '#2c55a8', // plume, in shade
  G: '#8c9a45', // helmet, gloves
  l: '#b9c56c', // helmet, in light
  d: '#5c6a2c', // helmet, its brim's shade
  Z: '#6f8038', // gloves
  R: '#dd4a42', // goggles, scarf
  r: '#a32f33', // scarf, in shade
  N: '#7a4d30', // straps, trousers
  y: '#c9b866', // bamboo
  x: '#8a7a3c', // bamboo, in shade
}

const f = (pixels: readonly string[], mark = '', ticks?: number): FrameSpec =>
  ticks === undefined ? { pixels, mark } : { pixels, mark, ticks }

// ---------------------------------------------------------------------------
// The small drawing

const bust = (upper: string, eyes: string, mouth: string): string[] => [
  '.....nnn.....',
  '.OO.dGGGd.OO.',
  '.OpRRRNRRRpO.',
  '..GRTRNRTRG.y',
  'GGGGGGGGGGGyx',
  `.${upper}yx.`,
  `.${eyes}yZ.`,
  `.${mouth}ZZ.`,
  'yRRRRRRRRRZ..',
  'xZZORRROZZ...',
]

const OPEN = bust('ffffOffff', 'fWEfpfWEf', 'OSSMMMSSO')
const SHUT = bust('ffffOffff', 'fEEfpfEEf', 'OSSSESSSO')
const WINK = bust('ffffOffff', 'fEEfpfWEf', 'OSSMMMSSO')
const LAUGH = bust('fEEfOfEEf', 'EffEpEffE', 'OSMMMMMSO')

const small: ScaleSpec = {
  width: 13,
  height: 5,
  markWidth: 3,
  palette: PALETTE,
  actions: {
    ...pixelActions(OPEN, SHUT),
    idle: { ticksPerFrame: 5, frames: [f(OPEN, '', 25), f(SHUT, '', 2), f(OPEN, '', 25), f(WINK, '', 8)] },
    // A dart flies off.
    work: { ticksPerFrame: 3, frames: [f(OPEN, '-'), f(OPEN, '->'), f(WINK, ' ->')] },
    'work.talk': { ticksPerFrame: 4, frames: [f(OPEN, '"'), f(LAUGH, '""'), f(LAUGH, '"""')] },
    'work.agent': { ticksPerFrame: 4, frames: [f(WINK, '>'), f(WINK, '>>'), f(OPEN, '>>>')] },
    // Asleep in another session's room.
    sleep: { frames: [f(SHUT)] },
    done: { ticksPerFrame: 5, frames: [f(LAUGH, '♥'), f(LAUGH, ' ♥')] },
  },
}

// ---------------------------------------------------------------------------
// The large drawing

/** His bust, the blowgun over his shoulder. The face is left out: six rows of `#` that a face fills. */
const BUST = [
  '.......n..nnn..........',
  '.......nnnnunn.........',
  '........nnnu...........',
  '..OO..dGGGGGd..OO......',
  '..OpOGGlGGGGGGOpO......',
  '..OpRRRRRNRRRRRpO......',
  '...GRTbTRNRTbTRG.......',
  '..GGRRRRRNRRRRRGG...yyy',
  '.GGGGGlGGGGGGGGGGG.yyxy',
  'dddddddddddddddddddyyx.',
  '..O#############O.yyx..',
  '..O#############OyyZ...',
  '..O#############OZZZ...',
  '..O#############O.ZZ...',
  '..O#############O......',
  '...O###########O.......',
  '...RRRrRRRRRrRRR.......',
  '.ZZxRRRRRRRRROZZ.......',
  'yyZZOORRROOOOZZ........',
  'yx..NNNNNGNNNN.........',
]

const FACES = {
  open: ['OffffOOOffffO', 'OfEEfOOOfEEfO', 'OfWEfSpSfWEfO', 'OOffSSSSSffOO', 'OSSSEMMMESSSO', 'SSSSEmESSSS'],
  side: ['OffffOOOffffO', 'OfEEfOOOfEEfO', 'OWEffSpSWEffO', 'OOffSSSSSffOO', 'OSSSEMMMESSSO', 'SSSSEmESSSS'],
  down: ['OffffOOOffffO', 'OffffOOOffffO', 'OfEEfSpSfEEfO', 'OOWEfSSSfWEOO', 'OSSSSSSSSSSSO', 'SSSSEEESSSS'],
  shut: ['OffffOOOffffO', 'OffffOOOffffO', 'OEffESpSEffEO', 'OOEESSSSSEEOO', 'OSSSSSSSSSSSO', 'SSSSEEESSSS'],
  wink: ['OffffOOOffffO', 'OfEEfOOOfEEfO', 'OEffESpSfWEfO', 'OOffSSSSSffOO', 'OSSSEMMMESSSO', 'SSSSEmESSSS'],
  laugh: ['OffffOOOffffO', 'OfEEfOOOfEEfO', 'OEffESpSEffEO', 'OOffSSSSSffOO', 'OSSEMMMMMESSO', 'SSSEMmMESSS'],
  sad: ['OffffOOOffffO', 'OffEfOOOfEffO', 'OEEffSpSffEEO', 'OOffSSSSSffOO', 'OSSSSEEESSSSO', 'SSSESSSESSS'],
}

/** Props of his own, over bust.ts's: a dart for its star, his mushroom for its heart. */
const PROPS = {
  star1: ['.........', '.........', '......R..', '..xyyyRR.', '......R..', '.........', '.........'],
  star2: ['.........', '.........', '...R.....', 'yyyRR..w.', '...R.....', '.........', '.........'],
  heart1: ['.........', '..RRR....', '.RWRRR...', '.RRRWR...', '...SS....', '..SESE...', '...SS....'],
  heart2: ['..RRRRR..', '.RWWRRRR.', 'RRWWRRWRR', 'RRRRRRRRR', '..SSSSS..', '..SESES..', '..SSSSS..', '.........'],
}

export const teemo: CharacterSpec = {
  id: 'teemo',
  name: '提摩',
  width: 32,
  height: 10,
  markWidth: 0,
  palette: PALETTE,
  small,
  actions: bustActions(BUST, FACES, PROPS),
}
