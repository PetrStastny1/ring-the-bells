// Builds src/content/levels.json from docs/campaign-plan.json: every level laid out by the recipe and proved by
// the solver (its row is stored so the tests replay it). Usage: node tools/levels.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { generate, type Recipe } from '../src/game/logic/generate.ts'
import type { Block, Level } from '../src/game/logic/board.ts'

interface PlanLevel {
  n: number
  targets: number
  obstacles: number
  branchesMin?: number
  slack: number
  elements?: string[]
}
interface PlanWorld {
  id: number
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
const PALETTES: string[][] = [
  ['#8f3a33', '#2f5d6f', '#3b5e45', '#c9a25a'],
  ['#5b6c8f', '#b8613e', '#e3d6c0', '#3f4a3c'],
  ['#c2a27c', '#6e3b3b', '#2e4a5a', '#d8cfc0'],
]

const out: { worlds: { id: number; nameEn: string; nameCs: string; table: string }[]; levels: (Level & { world: number; solution: { x: number; z: number; a: number }[] })[] } = { worlds: [], levels: [] }
let id = 0
const t0 = Date.now()
for (const w of plan.worlds) {
  out.worlds.push({ id: w.id, nameEn: w.nameEn, nameCs: w.nameCs, table: w.table })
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
      colours: PALETTES[w.id % PALETTES.length],
    }
    let g = generate(recipe)
    // A recipe that cannot be met is eased step by step (fewer obstacles, then a shorter row) rather than dropped.
    while (!g && recipe.obstacles > 0) {
      recipe.obstacles--
      g = generate(recipe)
    }
    while (!g && recipe.minUsed > 5) {
      recipe.minUsed -= 2
      g = generate(recipe)
    }
    if (!g) throw new Error(`level ${id} could not be generated`)
    const sol = g.solution.dominoes.slice(1).map((d) => ({ x: +d.x.toFixed(4), z: +d.z.toFixed(4), a: +d.a.toFixed(5) }))
    out.levels.push({ ...g.level, id, world: w.id, solution: sol })
    if (id % 20 === 0) console.log(`world ${w.id}: up to level ${id}, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }
}
void KINDS
writeFileSync(new URL('../src/content/levels.json', import.meta.url), JSON.stringify(out))
console.log(`${out.levels.length} levels`)
