// 流螢, drawn by hand after two stickers (a scaled-down picture blurs at these
// sizes). Large: a 23x20 pixel bust with seven faces, which bust.ts turns into
// actions. Small: a 13x10 bust with four faces, whose actions pixel.ts makes, and
// a picture of her asleep, hugging a pillow, for another session's room.
import { PROP_PALETTE, bustActions } from './bust'
import { pixelActions } from './pixel'
import type { CharacterSpec, FrameSpec, ScaleSpec } from './types'

const PALETTE: Record<string, string> = {
  ...PROP_PALETTE,
  L: '#f7f1f0', // hair
  l: '#ffffff', // hair, its shine
  H: '#dccfd3', // hair, in shade
  h: '#ab99a5', // hair, strands
  K: '#54445a', // outline (asleep alone: on a dark screen her white hair is outline enough)
  N: '#4b3a3f', // headband, cape
  S: '#fff0e6', // skin
  C: '#ffc2c0', // cheeks
  E: '#33222f', // lashes
  v: '#2b86b0', // eyes, their upper half
  e: '#a878d6', // eyes
  y: '#ffd98a', // eyes, their lower rim; gold
  G: '#c4f0dc', // leaves
  a: '#7cc9b4', // leaves, in shade
  t: '#8ed6cf', // hair tips
  O: '#f3cd8c', // the big cushion
  q: '#d9a95f', // the big cushion, its seams
  n: '#2f5268', // the pillow she hugs
  o: '#e0693f', // the pillow, its red end
}

const HAIR = [
  '...LLLhLLL...',
  '..LLLNNNLLLG.',
  '.LLNTNNNNNLGa',
  'HLNLLllLLLNGN',
  'HLhLLhLLhLLHN',
]
const DRESS = 't.tNNyWyNNt.t'

const face = (...rows: string[]): string[] => [...HAIR, ...rows, DRESS]

const OPEN = face('HLhEESSSEEhLH', 'HLhvWSSSvWhLH', 'HLheySSSeyhLH', 'LHhCSSMSSChHL')
const SHUT = face('HLhSSSSSSShLH', 'HLhSSSSSSShLH', 'HLhEESSSEEhLH', 'LHhCSSMSSChHL')
const WINK = face('HLhSSSSSEEhLH', 'HLhEESSSvWhLH', 'HLhSSSSSeyhLH', 'LHhCSSMSSChHL')
const LAUGH = face('HLhSSSSSSShLH', 'HLhEESSSEEhLH', 'HLhSSSSSSShLH', 'LHhCSMmMSChHL')

/** Asleep on a big cushion: a scene of its own, bed and all. */
const ASLEEP = [
  '......OOOOOOO......',
  '...OOOOttttOOOOO...',
  '..OOOKKKKKKKKttOOO.',
  '.OOqKLLhLLhLLKtqOO.',
  '.OOKLNNNNNNNNLKOGG.',
  'OOKLNNNTNNNNNNHKGaG',
  'OqKLLLllLLLLLLHKNNO',
  'OOKLLhLLLhLLhLHKNqN',
  'OOKLhSShLShhSSHKONO',
  'OOKLSSSSSSSSSSHKOOO',
  'OOKLSEESSSSEESHKqOO',
  'WWKHCCSSMMSSCCHKWWW',
  'WKtKnnnynnnoooKtKWW',
  'KtWnnynnnnyooyWtaKW',
  'WWWnnnnnynnoooWWtKW',
]

const f = (pixels: readonly string[], mark = '', ticks?: number): FrameSpec =>
  ticks === undefined ? { pixels, mark } : { pixels, mark, ticks }

const small: ScaleSpec = {
  width: 13,
  height: 5,
  markWidth: 3,
  palette: PALETTE,
  actions: {
    ...pixelActions(OPEN, SHUT),
    idle: { ticksPerFrame: 5, frames: [f(OPEN, '', 25), f(SHUT, '', 2), f(OPEN, '', 25), f(WINK, '', 8)] },
    'work.talk': { ticksPerFrame: 4, frames: [f(OPEN, '"'), f(LAUGH, '""'), f(LAUGH, '"""')] },
    'work.agent': { ticksPerFrame: 4, frames: [f(WINK, '>'), f(WINK, '>>'), f(OPEN, '>>>')] },
    done: { ticksPerFrame: 5, frames: [f(LAUGH, '♥'), f(LAUGH, ' ♥')] },
  },
  asleep: ASLEEP,
}

// ---------------------------------------------------------------------------
// The large drawing

/** Her bust, the face left out: six rows of `#` that a face fills. */
const BUST = [
  '......LLLLhLLLLL.......',
  '....LLLLhLLLhLLLLL.....',
  '...LLLLLLNNNNNNNLLL..G.',
  '..LLLLNNTTNNNNNNNNLLGG.',
  '.HLLLNNNYYLLLLNNNNNLGaG',
  '.HLLNNLLTTLLLLLLLNNLGGa',
  'HLLNNLLlllLLllllLLNLHGG',
  'HLLLLLllllLLLlllLLLLHNN',
  'HLHLLLLLLhLLLLhLLLLHHNT',
  'HLHLLLhLLhLLLLhLLhLHHNN',
  'HLHLLhLLhLLhLLLhLhLLHN.',
  'HLHLhSLhSLhShLhShShLHhN',
  'HLHh#############hLHh..',
  'HLHh#############hLHh..',
  'LLHh#############hLLH..',
  'LLHh#############hHLLH.',
  'LHhH#############HhLLH.',
  'LH.Hh###########hH.HLL.',
  'tL.LHhNNNWWWNNNhHL.Ltt.',
  'at.tt.NNNYTYNNN.tt..ta.',
]

const FACES = {
  open: ['SEEESSSSSEEES', 'EvWvSSSSSvWvE', 'SvTeSSSSSvTeS', 'SeyeSSSSSeyeS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  side: ['EEEESSSSSEEES', 'vWvESSSSSvWvE', 'vTeSSSSSSvTeS', 'eyeSSSSSSeyeS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  down: ['SSSSSSSSSSSSS', 'EEEESSSSSEEEE', 'SvveSSSSSvveS', 'SeyeSSSSSeyeS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  shut: ['SSSSSSSSSSSSS', 'SSSSSSSSSSSSS', 'ESSESSSSSESSE', 'SEESSSSSSSEES', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  wink: ['SSSSSSSSSEEES', 'SEESSSSSSvWvE', 'ESSESSSSSvTeS', 'SSSSSSSSSeyeS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  laugh: ['SSSSSSSSSSSSS', 'SEESSSSSSSEES', 'ESSESSSSSESSE', 'SSSSSSSSSSSSS', 'CCSSSMMMSSSCC', 'SSSSSmSSSSS'],
  sad: ['SSSSSSSSSSSSS', 'SSEESSSSSEESS', 'EESSSSSSSSSEE', 'SvveSSSSSvveS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
}

export const firefly: CharacterSpec = {
  id: 'firefly',
  name: '流螢',
  width: 32,
  height: 10,
  markWidth: 0,
  palette: PALETTE,
  small,
  actions: bustActions(BUST, FACES),
}
