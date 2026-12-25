// Versioned save in localStorage: stars per level, coins, skins, chests, the daily streak, settings.
import { BELL_SKINS, DOMINO_SKINS, type BellSkin, type Daily, type DominoSkin } from './game/logic/rewards.ts'

export interface Save {
  v: 1
  stars: Record<number, number>
  coins: number
  owned: { domino: DominoSkin[]; bell: BellSkin[] }
  skin: { domino: DominoSkin; bell: BellSkin }
  /** Level numbers whose chest has been opened. */
  chests: number[]
  daily: Daily
  sound: boolean
  music: boolean
  lang: 'en' | 'cs' | null
}

const KEY = 'ring-the-bells/save'
/** The prototype's key: read once so early players keep their stars. */
const OLD_KEY = 'topple-town/save'

function fresh(): Save {
  return {
    v: 1,
    stars: {},
    coins: 0,
    owned: { domino: ['painted'], bell: ['brass'] },
    skin: { domino: 'painted', bell: 'brass' },
    chests: [],
    daily: { day: -1, streak: 0 },
    sound: true,
    music: true,
    lang: null,
  }
}

const isDomino = (x: unknown): x is DominoSkin => DOMINO_SKINS.some((o) => o.id === x)
const isBell = (x: unknown): x is BellSkin => BELL_SKINS.some((o) => o.id === x)

export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    if (!raw) return fresh()
    const s = JSON.parse(raw) as Partial<Save>
    if (s.v !== 1) return fresh()
    const base = fresh()
    const domino = Array.isArray(s.owned?.domino) ? s.owned.domino.filter(isDomino) : []
    const bell = Array.isArray(s.owned?.bell) ? s.owned.bell.filter(isBell) : []
    const owned = { domino: [...new Set<DominoSkin>(['painted', ...domino])], bell: [...new Set<BellSkin>(['brass', ...bell])] }
    return {
      ...base,
      ...s,
      coins: Number.isFinite(s.coins) ? Math.max(0, Math.floor(s.coins!)) : 0,
      owned,
      skin: {
        domino: isDomino(s.skin?.domino) && owned.domino.includes(s.skin.domino) ? s.skin.domino : 'painted',
        bell: isBell(s.skin?.bell) && owned.bell.includes(s.skin.bell) ? s.skin.bell : 'brass',
      },
      chests: Array.isArray(s.chests) ? s.chests.filter((n) => Number.isInteger(n)) : [],
      daily: s.daily && Number.isFinite(s.daily.day) && Number.isFinite(s.daily.streak) ? s.daily : base.daily,
      music: typeof s.music === 'boolean' ? s.music : true,
    }
  } catch {
    return fresh()
  }
}

export function store(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // private mode or full storage: play on without saving
  }
}
