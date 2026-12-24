// Versioned save in localStorage: stars per level, coins, settings.
export interface Save {
  v: 1
  stars: Record<number, number>
  coins: number
  sound: boolean
  lang: 'en' | 'cs' | null
}

const KEY = 'topple-town/save'

function fresh(): Save {
  return { v: 1, stars: {}, coins: 0, sound: true, lang: null }
}

export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fresh()
    const s = JSON.parse(raw) as Partial<Save>
    if (s.v !== 1) return fresh()
    return { ...fresh(), ...s }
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
