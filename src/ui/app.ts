// Screens, HUD and input. Owns the game state; the scene only draws it.
import { anchorAt, Stroke, stars, type Domino, type Level, type Vec } from '../game/logic/board.ts'
import { LEVELS, PER_WORLD, WORLDS, solutionDominoes, startDominoes } from '../content/campaign.ts'
import { FALL_TIME, topple, type Topple } from '../game/logic/topple.ts'
import { TableScene } from '../render/scene.ts'
import * as sound from '../audio.ts'
import { detectLang, getLang, setLang, t, type Lang } from '../i18n/i18n.ts'
import { load, store, type Save } from '../save.ts'
import { BELL_SKINS, buy, chestAt, dailyLevel, dailyStreak, dayNumber, DOMINO_SKINS, levelCoins, openChest, winDaily, type BellSkin, type Chest, type DominoSkin } from '../game/logic/rewards.ts'
import type { Platform } from '../platform/index.ts'
import { icon } from './icons.ts'

type Phase = 'title' | 'build' | 'toppling' | 'result' | 'replay'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  return e
}

function button(cls: string, html: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, html)
  b.type = 'button'
  b.setAttribute('aria-label', label)
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    sound.unlockAudio()
    onClick()
  })
  return b
}

export class App {
  private readonly scene: TableScene
  private readonly ui = el('div', 'ui')
  private readonly save: Save
  private readonly platform: Platform
  private phase: Phase = 'title'
  private li = 0
  private level: Level = LEVELS[0]
  private dominoes: Domino[] = []
  /** Index of the first domino of each stroke, for undo. */
  private strokes: number[] = []
  private stroke: Stroke | null = null
  private down: { x: number; y: number; anchor: number; moved: boolean } | null = null
  private result: Topple | null = null
  private clock = 0
  /** Seconds into the fall, slowed down round the moments a toy goes off. */
  private fallClock = 0
  private rung = new Set<number>()
  private clacks = 0
  private paused = false
  private hand = el('div', 'hand', icon('hand', 44))
  private marker = el('div', 'nope-mark', icon('x', 26))
  private hud: { counter: HTMLElement; stars: HTMLElement; push: HTMLButtonElement; label: HTMLElement } | null = null
  private sheet: HTMLElement | null = null
  private tutorialDone = false
  /** The day of the daily table being played, or null in the campaign. */
  private dailyDay: number | null = null
  /** Levels won since the last between-levels ad. */
  private sinceAd = 0
  /** Set while Next waits for its ad. */
  private leaving = false

  constructor(root: HTMLElement, platform: Platform) {
    this.platform = platform
    this.save = load()
    const portal = platform.locale()
    setLang(this.save.lang ?? (portal?.toLowerCase().startsWith('cs') ? 'cs' : portal ? 'en' : detectLang()))
    sound.setSound(this.save.sound && !platform.forcedMute())
    sound.setMusic(this.save.music)
    platform.onForcedMuteChange((muted) => sound.setSound(this.save.sound && !muted))
    this.scene = new TableScene(root)
    this.scene.setSkins(this.save.skin.domino, this.save.skin.bell)
    root.appendChild(this.ui)
    root.appendChild(this.hand)
    root.appendChild(this.marker)
    this.scene.setLevel(this.level)
    this.scene.sync([this.level.start])
    this.bindInput()
    window.addEventListener('resize', () => this.resize())
    this.resize()
    // A new player lands straight in the first level (no title screen); a returning one sees the menu.
    if (Object.keys(this.save.stars).length === 0) this.start(0)
    else this.showTitle()
    // ?level=N (captures and tests, dev builds only) opens that level straight away.
    const direct = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('level')) : 0
    if (direct >= 1 && direct <= LEVELS.length) this.start(direct - 1)
    // ?capture: the clock only moves when a recording script steps it (videos at an even frame rate).
    const capture = import.meta.env.DEV && new URLSearchParams(location.search).has('capture')
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!capture) this.tick(this.paused ? 0 : dt)
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    // Test hook (dev builds only): drives the game from Playwright without touching the rules.
    if (import.meta.env.DEV) (window as unknown as { topple: unknown }).topple = {
      state: () => ({ phase: this.phase, level: this.level.id, placed: this.used(), rung: [...this.rung], paused: this.paused }),
      screen: (p: Vec) => this.scene.toScreen(p),
      advance: (dt: number) => this.tick(dt),
      // Captures: stand the first n dominoes of the solver's row (the network grows the way a player builds it).
      placeSolution: (n: number) => {
        if (this.phase !== 'build') return
        const base = 1 + (LEVELS[this.li].fixed?.length ?? 0)
        this.dominoes = solutionDominoes(LEVELS[this.li]).slice(0, n + base)
        this.strokes = [1]
        this.scene.sync(this.dominoes)
        this.updateHud()
      },
      debugView: (r: number, y: number, p: number, b: number) => this.scene.debugView(r, y, p, b),
      zoom: (f: number) => this.scene.zoomBy(f),
    }
  }

  private resize(): void {
    this.scene.resize(window.innerWidth, window.innerHeight)
  }

  // ---------- screens ----------

  private clearUi(): void {
    this.ui.innerHTML = ''
    this.sheet = null
    this.hud = null
    this.hand.classList.remove('on')
  }

  private showTitle(): void {
    this.phase = 'title'
    this.dailyDay = null
    this.platform.gameplayStop()
    sound.music('menu')
    this.clearUi()
    this.loadLevel(0, false)
    const wrap = el('div', 'title-screen')
    const logo = el('h1', 'logo')
    let i = 0
    for (const word of t('title').split(' ')) {
      const w = el('span', 'word')
      for (const ch of word) {
        const s = el('span', 'tile', ch)
        s.style.setProperty('--i', String(i++))
        w.appendChild(s)
      }
      logo.appendChild(w)
    }
    wrap.appendChild(logo)
    wrap.appendChild(el('p', 'tagline', t('tagline')))
    const firstOpen = LEVELS.findIndex((l) => !this.save.stars[l.id])
    const next = firstOpen < 0 ? LEVELS.length - 1 : firstOpen
    const world = WORLDS[Math.floor(next / PER_WORLD)]
    wrap.appendChild(button('btn big primary', `${icon('play', 28)}<span>${t('level', { n: next + 1 })}</span>`, t('play'), () => this.start(next)))
    wrap.appendChild(el('p', 'world-line', `${getLang() === 'cs' ? world.nameCs : world.nameEn} · ${this.starTotal()} ${icon('star', 16)}`))
    const row = el('div', 'title-row')
    row.appendChild(button('btn', `${icon('house', 22)}<span>${t('levels')}</span>`, t('levels'), () => this.openLevels(Math.floor(next / PER_WORLD))))
    row.appendChild(button('btn', `${icon('shopping-bag', 22)}<span>${t('shop')}</span>`, t('shop'), () => this.openShop('domino')))
    wrap.appendChild(row)
    wrap.appendChild(this.dailyButton())
    const bar = el('div', 'title-bar')
    bar.appendChild(el('div', 'coin-pill', `${icon('coins', 20)}<span>${this.save.coins}</span>`))
    bar.appendChild(button('btn round', icon('settings', 24), t('settings'), () => this.openSettings()))
    this.ui.appendChild(bar)
    this.ui.appendChild(wrap)
  }

  /** Dominoes the player has stood (not the start or the fixed pieces). */
  private used(): number {
    return this.dominoes.length - 1 - (this.level.fixed?.length ?? 0)
  }

  private starTotal(): number {
    return Object.values(this.save.stars).reduce((a, b) => a + b, 0)
  }

  /** Levels won so far (the daily table picks from the twenty before this). */
  private reached(): number {
    const first = LEVELS.findIndex((l) => !this.save.stars[l.id])
    return first < 0 ? LEVELS.length : first
  }

  private today(): number {
    return dayNumber(Date.now() - new Date().getTimezoneOffset() * 60_000)
  }

  /** The daily table on the title screen: locked, ready with the streak, or done for today. */
  private dailyButton(): HTMLElement {
    const day = this.today()
    const i = dailyLevel(day, this.reached())
    const streak = dailyStreak(this.save.daily, day)
    const done = this.save.daily.day === day
    const sub = i === null ? t('dailyLocked') : done ? t('dailyDone') : streak > 0 ? t('streak', { n: streak }) : `+${50 + 10 * Math.min(6, streak)}`
    const b = button(`btn daily${done ? ' done' : ''}`, `${icon(done ? 'check' : 'calendar-days', 22)}<span class="daily-text"><b>${t('daily')}</b><small>${streak > 0 && !done ? `${icon('flame', 14)} ` : ''}${sub}</small></span>`, t('daily'), () => {
      if (i === null) return
      this.dailyDay = done ? null : day
      this.start(i, this.dailyDay)
    })
    b.disabled = i === null
    return b
  }

  /** Swatches for a skin tile in the shop: three little dominoes, or a bell dome. */
  private swatch(kind: 'domino' | 'bell', id: string): string {
    return `<span class="swatch ${kind} sk-${id}">${kind === 'domino' ? '<i></i><i></i><i></i>' : '<i></i>'}</span>`
  }

  /** The shop: domino and bell skins, bought with coins and worn straight away. */
  private openShop(kind: 'domino' | 'bell'): void {
    const sheet = this.openSheet(t('shop'))
    sheet.classList.add('wide')
    const purse = el('div', 'coin-pill shop-purse', `${icon('coins', 20)}<span>${this.save.coins}</span>`)
    const tabs = el('div', 'shop-tabs')
    const grid = el('div', 'shop-grid')
    const draw = (k: 'domino' | 'bell') => {
      tabs.querySelectorAll('button').forEach((b, n) => b.classList.toggle('on', (n === 0) === (k === 'domino')))
      purse.querySelector('span')!.textContent = String(this.save.coins)
      grid.innerHTML = ''
      const list = k === 'domino' ? DOMINO_SKINS : BELL_SKINS
      for (const offer of list) {
        const owned = (this.save.owned[k] as string[]).includes(offer.id)
        const worn = this.save.skin[k] === offer.id
        const name = t(`skin_${offer.id}` as Parameters<typeof t>[0])
        const tag = worn ? `${icon('check', 16)}<span>${t('equipped')}</span>` : owned ? `<span>${t('equip')}</span>` : `${icon('coins', 16)}<span>${offer.price}</span>`
        const tile = button(`shop-tile${worn ? ' worn' : ''}${owned ? '' : ' for-sale'}${!owned && this.save.coins < offer.price ? ' short' : ''}`, `${this.swatch(k, offer.id)}<b>${name}</b><em>${tag}</em>`, name, () => {
          if (owned) {
            this.save.skin = { ...this.save.skin, [k]: offer.id }
          } else {
            const w = k === 'domino' ? buy(this.save, 'domino', offer.id as DominoSkin) : buy(this.save, 'bell', offer.id as BellSkin)
            if (!w) {
              tile.classList.remove('shake')
              void tile.offsetWidth
              tile.classList.add('shake')
              sound.nope()
              return
            }
            Object.assign(this.save, w)
            sound.star()
          }
          store(this.save)
          this.scene.setSkins(this.save.skin.domino, this.save.skin.bell)
          const pill = this.ui.querySelector('.title-bar .coin-pill span')
          if (pill) pill.textContent = String(this.save.coins)
          draw(k)
        })
        grid.appendChild(tile)
      }
    }
    tabs.appendChild(button('world-tab', `${icon('star', 18)}<span>${t('dominoes')}</span>`, t('dominoes'), () => draw('domino')))
    tabs.appendChild(button('world-tab', `${icon('bell', 18)}<span>${t('bells')}</span>`, t('bells'), () => draw('bell')))
    sheet.append(purse, tabs, grid)
    draw(kind)
  }

  /** A level opens once the one before it is won. */
  private isOpen(i: number): boolean {
    return i === 0 || !!this.save.stars[LEVELS[i - 1].id]
  }

  /** The level map: one tab per world, twenty tiles each. */
  private openLevels(w: number): void {
    const sheet = this.openSheet(t('levels'))
    sheet.classList.add('wide')
    const tabs = el('div', 'world-tabs')
    const grid = el('div', 'level-grid')
    const draw = (wi: number) => {
      tabs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === wi))
      grid.innerHTML = ''
      for (let k = 0; k < PER_WORLD; k++) {
        const i = wi * PER_WORLD + k
        if (!LEVELS[i]) break
        const open = this.isOpen(i)
        const got = this.save.stars[LEVELS[i].id] ?? 0
        const b = button(`level-tile${open ? '' : ' locked'}`, `${open ? `<b>${i + 1}</b>` : ''}<span class="mini-stars">${[0, 1, 2].map((s2) => `<i class="${s2 < got ? 'on' : ''}">${icon('star', 12)}</i>`).join('')}</span>${open ? '' : `<em>${icon('lock', 16)}</em>`}`, t('level', { n: i + 1 }), () => {
          if (!open) return
          this.closeSheet()
          this.start(i)
        })
        b.disabled = !open
        grid.appendChild(b)
      }
    }
    WORLDS.forEach((wd, wi) => {
      const done = LEVELS.slice(wi * PER_WORLD, (wi + 1) * PER_WORLD).filter((l) => this.save.stars[l.id]).length
      tabs.appendChild(button('world-tab', `<b>${wi + 1}</b><span>${getLang() === 'cs' ? wd.nameCs : wd.nameEn}</span><small>${done}/${PER_WORLD}</small>`, getLang() === 'cs' ? wd.nameCs : wd.nameEn, () => draw(wi)))
    })
    sheet.append(tabs, grid)
    draw(w)
    tabs.children[w]?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }

  private start(i: number, daily: number | null = null): void {
    this.dailyDay = daily
    // Gameplay starts for the portal at the player's first touch on the table, not when the level loads.
    this.platform.gameplayStop()
    sound.music('play')
    this.clearUi()
    this.loadLevel(i, true)
    this.buildHud()
    this.phase = 'build'
    this.updateHud()
  }

  private loadLevel(i: number, hint: boolean): void {
    this.li = i
    this.level = LEVELS[i]
    this.dominoes = startDominoes(this.level)
    this.strokes = []
    this.result = null
    this.rung.clear()
    const lv = LEVELS[i]
    this.scene.setLevel(this.level, { room: lv.world, table: WORLDS[lv.world - 1]?.table ?? 'oak' })
    this.scene.sync(this.dominoes)
    // The first table teaches itself: a hand traces the solver's row.
    const hintPath = i === 0 ? [{ x: this.level.start.x, z: this.level.start.z }, ...LEVELS[0].solution.filter((_, k) => k % 3 === 2)] : null
    this.level.hint = hintPath ?? undefined
    this.tutorialDone = !hint || !hintPath || !!this.save.stars[this.level.id]
    this.scene.showHint(this.tutorialDone ? null : hintPath)
  }

  private buildHud(): void {
    const top = el('div', 'hud-top')
    top.appendChild(button('btn round', icon('pause', 24), t('paused'), () => this.pause()))
    const mid = el('div', 'hud-mid')
    const label = el('div', 'level-label', this.dailyDay !== null ? t('daily') : t('level', { n: this.level.id }))
    const counter = el('div', 'brick-pill', `<i class="brick"></i><span>0</span>`)
    const starRow = el('div', 'hud-stars')
    mid.append(label, counter, starRow)
    top.appendChild(mid)
    const right = el('div', 'hud-right')
    right.appendChild(button('btn round', icon('undo-2', 24), t('undo'), () => this.undo()))
    right.appendChild(button('btn round', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
    top.appendChild(right)
    const push = button('btn push', `${icon('hand', 30)}<span>${t('push')}</span>`, t('push'), () => this.go())
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) push.appendChild(el('kbd', 'key-cap', t('spaceKey')))
    this.ui.append(top, push)
    this.hud = { counter, stars: starRow, push, label }
  }

  private updateHud(): void {
    if (!this.hud) return
    const used = this.used()
    const left = this.level.bricks - used
    const span = this.hud.counter.querySelector('span')!
    span.textContent = String(left)
    this.hud.counter.classList.toggle('low', left <= 3)
    const s = stars(this.level, used)
    this.hud.stars.innerHTML = [0, 1, 2].map((k) => `<i class="${k < s ? 'on' : ''}">${icon('star', 18)}</i>`).join('')
    const canPush = this.phase === 'build' && used > 0
    this.hud.push.disabled = !canPush
    this.hud.push.classList.toggle('ready', canPush)
  }

  private pause(): void {
    if (this.phase === 'title' || this.phase === 'result' || this.sheet) return
    this.paused = true
    this.platform.gameplayStop()
    const sheet = this.openSheet(t('paused'))
    const list = el('div', 'sheet-buttons')
    list.appendChild(button('btn primary', `${icon('play', 22)}<span>${t('resume')}</span>`, t('resume'), () => this.closeSheet()))
    list.appendChild(button('btn', `${icon('rotate-ccw', 22)}<span>${t('restart')}</span>`, t('restart'), () => {
      this.paused = false
      this.closeSheet()
      this.restart()
    }))
    list.appendChild(button('btn', `${icon('settings', 22)}<span>${t('settings')}</span>`, t('settings'), () => {
      this.paused = false
      this.closeSheet()
      this.paused = true
      this.openSettings()
    }))
    list.appendChild(button('btn', `${icon('house', 22)}<span>${t('menu')}</span>`, t('menu'), () => {
      this.paused = false
      this.showTitle()
    }))
    sheet.appendChild(list)
    // Mouse and keyboard on a computer: the controls a touch screen does not need.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) sheet.appendChild(el('p', 'controls-hint', t('desktopControls')))
  }

  private openSheet(title: string): HTMLElement {
    this.closeSheet()
    const shade = el('div', 'shade')
    const sheet = el('div', 'sheet')
    const head = el('div', 'sheet-head')
    head.appendChild(el('h2', '', title))
    head.appendChild(button('btn round small', icon('x', 20), t('close'), () => this.closeSheet()))
    sheet.appendChild(head)
    shade.appendChild(sheet)
    shade.addEventListener('pointerdown', (e) => {
      if (e.target === shade) this.closeSheet()
    })
    this.ui.appendChild(shade)
    this.sheet = shade
    return sheet
  }

  private closeSheet(): void {
    const wasPaused = this.paused && this.sheet !== null
    this.sheet?.remove()
    this.sheet = null
    this.paused = false
    // Back from a pause into a row that is falling, a replay or a row being built: play resumes.
    if (wasPaused && (this.phase === 'toppling' || this.phase === 'replay' || (this.phase === 'build' && this.used() > 0))) {
      this.platform.gameplayStart()
    }
  }

  private openSettings(): void {
    const wasPaused = this.paused
    const sheet = this.openSheet(t('settings'))
    this.paused = wasPaused || this.phase !== 'title'
    const row = (label: string, ic: string, value: string, onClick: () => void) => {
      const r = el('div', 'setting')
      r.appendChild(el('span', 'setting-label', `${icon(ic, 22)}<span>${label}</span>`))
      r.appendChild(button('btn toggle', value, label, onClick))
      return r
    }
    const render = () => {
      sheet.querySelectorAll('.setting').forEach((n) => n.remove())
      sheet.appendChild(row(t('sound'), this.save.sound ? 'volume-2' : 'volume-x', this.save.sound ? t('on') : t('off'), () => {
        this.save.sound = !this.save.sound
        sound.setSound(this.save.sound && !this.platform.forcedMute())
        store(this.save)
        render()
      }))
      sheet.appendChild(row(t('music'), 'music', this.save.music ? t('on') : t('off'), () => {
        this.save.music = !this.save.music
        sound.setMusic(this.save.music)
        store(this.save)
        render()
      }))
      sheet.appendChild(row(t('language'), 'languages', getLang() === 'cs' ? 'Čeština' : 'English', () => {
        const next: Lang = getLang() === 'cs' ? 'en' : 'cs'
        setLang(next)
        this.save.lang = next
        store(this.save)
        this.closeSheet()
        if (this.phase === 'title') this.showTitle()
        else this.relabelHud()
        this.openSettings()
      }))
    }
    render()
  }

  private relabelHud(): void {
    if (!this.hud) return
    this.hud.label.textContent = t('level', { n: this.level.id })
    this.hud.push.querySelector('span')!.textContent = t('push')
  }

  // ---------- play ----------

  private undo(): void {
    if (this.phase !== 'build' || this.strokes.length === 0) return
    const from = this.strokes.pop()!
    this.dominoes.length = from
    this.scene.sync(this.dominoes)
    this.updateHud()
  }

  private restart(): void {
    if (this.phase === 'title') return
    this.closeResult()
    this.dominoes = startDominoes(this.level)
    this.strokes = []
    this.rung.clear()
    this.scene.reset(this.dominoes)
    this.scene.sync(this.dominoes)
    this.phase = 'build'
    this.updateHud()
  }

  private go(): void {
    if (this.phase !== 'build' || this.used() < 1) return
    sound.unlockAudio()
    this.platform.gameplayStart()
    this.result = topple(this.level, this.dominoes)
    this.scene.play(this.result, this.dominoes, true)
    this.fallClock = 0
    this.rung.clear()
    this.clacks = 0
    this.phase = 'toppling'
    this.tutorialDone = true
    this.scene.showHint(null)
    this.updateHud()
  }

  private finish(): void {
    const r = this.result!
    this.phase = 'result'
    const used = this.used()
    const card = el('div', 'result')
    this.platform.gameplayStop()
    if (r.allRung) {
      const s = stars(this.level, used)
      const before = this.save.stars[this.level.id] ?? 0
      let coins = levelCoins(before, s)
      if (this.dailyDay !== null) {
        const d = winDaily(this.save.daily, this.dailyDay)
        this.save.daily = d.daily
        coins += d.coins
      }
      this.save.stars[this.level.id] = Math.max(before, s)
      this.save.coins += coins
      // A chest the first time a level that ends a group of five is won.
      let chest: Chest | null = null
      if (before === 0 && this.dailyDay === null && !this.save.chests.includes(this.level.id)) {
        chest = chestAt(this.level.id, this.save)
        if (chest) {
          Object.assign(this.save, openChest(this.save, chest))
          this.save.chests.push(this.level.id)
        }
      }
      store(this.save)
      this.sinceAd++
      sound.win()
      this.scene.celebrate()
      if (s === 3 || chest?.world) this.platform.happytime()
      card.classList.add('win')
      card.appendChild(el('div', 'big-stars', [0, 1, 2].map((k) => `<i class="${k < s ? 'on' : ''}" style="--k:${k}">${icon('star', 54)}</i>`).join('')))
      card.appendChild(el('h2', '', t('done')))
      const gain = el('div', 'coin-pill gain', `${icon('coins', 22)}<span>${t('coins', { n: coins })}</span>`)
      card.appendChild(gain)
      if (chest) {
        card.appendChild(this.chestCard(chest))
        sound.star()
      }
      const row = el('div', 'result-buttons')
      row.appendChild(button('btn', icon('film', 24), t('replay'), () => this.replay()))
      row.appendChild(button('btn', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
      if (this.dailyDay !== null) row.appendChild(button('btn primary wide', `${icon('house', 22)}<span>${t('menu')}</span>`, t('menu'), () => this.showTitle()))
      else if (this.li < LEVELS.length - 1) row.appendChild(button('btn primary wide', `<span>${t('next')}</span>${icon('arrow-right', 24)}`, t('next'), () => this.next()))
      else row.appendChild(button('btn primary wide', `${icon('house', 22)}<span>${t('comingSoon')}</span>`, t('menu'), () => this.showTitle()))
      card.appendChild(row)
      // The rewarded ad sits under Next and is smaller: carrying on never needs it.
      if (this.platform.adsEnabled && coins >= 20) {
        const twice = button('btn ad', `${icon('clapperboard', 22)}<span>${t('doubleCoins')} +${coins}</span>`, t('doubleCoins'), async () => {
          twice.disabled = true
          const watched = await this.platform.rewarded({ started: () => sound.setSound(false), ended: () => sound.setSound(this.save.sound && !this.platform.forcedMute()) })
          if (!watched) {
            twice.disabled = false
            return
          }
          this.save.coins += coins
          store(this.save)
          gain.querySelector('span')!.textContent = t('coins', { n: coins * 2 })
          twice.remove()
        })
        card.appendChild(twice)
      }
    } else {
      sound.fail()
      card.classList.add('fail')
      card.appendChild(el('div', 'fail-bell', icon('bell', 52)))
      card.appendChild(el('h2', '', r.fault === 'order' ? t('wrongOrder') : r.fault === 'gong' ? t('gongOnce') : r.fault === 'sync' ? t('syncApart') : r.fault === 'colour' ? t('wrongColour') : t('silent')))
      const row = el('div', 'result-buttons')
      row.appendChild(button('btn', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
      row.appendChild(button('btn primary wide', `${icon('undo-2', 22)}<span>${t('edit')}</span>`, t('edit'), () => this.editAgain()))
      card.appendChild(row)
    }
    this.ui.appendChild(card)
  }

  /** What a chest held: coins and, now and then, a new skin. */
  private chestCard(chest: Chest): HTMLElement {
    const box = el('div', `chest-card${chest.world ? ' world' : ''}`)
    box.appendChild(el('div', 'chest-lid', icon('gift', 40)))
    const inside = el('div', 'chest-inside')
    inside.appendChild(el('b', '', chest.world ? t('worldChest') : t('chest')))
    inside.appendChild(el('span', 'chest-coins', `${icon('coins', 18)}+${chest.coins}`))
    if (chest.domino) inside.appendChild(el('span', 'chest-skin', `${this.swatch('domino', chest.domino)}${t('newSkin')}: ${t(`skin_${chest.domino}` as Parameters<typeof t>[0])}`))
    if (chest.bell) inside.appendChild(el('span', 'chest-skin', `${this.swatch('bell', chest.bell)}${t('newSkin')}: ${t(`skin_${chest.bell}` as Parameters<typeof t>[0])}`))
    box.appendChild(inside)
    return box
  }

  /** On to the next level, with a short portal ad every third win (none on CrazyGames before Full Launch). */
  private async next(): Promise<void> {
    // One tap only: a second tap while the ad loads must not skip a level or start a second break.
    if (this.leaving) return
    this.leaving = true
    this.ui.querySelectorAll<HTMLButtonElement>('.result button').forEach((b) => (b.disabled = true))
    // Poki decides how often an ad may play, so it is offered at every Next; elsewhere every third win.
    if (this.platform.adsEnabled && (this.platform.name === 'poki' || this.sinceAd >= 3)) {
      this.sinceAd = 0
      await this.platform.midgame({ started: () => sound.setSound(false), ended: () => sound.setSound(this.save.sound && !this.platform.forcedMute()) })
    }
    this.leaving = false
    this.start(this.li + 1)
  }

  /** Plays the last fall again with the follow camera and the slow motion, then brings the card back. */
  private replay(): void {
    if (this.phase !== 'result' || !this.result) return
    this.ui.querySelector('.result')?.classList.add('hidden')
    this.scene.reset(this.dominoes)
    this.scene.play(this.result, this.dominoes, true)
    this.fallClock = 0
    this.clacks = 0
    this.rung.clear()
    this.phase = 'replay'
  }

  private closeResult(): void {
    this.ui.querySelector('.result')?.remove()
  }

  private editAgain(): void {
    this.closeResult()
    this.rung.clear()
    this.scene.reset(this.dominoes)
    this.phase = 'build'
    this.updateHud()
  }

  private tick(dt: number): void {
    this.clock += dt
    if ((this.phase === 'toppling' || this.phase === 'replay') && this.result) {
      const near = this.result.rings.some((r) => r.at > this.fallClock - 0.35 && r.at < this.fallClock + 0.12)
      this.fallClock += dt * (near ? 0.35 : 1)
      const ft = this.fallClock
      this.scene.setFallTime(ft)
      // A clack for each domino as it lands (thinned out so a long row does not buzz).
      const landed = this.result.falls.filter((f) => Number.isFinite(f.start) && f.start + FALL_TIME * 0.9 <= ft).length
      while (this.clacks < landed) {
        this.clacks++
        if (this.clacks % 2 === 1 || this.clacks === landed) sound.clack()
      }
      for (const r of this.result.rings) {
        if (r.at <= ft && !this.rung.has(r.bell)) {
          this.rung.add(r.bell)
          this.scene.ring(r.bell)
          sound.bell(0, 1 + r.bell * 0.12)
        }
      }
      if (ft > this.result.end + 1.1) {
        this.scene.release()
        if (this.phase === 'replay') {
          this.phase = 'result'
          this.ui.querySelector('.result')?.classList.remove('hidden')
        } else this.finish()
      }
    }
    this.tutorial()
    this.scene.render(dt)
  }

  /** First table: a hand traces the dotted path, then taps the push button. */
  private tutorial(): void {
    if (this.tutorialDone || this.phase !== 'build' || !this.level.hint || this.sheet) {
      this.hand.classList.remove('on')
      return
    }
    this.hand.classList.add('on')
    if (this.used() > 0) {
      const b = this.hud?.push.getBoundingClientRect()
      if (b) {
        const press = (this.clock * 1.6) % 1
        this.hand.style.transform = `translate(${b.left + b.width * 0.86}px, ${b.top + b.height * 0.62 + (press < 0.3 ? 8 : 0)}px)`
      }
      return
    }
    const path = this.level.hint
    const cycle = 3
    const k = (this.clock % cycle) / (cycle - 0.6)
    const lengths: number[] = []
    let total = 0
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)
      lengths.push(l)
      total += l
    }
    let along = Math.min(1, k) * total
    let p = path[path.length - 1]
    for (let i = 0; i < lengths.length; i++) {
      if (along <= lengths[i]) {
        const f = along / lengths[i]
        p = { x: path[i].x + (path[i + 1].x - path[i].x) * f, z: path[i].z + (path[i + 1].z - path[i].z) * f }
        break
      }
      along -= lengths[i]
    }
    const s = this.scene.toScreen(p)
    this.hand.style.opacity = k > 1 ? '0' : '1'
    this.hand.style.transform = `translate(${s.x}px, ${s.y}px)`
  }

  private bindInput(): void {
    const canvas = this.scene.renderer.domElement
    canvas.style.touchAction = 'none'
    const touches = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const twoFinger = () => {
      const [a, b] = [...touches.values()]
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
    }
    let mid = { x: 0, y: 0, d: 0 }
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.scene.zoomBy(Math.exp(e.deltaY * 0.0012))
    }, { passive: false })
    canvas.addEventListener('pointerdown', (e) => {
      sound.unlockAudio()
      if (this.phase === 'build' && !this.sheet) this.platform.gameplayStart()
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      canvas.setPointerCapture(e.pointerId)
      if (touches.size === 2 || e.button === 2) {
        // A second finger (or the right mouse button) turns the view: drop the row the first finger began.
        if (this.stroke && this.stroke.placed.length) {
          this.dominoes.length = this.strokeStart
          this.scene.sync(this.dominoes)
          this.updateHud()
        }
        this.down = null
        this.stroke = null
        if (touches.size === 2) {
          mid = twoFinger()
          pinch = mid.d
        }
        return
      }
      if (touches.size > 1 || this.phase !== 'build' || this.paused) return
      const p = this.scene.pick(e.clientX, e.clientY)
      if (!p) return
      const anchor = anchorAt(this.dominoes, p)
      if (anchor < 0) {
        this.nope(e.clientX, e.clientY)
        return
      }
      this.down = { x: e.clientX, y: e.clientY, anchor, moved: false }
      this.stroke = new Stroke(this.level, this.dominoes, anchor, this.strokes.length, () => this.level.bricks - this.used())
      this.strokeStart = this.dominoes.length
    })
    canvas.addEventListener('pointermove', (e) => {
      const prev = touches.get(e.pointerId)
      if (prev) touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) {
        const now = twoFinger()
        this.scene.orbit(now.x - mid.x, now.y - mid.y)
        if (pinch > 0 && now.d > 0) this.scene.zoomBy(pinch / now.d)
        pinch = now.d
        mid = now
        return
      }
      if (prev && (e.buttons & 2) !== 0) {
        this.scene.orbit(e.clientX - prev.x, e.clientY - prev.y)
        return
      }
      if (!this.down || !this.stroke) return
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 8) this.down.moved = true
      const p = this.scene.pick(e.clientX, e.clientY)
      if (!p) return
      const before = this.stroke.stopped
      const added = this.stroke.extend(p)
      if (added.length) {
        this.scene.sync(this.dominoes)
        sound.place()
        this.updateHud()
      }
      if (!before && this.stroke.stopped) this.nope(e.clientX, e.clientY)
    })
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (touches.size < 2) pinch = 0
      if (!this.down) return
      const placed = this.stroke?.placed.length ?? 0
      if (placed > 0) this.strokes.push(this.strokeStart)
      else if (!this.down.moved && this.down.anchor === 0 && this.used() > 0) this.go()
      this.down = null
      this.stroke = null
      this.updateHud()
    }
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    window.addEventListener('keydown', (e) => {
      // Space and the arrows never scroll the portal page around the game.
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.key) && !(e.target instanceof HTMLButtonElement)) e.preventDefault()
      if (e.key === 'Escape') {
        if (this.sheet) this.closeSheet()
        else this.pause()
      } else if (this.sheet || this.phase === 'title') return
      else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') this.undo()
      else if (e.key === 'r' || e.key === 'R') this.restart()
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        this.go()
      }
    })
    document.addEventListener('visibilitychange', () => {
      // Hidden page: all sound stops on every screen; a level pauses.
      sound.setHidden(document.hidden)
      if (document.hidden && this.phase !== 'title') this.pause()
    })
    window.addEventListener('pagehide', () => sound.setHidden(true))
    window.addEventListener('pageshow', () => sound.setHidden(document.hidden))
  }

  private strokeStart = 0

  private nope(x: number, y: number): void {
    sound.nope()
    this.marker.style.transform = `translate(${x}px, ${y}px)`
    this.marker.classList.remove('show')
    void this.marker.offsetWidth
    this.marker.classList.add('show')
    if (this.phase === 'build' && this.used() === 0) this.hud?.label.classList.add('nudge')
  }
}
