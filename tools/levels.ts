// Builds src/content/levels.json from docs/campaign-plan.json: every level laid out by the recipe and proved by
// the solver (its row is stored so the tests replay it). Usage: node tools/levels.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { generate, type Recipe } from '../src/game/logic/generate.ts'
import { blockedAt, type Block, type Domino, type Level } from '../src/game/logic/board.ts'
import { topple } from '../src/game/logic/topple.ts'

interface PlanLevel {
  n: number
  targets: number
  obstacles: number
  branchesMin?: number
  slack: number
  elements?: string[]
}
interface PlanWorld {
  id: string
  nameEn: string
  nameCs: string
  table: string
  decor: string[]
  levels: PlanLevel[]
}

const planPath = process.argv[2] ?? new URL('../docs/campaign-plan.json', import.meta.url).pathname
const plan = JSON.parse(readFileSync(planPath, 'utf8')) as { worlds: PlanWorld[] }
const KINDS: Block['kind'][] = ['books', 'box', 'mug', 'vase', 'bowl', 'candle', 'plant']
/** Maps the designer's decor words onto the objects the scene can draw. */
function kindOf(word: string): Block['kind'] | null {
  const w = word.toLowerCase()
  if (/book|kniha|knih/.test(w)) return 'books'
  if (/mug|cup|hrn|šálek|tea|coffee|konvi|kettle|jar|sklen|glass/.test(w)) return 'mug'
  if (/vase|váz|bottle|lahev|carafe|karaf/.test(w)) return 'vase'
  if (/bowl|mís|fruit|ovoc|plate|talíř/.test(w)) return 'bowl'
  if (/candle|svíč|svic|lamp|lantern/.test(w)) return 'candle'
  if (/plant|květ|kvet|rostl|flower|herb|cactus|kaktus|succulent/.test(w)) return 'plant'
  if (/box|krab|block|kost|crate|bedn|tin|plech|chest/.test(w)) return 'box'
  return null
}
/** The designer's elements mapped onto what the engine has today (the bigger ones come in an update). */
function elementsOf(list: string[], world: number): Partial<Recipe> {
  const has = (...names: string[]) => names.some((n) => list.includes(n))
  return {
    rotated: world >= 1,
    fixed: has('fixedPieces', 'cornerPiece'),
    fragile: has('fragile', 'gap') ? 1 + (world > 6 ? 1 : 0) : 0,
    ordered: has('orderedBells'),
    gong: has('doubleBell'),
    twoStarts: has('colours'),
    run: has('marbleRun'),
    deck: has('plateau', 'ramp'),
    sync: has('syncPair'),
    gate: has('switchGate'),
    giant: has('giantDomino'),
  }
}

/** The designer's table materials mapped onto the surfaces we have (tools/assets/build.py). */
const TABLE_OF: Record<string, string> = { oak: 'oak', walnut: 'walnut', linen: 'gingham', 'painted-white': 'white', 'worn-wood': 'walnut', bamboo: 'bamboo', marble: 'stone', 'black-oak': 'blackoak', planks: 'planks', concrete: 'concrete' }

const PALETTES: string[][] = [
  ['#8f3a33', '#2f5d6f', '#3b5e45', '#c9a25a'],
  ['#5b6c8f', '#b8613e', '#e3d6c0', '#3f4a3c'],
  ['#c2a27c', '#6e3b3b', '#2e4a5a', '#d8cfc0'],
]

const out: { worlds: { id: number; nameEn: string; nameCs: string; table: string }[]; levels: (Level & { world: number; solution: { x: number; z: number; a: number }[] })[] } = { worlds: [], levels: [] }
let id = 0
const t0 = Date.now()
for (const [wi, w] of plan.worlds.entries()) {
  const wn = wi + 1
  out.worlds.push({ id: wn, nameEn: w.nameEn, nameCs: w.nameCs, table: TABLE_OF[w.table] ?? 'oak' })
  const decor = [...new Set(w.decor.map(kindOf).filter((k): k is Block['kind'] => k !== null))]
  if (decor.length === 0) decor.push('books')
  for (const pl of w.levels) {
    id++
    const k = (id - 1) / 199
    const recipe: Recipe = {
      id,
      hw: 2.6 + k * 1.2,
      hd: 3.6 + k * 1.6,
      targets: Math.max(1, Math.min(6, pl.targets)),
      obstacles: Math.max(0, Math.min(9, pl.obstacles)),
      decor,
      slack: Math.max(0.05, Math.min(1, pl.slack)),
      minUsed: Math.round(7 + k * 18),
      colours: PALETTES[wn % PALETTES.length],
      ...elementsOf(pl.elements ?? [], wn),
    }
    let g = generate(recipe)
    // A recipe that cannot be met is eased step by step rather than dropped: first a somewhat shorter row and one
    // obstacle fewer with every element kept, then elements are dropped, then the table is simplified further.
    const wantUsed = recipe.minUsed
    while (!g && recipe.minUsed > Math.max(5, wantUsed * 0.6)) {
      recipe.minUsed -= 2
      g = generate(recipe)
    }
    const wantObstacles = recipe.obstacles
    while (!g && recipe.obstacles > Math.max(0, wantObstacles - 3)) {
      recipe.obstacles--
      g = generate(recipe)
    }
    if (!g && recipe.fragile) {
      recipe.fragile = 1
      g = generate(recipe)
    }
    for (const k of ['fixed', 'ordered', 'gong', 'sync', 'gate', 'giant', 'run', 'twoStarts', 'deck'] as const) {
      if (!g && recipe[k]) {
        console.log(`level ${id}: without ${k}`)
        recipe[k] = false
        g = generate(recipe)
      }
    }
    while (!g && recipe.obstacles > 0) {
      recipe.obstacles--
      g = generate(recipe)
    }
    while (!g && recipe.minUsed > 5) {
      recipe.minUsed -= 2
      g = generate(recipe)
    }
    if (!g) throw new Error(`level ${id} could not be generated`)
    const nFixed = g.level.fixed?.length ?? 0
    // Bare early tables get a few ornaments well clear of the row, so the first screens look lived in.
    if (g.level.blocks.length < 3) dress(g.level, g.solution.dominoes, decor, PALETTES[wn % PALETTES.length])
    const round = (d: { x: number; z: number; a: number }) => ({ x: +d.x.toFixed(4), z: +d.z.toFixed(4), a: +d.a.toFixed(5) })
    if (g.level.fixed) g.level.fixed = g.level.fixed.map((d) => ({ ...round(d), stroke: d.stroke, ...(d.size ? { size: d.size } : {}) }))
    if (g.level.decks) g.level.decks = g.level.decks.map((d) => ({ ...d, x: +d.x.toFixed(4), z: +d.z.toFixed(4), hw: +d.hw.toFixed(4), hd: +d.hd.toFixed(4), angle: +d.angle.toFixed(5) }))
    if (g.level.runs) g.level.runs = g.level.runs.map((r) => ({ in: { x: +r.in.x.toFixed(4), z: +r.in.z.toFixed(4) }, out: { ...round(r.out), stroke: -9 } }))
    if (g.level.gates) g.level.gates = g.level.gates.map((q) => ({ x1: +q.x1.toFixed(4), z1: +q.z1.toFixed(4), x2: +q.x2.toFixed(4), z2: +q.z2.toFixed(4), sx: q.sx, sz: q.sz }))
    const sol = g.solution.dominoes.slice(1 + nFixed).map(round)
    out.levels.push({ ...g.level, id, world: wn, solution: sol })
    if (id % 20 === 0) console.log(`world ${wn}: up to level ${id}, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }
}
void KINDS
writeFileSync(new URL('../src/content/levels.json', import.meta.url), JSON.stringify(out))
console.log(`${out.levels.length} levels`)

/** Adds up to three round ornaments that stay clear of the solver's row, the start and the bells. */
function dress(level: Level, ds: Domino[], decor: Block['kind'][], colours: string[]): void {
  const round = decor.filter((k) => k === 'mug' || k === 'plant' || k === 'vase' || k === 'bowl' || k === 'candle')
  const kinds = round.length ? round : (['mug', 'plant'] as Block['kind'][])
  let placed = 0
  for (let k = 0; k < 80 && placed < 3; k++) {
    const t = k * 2.399
    const r = 0.45 + (k % 7) / 7 * 0.5
    const p = { x: Math.cos(t) * level.hw * r, z: Math.sin(t) * level.hd * r }
    const near = [...ds, ...level.bells].some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.5)
    const crowd = level.blocks.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.hw + 1.2)
    if (near || crowd || Math.abs(p.x) > level.hw - 0.8 || Math.abs(p.z) > level.hd - 0.8) continue
    const kind = kinds[placed % kinds.length]
    const hw = kind === 'plant' ? 0.38 : kind === 'bowl' ? 0.42 : 0.3
    const b: Block = { x: +p.x.toFixed(3), z: +p.z.toFixed(3), hw, hd: hw, h: kind === 'plant' ? 1.0 : 0.7, colour: colours[placed % colours.length], kind, round: true }
    const trial = { ...level, blocks: [...level.blocks, b] }
    if (!topple(trial, ds).allRung) continue
    if (ds.some((d, i) => d.stroke >= 0 && blockedAt(trial, ds, d, new Set([i])))) continue
    level.blocks.push(b)
    placed++
  }
}
