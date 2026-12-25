// Rewards: coins for a level, chests every few levels, skins to buy, the daily table. Pure rules: no DOM,
// no clock (days arrive as numbers), no storage.

export type DominoSkin = 'painted' | 'candy' | 'ebony' | 'marble' | 'glass' | 'gold' | 'neon'
export type BellSkin = 'brass' | 'silver' | 'copper' | 'rose' | 'black'

export interface SkinOffer<T extends string> {
  id: T
  price: number
}

/** In shop order, cheapest first. The first of each list is owned from the start. */
export const DOMINO_SKINS: readonly SkinOffer<DominoSkin>[] = [
  { id: 'painted', price: 0 },
  { id: 'candy', price: 300 },
  { id: 'ebony', price: 450 },
  { id: 'marble', price: 650 },
  { id: 'glass', price: 900 },
  { id: 'gold', price: 1300 },
  { id: 'neon', price: 1800 },
]

export const BELL_SKINS: readonly SkinOffer<BellSkin>[] = [
  { id: 'brass', price: 0 },
  { id: 'silver', price: 250 },
  { id: 'copper', price: 400 },
  { id: 'rose', price: 650 },
  { id: 'black', price: 900 },
]

export interface Wallet {
  coins: number
  owned: { domino: DominoSkin[]; bell: BellSkin[] }
  skin: { domino: DominoSkin; bell: BellSkin }
}

/**
 * Coins for winning a level: a full purse the first time, ten for each star beaten later, and a token
 * five for playing it again (so replaying old levels cannot be farmed).
 */
export function levelCoins(starsBefore: number, stars: number): number {
  if (starsBefore === 0) return 20 + stars * 10
  if (stars > starsBefore) return (stars - starsBefore) * 10
  return 5
}

export const CHEST_EVERY = 5

export interface Chest {
  coins: number
  /** A skin inside, when the player does not own it yet. */
  domino?: DominoSkin
  bell?: BellSkin
  /** The last level of a world: a bigger chest. */
  world: boolean
}

/** Skins hidden in particular chests (by level number). */
const CHEST_SKINS: Record<number, { domino?: DominoSkin; bell?: BellSkin }> = {
  20: { bell: 'silver' },
  60: { domino: 'candy' },
  100: { bell: 'copper' },
  140: { domino: 'marble' },
  200: { domino: 'gold' },
}

/** The chest a level opens the first time it is won (level numbers from 1), or null. */
export function chestAt(n: number, wallet: Wallet): Chest | null {
  if (n < CHEST_EVERY || n % CHEST_EVERY !== 0) return null
  const world = n % 20 === 0
  const chest: Chest = { coins: world ? 150 : 40 + 20 * ((n / CHEST_EVERY - 1) % 3), world }
  const skin = CHEST_SKINS[n]
  if (skin?.domino && !wallet.owned.domino.includes(skin.domino)) chest.domino = skin.domino
  if (skin?.bell && !wallet.owned.bell.includes(skin.bell)) chest.bell = skin.bell
  return chest
}

/** Puts a chest's contents into the wallet. */
export function openChest(wallet: Wallet, chest: Chest): Wallet {
  return {
    ...wallet,
    coins: wallet.coins + chest.coins,
    owned: {
      domino: chest.domino && !wallet.owned.domino.includes(chest.domino) ? [...wallet.owned.domino, chest.domino] : wallet.owned.domino,
      bell: chest.bell && !wallet.owned.bell.includes(chest.bell) ? [...wallet.owned.bell, chest.bell] : wallet.owned.bell,
    },
  }
}

/** Buys a skin, or returns null when it is owned already or the coins are short. */
export function buy(wallet: Wallet, kind: 'domino', id: DominoSkin): Wallet | null
export function buy(wallet: Wallet, kind: 'bell', id: BellSkin): Wallet | null
export function buy(wallet: Wallet, kind: 'domino' | 'bell', id: string): Wallet | null {
  const list = (kind === 'domino' ? DOMINO_SKINS : BELL_SKINS) as readonly SkinOffer<string>[]
  const offer = list.find((o) => o.id === id)
  const owned = wallet.owned[kind] as string[]
  if (!offer || owned.includes(id) || wallet.coins < offer.price) return null
  return { ...wallet, coins: wallet.coins - offer.price, owned: { ...wallet.owned, [kind]: [...owned, id] }, skin: { ...wallet.skin, [kind]: id } }
}

// ---------- the daily table ----------

/** Levels to win before the daily table opens. */
export const DAILY_AFTER = 5

export const dayNumber = (ms: number) => Math.floor(ms / 86_400_000)

/**
 * The day's table: one of the twenty levels before the player's frontier, picked by the day, so it is a
 * table they can manage (`reached` = levels won so far). Null until enough levels are won.
 */
export function dailyLevel(day: number, reached: number): number | null {
  if (reached < DAILY_AFTER) return null
  const from = Math.max(0, reached - 20)
  const span = reached - from
  const pick = (((day * 7919 + 13) % span) + span) % span
  return from + pick
}

export interface Daily {
  /** The last day the daily table was won, or -1. */
  day: number
  streak: number
}

/** The streak that counts today: it survives one day, not a gap. */
export function dailyStreak(d: Daily, day: number): number {
  return d.day === day || d.day === day - 1 ? d.streak : 0
}

export const dailyCoins = (streakBefore: number) => 50 + 10 * Math.min(6, streakBefore)

/** Wins the daily table: coins once per day, the streak grows. */
export function winDaily(d: Daily, day: number): { daily: Daily; coins: number } {
  if (d.day === day) return { daily: d, coins: 0 }
  const before = dailyStreak(d, day)
  return { daily: { day, streak: before + 1 }, coins: dailyCoins(before) }
}
