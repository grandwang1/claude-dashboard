// 昔漣, drawn by hand after a four-expression sticker (a scaled-down picture
// blurs at these sizes). Large: a 23x20 pixel bust with seven faces, which
// bust.ts turns into actions. Small: a 13x10 bust with
// four faces, whose actions pixel.ts makes, a few given their own here.
import { PROP_PALETTE, bustActions } from './bust'
import { pixelActions } from './pixel'
import type { CharacterSpec, FrameSpec, ScaleSpec } from './types'

const PALETTE: Record<string, string> = {
  L: '#ffcfe1', // hair, in light
  l: '#fff1f7', // hair, its shine
  H: '#f9a8c9', // hair
  h: '#dd7aa6', // hair, strands and shade
  K: '#6b2a52', // outline
  P: '#b49af0', // hair tips
  S: '#fff0e6', // skin
  C: '#ffb5bd', // cheeks
  E: '#3d1a5c', // lashes
  v: '#8b3fd0', // eyes, their upper half
  e: '#ee6be0', // eyes
  M: '#c4476a', // mouth
  B: '#8ea6ee', // rose
  b: '#e3eaff', // rose, in light
  D: '#5f76cf', // rose, in shade
  T: '#86e0ec', // plume, teal
  F: '#f7b3e2', // plume, pink
  W: '#ffffff', // feather, dress, the light in her eyes
  w: '#d5cbe8', // feather and paper, in shade
}

const HAIR = [
  '..F......KK..',
  '.FTKKKKKKWK..',
  'KBBBLLLLLwHK.',
  'KBbBllLLLLHhK',
  'KBBBLLLLLLHhK',
  'KHLhLLhLLhHhK',
]
const DRESS = '.PKhWWBWWhKP.'

const face = (upper: string, lower: string, mouth = 'KhHCSSMSSCHhK'): string[] => [...HAIR, upper, lower, mouth, DRESS]

const OPEN = face('KHhEESSSEEhHK', 'KHhWeSSSWehHK')
const SHUT = face('KHhSSSSSSShHK', 'KHhEESSSEEhHK')
const WINK = face('KHhSSSSSEEhHK', 'KHhEESSSWehHK')
const LAUGH = face('KHhESSSSSEhHK', 'KHhSESSSEShHK', 'KhHCSMMMSCHhK')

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
    // Asleep in another session's room.
    sleep: { frames: [f(SHUT)] },
    done: { ticksPerFrame: 5, frames: [f(LAUGH, '♥'), f(LAUGH, ' ♥')] },
  },
}

// ---------------------------------------------------------------------------
// The large drawing

/** Her bust, the face left out: six rows of `#` that a face fills. */
const BUST = [
  '....F.............KK...',
  '...FF...KKKKKKK..KWK...',
  '..FTF.KKHHHhHHHKKWWK...',
  '..TTFKHHLLhLhLLHHKWwK..',
  '..KBBBHLLLLLLLLLHKwwHK.',
  '.KBbbBBLlllLLLLLLHKKHK.',
  '.KBbDbBllllllLLLLLHHHK.',
  '.KBDbbBLlllLLLLLLLHHhK.',
  'KHhBBBHLLLLLLLLLLLHhHHK',
  'KHHhHLLLLhLLLLhLLLHhHHK',
  'KHhHLLhLLhLLLhKLLhHHhHK',
  'KHhHLhKhLKhLhKShLKhHhHK',
  'KHhHh#############hHhHK',
  'KHhHh#############hHhHK',
  'KHhHh#############hHhHK',
  'KHhHh#############hHhHK',
  'KhHhH#############HhHhK',
  '.KhHhh###########hhHhK.',
  '.KPhHKhSSSSSSSSShKHhPK.',
  'KPPPhKWWWWBbBWWWWKhPPPK',
]

const FACES = {
  open: ['EEEESSSSSEEEE', 'EvvESSSSSEvvE', 'vWevSSSSSvWev', 'SeeSSSSSSSeeS', 'CCSSSSSSSSSCC', 'SSSSSMMSSSS'],
  side: ['EEEESSSSSEEEE', 'vvEESSSSSvvEE', 'WevvSSSSSWevv', 'eeSSSSSSSeeSS', 'CCSSSSSSSSSCC', 'SSSSSMMSSSS'],
  down: ['SSSSSSSSSSSSS', 'EEEESSSSSEEEE', 'vvvESSSSSEvvv', 'SeeSSSSSSSeeS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  shut: ['SSSSSSSSSSSSS', 'SSSSSSSSSSSSS', 'ESSESSSSSESSE', 'SEESSSSSSSEES', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
  wink: ['SSSSSSSSSEEEE', 'SEESSSSSSEvvE', 'ESSESSSSSvWev', 'SSSSSSSSSSeeS', 'CCSSSSSSSSSCC', 'SSSSSMMSSSS'],
  laugh: ['SSSSSSSSSSSSS', 'SEESSSSSSSEES', 'ESSESSSSSESSE', 'SSSSSSSSSSSSS', 'CCSSMMMMMSSCC', 'SSSSMmMSSSS'],
  sad: ['SSSSSSSSSSSSS', 'ESSSSSSSSSSSE', 'SEESSSSSSSEES', 'SSSESSSSSESSS', 'CCSSSSSSSSSCC', 'SSSSSMSSSSS'],
}
export const cyrene: CharacterSpec = {
  id: 'cyrene',
  name: '昔漣',
  width: 32,
  height: 10,
  markWidth: 0,
  palette: { ...PROP_PALETTE, ...PALETTE },
  small,
  actions: bustActions(BUST, FACES),
}
