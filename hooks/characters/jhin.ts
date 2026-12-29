// 燼 (Jhin, League of Legends), drawn by hand after his splash art: slick black hair with a
// widow's peak, a white pointed mask, a wine-red collar, an ivory cape with a
// brooch, and his long black and gold pistol held up in every action.
// Large: a 23x20 pixel bust with seven faces, which bust.ts turns into actions.
// Small: a 13x10 bust.
import { PROP_PALETTE, bustActions } from './bust'
import { pixelActions } from './pixel'
import type { CharacterSpec, FrameSpec, ScaleSpec } from './types'

const PALETTE: Record<string, string> = {
  ...PROP_PALETTE,
  A: '#34344a', // hair
  a: '#6d7090', // hair, its shine
  S: '#f7f4ee', // mask
  C: '#bdbac2', // mask, in shade
  E: '#1d1a26', // eye slits, mouth
  R: '#a02850', // collar
  r: '#661a36', // collar, in shade
  q: '#e4dccd', // cape
  Q: '#a89d92', // cape, in shade
  K: '#3d3c50', // the pistol, gloves
  s: '#85869e', // the pistol, its shine
  G: '#d2a24e', // gold
  d: '#8a6530', // gold, in shade
  o: '#b57a56', // fingers
  L: '#f0567f', // lotus
  l: '#ffc9d6', // lotus, in light
  j: '#5fa87a', // lotus, its leaves
}

const f = (pixels: readonly string[], mark = '', ticks?: number): FrameSpec =>
  ticks === undefined ? { pixels, mark } : { pixels, mark, ticks }

// ---------------------------------------------------------------------------
// The small drawing

const bust = (upper: string, eyes: string, lower: string, mouth: string): string[] => [
  'GkG..AAAAA...',
  'sKK.AAAAAAA..',
  'sKK.ASAAASA..',
  `sKK.${upper}..`,
  `GGG.${eyes}..`,
  `GKGR${lower}R.`,
  `oKGRR${mouth}RR.`,
  'oooqRRRRRRRqq',
  '.GKqGMGqqqqqQ',
  '.GdQqqqqqqqQK',
]

const OPEN = bust('EESCSEE', 'EWSCSWE', 'CSSCSSC', 'CEEEC')
const SHUT = bust('SSSCSSS', 'EESCSEE', 'CSSCSSC', 'CEEEC')
const WINK = bust('SSSCSEE', 'EESCSWE', 'CSSCSSC', 'CEEEC')
const LAUGH = bust('SESCSES', 'ESECESE', 'CSSCSSC', 'EMMME')

const small: ScaleSpec = {
  width: 13,
  height: 5,
  markWidth: 3,
  palette: PALETTE,
  actions: {
    ...pixelActions(OPEN, SHUT),
    idle: { ticksPerFrame: 5, frames: [f(OPEN, '', 25), f(SHUT, '', 2), f(OPEN, '', 25), f(WINK, '', 8)] },
    // He counts to four.
    work: { ticksPerFrame: 4, frames: [f(OPEN, '1'), f(OPEN, '2'), f(OPEN, '3'), f(WINK, '4!', 8)] },
    'work.talk': { ticksPerFrame: 4, frames: [f(OPEN, '"'), f(LAUGH, '""'), f(LAUGH, '"""')] },
    'work.agent': { ticksPerFrame: 4, frames: [f(WINK, '>'), f(WINK, '>>'), f(OPEN, '>>>')] },
    // Asleep in another session's room.
    sleep: { frames: [f(SHUT)] },
    done: { ticksPerFrame: 5, frames: [f(LAUGH, '4'), f(LAUGH, '4!')] },
  },
}

// ---------------------------------------------------------------------------
// The large drawing

/** His bust, the pistol held up at the left. The face is left out: six rows of `#` that a face fills. */
const BUST = [
  'GGGGGG.....aAAAAAa.....',
  'GkkkkG....AAaAAAaAA....',
  '.sKKKK...AAAAAAAAAAA...',
  '.sKKKK...AASAAAAASAA...',
  '.sKKKK...ASSSAAASSSA...',
  '..sKKKK..ASSSSASSSSA...',
  '..sKKKK..A#########A...',
  '..GGGGG..A#########A...',
  '..GKGdG..A#########A...',
  '..GGKGGGR.#########.R..',
  '..sKGGd.RR.#######.RRr.',
  '.G.KGd..RRR.#####.RRRr.',
  'G..KKG..qRRRrrrrrRRRrqq',
  'G.oooK..qqRRRRRRRRRqqqQ',
  '.GKoooK.qGMGqRRRqqqqqQq',
  '..KKKK.KqqGqqqqqqqQqqQK',
  '...GGdKKqqqQqqqqqQqqQKK',
  '...GGd.KQqqqqqqqQqqQKGG',
  '....Gd..KQqqqqqQqqQKKKK',
  '....Gd..KKQqqqQqqRRKKGK',
]

const FACES = {
  open: ['ESSSCSSSE', 'EEESCSEEE', 'SWESCSEWS', 'CSSSCSSSC', 'CESSSEC', 'CEEEC'],
  side: ['ESSSCSSSE', 'EEESCSEEE', 'WESSCSWES', 'CSSSCSSSC', 'CESSSEC', 'CEEEC'],
  down: ['SSSSCSSSS', 'ESSSCSSSE', 'EEESCSEEE', 'CSSSCSSSC', 'CSSSSSC', 'CEEEC'],
  shut: ['SSSSCSSSS', 'SSSSCSSSS', 'EEESCSEEE', 'CSSSCSSSC', 'CSSSSSC', 'CEEEC'],
  wink: ['SSSSCSSSE', 'SSSSCSEEE', 'EEESCSEWS', 'CSSSCSSSC', 'CESSSEC', 'CEEEC'],
  laugh: ['SSSSCSSSS', 'SEESCSEES', 'ESSECESSE', 'CSSSCSSSC', 'CEMMMEC', 'CEMEC'],
  sad: ['SSSSCSSSS', 'SSESCSESS', 'EESSCSSEE', 'CSSSCSSSC', 'CSEEESC', 'CESEC'],
}

/** Props of his own, over bust.ts's: four bullets for its star, a lotus for its heart, petals for its spark. */
const PROPS = {
  star1: ['.........', '.G..G....', 'GGd.GGd..', 'sGd.sGd..', 'sGd.sGd..', 'ddd.ddd..', '.........'],
  star2: ['.........', '.G.G.G.G.', 'GdGdGdGdG', 'sdsdsdsd.', 'sdsdsdsd.', 'dddddddd.', '.........'],
  heart1: ['.........', '....L....', '...LlL...', '..LLlLL..', '..LLLLL..', '...jjj...', '....j....'],
  heart2: ['....L....', '.L.LlL.L.', 'LlLLlLLlL', 'LllLlLllL', '.LllGllL.', '..LLGLL..', '.jjjjjjj.', '...jjj...'],
  spark: ['.........', '......L..', '.....Ll..', '.........', '..L......', '..lL...L.', '......lL.'],
}

export const jhin: CharacterSpec = {
  id: 'jhin',
  name: '燼',
  width: 32,
  height: 10,
  markWidth: 0,
  palette: PALETTE,
  small,
  actions: bustActions(BUST, FACES, PROPS),
}
