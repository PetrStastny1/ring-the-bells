// Screens, HUD and input. Owns the game state; the scene only draws it.
import { anchorAt, Stroke, stars, type Domino, type Level, type Vec } from '../game/logic/board.ts'
import { LEVELS, PER_WORLD, WORLDS, solutionDominoes, startDominoes } from '../content/campaign.ts'
import { FALL_TIME, topple, type Topple } from '../game/logic/topple.ts'
import { TableScene } from '../render/scene.ts'
import * as sound from '../audio.ts'
import { detectLang, getLang, setLang, t, type Lang } from '../i18n/i18n.ts'
import { load, store, type Save } from '../save.ts'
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

  constructor(root: HTMLElement) {
    this.save = load()
    setLang(this.save.lang ?? detectLang())
    sound.setSound(this.save.sound)
    this.scene = new TableScene(root)
    root.appendChild(this.ui)
    root.appendChild(this.hand)
    root.appendChild(this.marker)
    this.scene.setLevel(this.level)
    this.scene.sync([this.level.start])
    this.bindInput()
    window.addEventListener('resize', () => this.resize())
    this.resize()
    this.showTitle()
    // ?level=N (captures and tests) opens that level straight away.
    const direct = Number(new URLSearchParams(location.search).get('level'))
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
    // Test hook: drives the game from Playwright without touching the rules.
    ;(window as unknown as { topple: unknown }).topple = {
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
    wrap.appendChild(button('btn', `${icon('house', 22)}<span>${t('levels')}</span>`, t('levels'), () => this.openLevels(Math.floor(next / PER_WORLD))))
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
        const b = button(`level-tile${open ? '' : ' locked'}`, `<b>${i + 1}</b><span class="mini-stars">${[0, 1, 2].map((s2) => `<i class="${s2 < got ? 'on' : ''}">${icon('star', 12)}</i>`).join('')}</span>${open ? '' : `<em>${icon('lock', 16)}</em>`}`, t('level', { n: i + 1 }), () => {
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

  private start(i: number): void {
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
    const label = el('div', 'level-label', t('level', { n: this.level.id }))
    const counter = el('div', 'brick-pill', `<i class="brick"></i><span>0</span>`)
    const starRow = el('div', 'hud-stars')
    mid.append(label, counter, starRow)
    top.appendChild(mid)
    const right = el('div', 'hud-right')
    right.appendChild(button('btn round', icon('undo-2', 24), t('undo'), () => this.undo()))
    right.appendChild(button('btn round', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
    top.appendChild(right)
    const push = button('btn push', `${icon('hand', 30)}<span>${t('push')}</span>`, t('push'), () => this.go())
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
    if (this.phase === 'title' || this.sheet) return
    this.paused = true
    const sheet = this.openSheet(t('paused'))
    const list = el('div', 'sheet-buttons')
    list.appendChild(button('btn primary', `${icon('play', 22)}<span>${t('resume')}</span>`, t('resume'), () => this.closeSheet()))
    list.appendChild(button('btn', `${icon('rotate-ccw', 22)}<span>${t('restart')}</span>`, t('restart'), () => {
      this.closeSheet()
      this.restart()
    }))
    list.appendChild(button('btn', `${icon('settings', 22)}<span>${t('settings')}</span>`, t('settings'), () => {
      this.closeSheet()
      this.paused = true
      this.openSettings()
    }))
    list.appendChild(button('btn', `${icon('house', 22)}<span>${t('menu')}</span>`, t('menu'), () => {
      this.paused = false
      this.showTitle()
    }))
    sheet.appendChild(list)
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
    this.sheet?.remove()
    this.sheet = null
    this.paused = false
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
        sound.setSound(this.save.sound)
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
    if (r.allRung) {
      const s = stars(this.level, used)
      const coins = 10 + s * 5
      const before = this.save.stars[this.level.id] ?? 0
      this.save.stars[this.level.id] = Math.max(before, s)
      this.save.coins += coins
      store(this.save)
      sound.win()
      this.scene.celebrate()
      card.classList.add('win')
      card.appendChild(el('div', 'big-stars', [0, 1, 2].map((k) => `<i class="${k < s ? 'on' : ''}" style="--k:${k}">${icon('star', 54)}</i>`).join('')))
      card.appendChild(el('h2', '', t('done')))
      card.appendChild(el('div', 'coin-pill gain', `${icon('coins', 22)}<span>${t('coins', { n: coins })}</span>`))
      const row = el('div', 'result-buttons')
      row.appendChild(button('btn', icon('film', 24), t('replay'), () => this.replay()))
      row.appendChild(button('btn', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
      if (this.li < LEVELS.length - 1) row.appendChild(button('btn primary wide', `<span>${t('next')}</span>${icon('arrow-right', 24)}`, t('next'), () => this.start(this.li + 1)))
      else row.appendChild(button('btn primary wide', `${icon('house', 22)}<span>${t('comingSoon')}</span>`, t('menu'), () => this.showTitle()))
      card.appendChild(row)
    } else {
      card.classList.add('fail')
      card.appendChild(el('div', 'fail-bell', icon('bell', 52)))
      card.appendChild(el('h2', '', r.fault === 'order' ? t('wrongOrder') : r.fault === 'gong' ? t('gongOnce') : t('silent')))
      const row = el('div', 'result-buttons')
      row.appendChild(button('btn', icon('rotate-ccw', 24), t('restart'), () => this.restart()))
      row.appendChild(button('btn primary wide', `${icon('undo-2', 22)}<span>${t('edit')}</span>`, t('edit'), () => this.editAgain()))
      card.appendChild(row)
    }
    this.ui.appendChild(card)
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
        this.hand.style.transform = `translate(${b.left + b.width * 0.55}px, ${b.top + b.height * 0.45 + (press < 0.3 ? 8 : 0)}px)`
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
      if (document.hidden && this.phase !== 'title') this.pause()
    })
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
