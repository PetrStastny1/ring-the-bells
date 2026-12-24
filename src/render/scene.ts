// The table in three.js: wood, lamp light, ivory dominoes, brass bells, books. Reads the board, never changes it.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { H, type Domino, type Level, type Vec } from '../game/logic/board.ts'
import { FALL_TIME, type Topple } from '../game/logic/topple.ts'

const THICK = 0.16
const WIDE = 0.5

/** A small seeded random so the wood and pips look the same every time. */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function texture(c: HTMLCanvasElement, srgb = true): CanvasTexture {
  const t = new CanvasTexture(c)
  if (srgb) t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Walnut planks: warm base, long wavy grain, a few knots; a matching roughness map. */
function woodTextures(): { map: Texture; rough: Texture } {
  const W = 1024
  const [c, g] = canvas(W, W)
  const [rc, rg] = canvas(W, W)
  const r = rng(7)
  const planks = 5
  const pw = W / planks
  for (let p = 0; p < planks; p++) {
    const tone = 0.82 + r() * 0.22
    const base = `rgb(${Math.round(118 * tone)},${Math.round(74 * tone)},${Math.round(44 * tone)})`
    g.fillStyle = base
    g.fillRect(p * pw, 0, pw, W)
    rg.fillStyle = 'rgb(150,150,150)'
    rg.fillRect(p * pw, 0, pw, W)
    const phase = r() * 100
    for (let i = 0; i < 70; i++) {
      const x0 = p * pw + r() * pw
      const dark = r() < 0.55
      g.strokeStyle = dark ? `rgba(48,26,12,${0.12 + r() * 0.22})` : `rgba(196,140,86,${0.06 + r() * 0.12})`
      g.lineWidth = 0.6 + r() * 2.4
      rg.strokeStyle = dark ? 'rgba(200,200,200,0.25)' : 'rgba(90,90,90,0.2)'
      rg.lineWidth = g.lineWidth
      g.beginPath()
      rg.beginPath()
      for (let y = 0; y <= W; y += 16) {
        const x = x0 + Math.sin(y / 140 + phase + i * 0.3) * 6 + Math.sin(y / 37 + i) * 1.5
        if (y === 0) {
          g.moveTo(x, y)
          rg.moveTo(x, y)
        } else {
          g.lineTo(x, y)
          rg.lineTo(x, y)
        }
      }
      g.stroke()
      rg.stroke()
    }
    // One knot per plank, with grain swirling round it.
    const kx = p * pw + pw * (0.3 + r() * 0.4)
    const ky = r() * W
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = `rgba(52,28,12,${0.35 - k * 0.03})`
      g.lineWidth = 1.5
      g.beginPath()
      g.ellipse(kx, ky, 4 + k * 4, 10 + k * 9, 0, 0, Math.PI * 2)
      g.stroke()
    }
    // Seam between planks.
    g.fillStyle = 'rgba(30,16,8,0.7)'
    g.fillRect(p * pw, 0, 2, W)
  }
  const map = texture(c)
  const rough = texture(rc, false)
  for (const t of [map, rough]) {
    t.wrapS = t.wrapT = RepeatWrapping
  }
  return { map, rough }
}

/** The big face of a domino: ivory, a dividing groove and two numbers of pips. */
function pipTexture(top: number, bottom: number): Texture {
  const [c, g] = canvas(128, 256)
  g.fillStyle = '#f3ecdf'
  g.fillRect(0, 0, 128, 256)
  g.fillStyle = '#2a2420'
  g.fillRect(14, 125, 100, 6)
  const spots: Record<number, [number, number][]> = {
    0: [],
    1: [[0.5, 0.5]],
    2: [
      [0.27, 0.27],
      [0.73, 0.73],
    ],
    3: [
      [0.27, 0.27],
      [0.5, 0.5],
      [0.73, 0.73],
    ],
    4: [
      [0.27, 0.27],
      [0.73, 0.27],
      [0.27, 0.73],
      [0.73, 0.73],
    ],
    5: [
      [0.27, 0.27],
      [0.73, 0.27],
      [0.5, 0.5],
      [0.27, 0.73],
      [0.73, 0.73],
    ],
    6: [
      [0.27, 0.22],
      [0.73, 0.22],
      [0.27, 0.5],
      [0.73, 0.5],
      [0.27, 0.78],
      [0.73, 0.78],
    ],
  }
  const half = (n: number, y0: number) => {
    for (const [sx, sy] of spots[n]) {
      g.beginPath()
      g.arc(sx * 128, y0 + sy * 120, 11, 0, Math.PI * 2)
      g.fill()
    }
  }
  half(top, 4)
  half(bottom, 132)
  return texture(c)
}

/** The bell's outline, turned round its axis: crown, waist, flared lip. */
function bellGeometry(): LatheGeometry {
  const pts: Vector2[] = []
  // From the inside of the lip, round the rim, up the outside to the crown (outward-facing normals).
  const profile: [number, number][] = [
    [0.3, 0.03],
    [0.38, -0.02],
    [0.4, 0.0],
    [0.33, 0.06],
    [0.25, 0.2],
    [0.2, 0.36],
    [0.16, 0.5],
    [0.12, 0.58],
    [0.08, 0.62],
    [0.0, 0.63],
  ]
  for (const [x, y] of profile) pts.push(new Vector2(x, y))
  return new LatheGeometry(pts, 48)
}

interface Piece {
  pivot: Group
  body: Mesh
  born: number
}

interface BellRig {
  group: Group
  bell: Mesh
  mat: MeshStandardMaterial
  rung: number
  wave: Mesh
}

interface Spark {
  mesh: Mesh
  v: Vector3
  spin: Vector3
  life: number
}

export class TableScene {
  readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(38, 1, 0.1, 100)
  private readonly board = new Group()
  private readonly pieces: Piece[] = []
  private readonly bells: BellRig[] = []
  private readonly sparks: Spark[] = []
  private readonly faces: Material[][] = []
  private startMat!: Material[]
  private readonly geo = new RoundedBoxGeometry(WIDE, H, THICK, 3, 0.035)
  private readonly ray = new Raycaster()
  private readonly plane = new Plane(new Vector3(0, 1, 0), 0)
  private level: Level | null = null
  private time = 0
  private fall: { result: Topple; dominoes: readonly Domino[]; t0: number } | null = null
  private startRing!: Mesh
  private readonly tableMats: { top: MeshPhysicalMaterial; edge: MeshStandardMaterial }
  private readonly wood = woodTextures()
  private readonly confettiGeo = new PlaneGeometry(0.09, 0.14)
  private readonly sparkGeo = new SphereGeometry(0.035, 6, 4)
  private hintDots: Group | null = null
  private width = 1
  private height = 1

  constructor(host: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.3
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    host.appendChild(this.renderer.domElement)

    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.7
    this.scene.background = new Color('#2a1b13')
    this.scene.fog = new Fog('#2a1b13', 16, 30)

    // Warm lamp from the upper left, soft sky fill, a cool rim from behind.
    const lamp = new DirectionalLight('#ffd9a8', 3.1)
    lamp.position.set(-5, 11, 4)
    lamp.castShadow = true
    const phone = Math.min(window.innerWidth, window.innerHeight) < 700
    lamp.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048)
    lamp.shadow.camera.left = -7
    lamp.shadow.camera.right = 7
    lamp.shadow.camera.top = 8
    lamp.shadow.camera.bottom = -8
    lamp.shadow.camera.near = 2
    lamp.shadow.camera.far = 30
    lamp.shadow.radius = 4
    lamp.shadow.bias = -0.0004
    lamp.shadow.normalBias = 0.02
    this.scene.add(lamp, new HemisphereLight('#ffe9cf', '#3a2416', 0.9))
    const rim = new DirectionalLight('#9fc4ff', 0.7)
    rim.position.set(4, 5, -9)
    this.scene.add(rim)

    this.tableMats = {
      top: new MeshPhysicalMaterial({ map: this.wood.map, roughnessMap: this.wood.rough, roughness: 0.62, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
      edge: new MeshStandardMaterial({ map: this.wood.map, color: '#8a6a52', roughness: 0.6 }),
    }
    // Floor far below, so the table edge reads as a table.
    const floor = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: '#2b1c14', roughness: 0.95 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -3.2
    floor.receiveShadow = true
    this.scene.add(floor, this.board)

    const ivory = new MeshPhysicalMaterial({ color: '#f1e9da', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.18 })
    const pairs: [number, number][] = [
      [1, 2],
      [3, 5],
      [6, 4],
      [2, 0],
      [5, 5],
      [4, 1],
      [0, 3],
      [6, 2],
    ]
    for (const [a, b] of pairs) {
      const face = new MeshPhysicalMaterial({ map: pipTexture(a, b), roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18 })
      this.faces.push([ivory, ivory, ivory, ivory, face, face])
    }
    const brass = new MeshPhysicalMaterial({ color: '#d9a646', metalness: 1, roughness: 0.25, clearcoat: 0.4 })
    const startFace = new MeshPhysicalMaterial({ map: pipTexture(6, 6), color: '#ffd77a', roughness: 0.3, clearcoat: 0.7 })
    this.startMat = [brass, brass, brass, brass, startFace, startFace]
  }

  /** Builds the table, bells and books for a level. */
  setLevel(level: Level): void {
    this.level = level
    this.fall = null
    this.board.clear()
    this.pieces.length = 0
    this.bells.length = 0
    this.hintDots = null
    const { hw, hd } = level
    this.wood.map.repeat.set(hw / 4, hd / 4)
    this.wood.rough.repeat.copy(this.wood.map.repeat)
    const top = new Mesh(new BoxGeometry(hw * 2, 0.4, hd * 2), [this.tableMats.edge, this.tableMats.edge, this.tableMats.top, this.tableMats.edge, this.tableMats.edge, this.tableMats.edge])
    top.position.y = -0.2
    top.receiveShadow = true
    this.board.add(top)
    const legMat = new MeshStandardMaterial({ color: '#4a2f1f', roughness: 0.7 })
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const leg = new Mesh(new BoxGeometry(0.45, 3, 0.45), legMat)
      leg.position.set(sx * (hw - 0.4), -1.7, sz * (hd - 0.4))
      leg.castShadow = true
      this.board.add(leg)
    }
    for (const b of level.blocks) this.board.add(this.book(b.x, b.z, b.hw, b.hd, b.h, b.colour))
    const bellGeo = bellGeometry()
    level.bells.forEach((b) => {
      const group = new Group()
      group.position.set(b.x, 0, b.z)
      const mat = new MeshPhysicalMaterial({ color: '#f0bf55', metalness: 0.85, roughness: 0.2, clearcoat: 0.6, emissive: '#ffb347', emissiveIntensity: 0.08, side: DoubleSide })
      const bell = new Mesh(bellGeo, mat)
      bell.scale.setScalar(1.15)
      bell.position.y = 0.12
      bell.castShadow = true
      // A little wooden gallows the bell hangs from, so it reads as a bell from above.
      const woodMat = new MeshStandardMaterial({ color: '#6b4428', roughness: 0.55 })
      for (const sx of [-1, 1]) {
        const post = new Mesh(new BoxGeometry(0.07, 1.0, 0.07), woodMat)
        post.position.set(sx * 0.52, 0.5, 0)
        post.castShadow = true
        group.add(post)
      }
      const bar = new Mesh(new BoxGeometry(1.16, 0.08, 0.08), woodMat)
      bar.position.y = 0.98
      bar.castShadow = true
      group.add(bar)
      const base = new Mesh(new CircleGeometry(0.6, 40), new MeshStandardMaterial({ color: '#7a5233', roughness: 0.5 }))
      base.rotation.x = -Math.PI / 2
      base.position.y = 0.005
      base.receiveShadow = true
      const knob = new Mesh(new SphereGeometry(0.07, 16, 10), mat)
      knob.position.y = 0.86
      const wave = new Mesh(new RingGeometry(0.44, 0.56, 48), new MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
      wave.rotation.x = -Math.PI / 2
      wave.position.y = 0.02
      group.add(base, bell, knob, wave)
      this.board.add(group)
      this.bells.push({ group, bell, mat, rung: -1, wave })
    })
    // The glow under the starting domino.
    this.startRing = new Mesh(new RingGeometry(0.34, 0.52, 48), new MeshBasicMaterial({ color: '#ffcf6e', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }))
    this.startRing.rotation.x = -Math.PI / 2
    this.startRing.position.set(level.start.x, 0.012, level.start.z)
    this.board.add(this.startRing)
    this.frame()
  }

  private book(x: number, z: number, hw: number, hd: number, h: number, colour: string): Group {
    const g = new Group()
    const [pc, pg] = canvas(64, 64)
    pg.fillStyle = '#efe4cc'
    pg.fillRect(0, 0, 64, 64)
    for (let y = 0; y < 64; y += 3) {
      pg.fillStyle = 'rgba(120,100,70,0.18)'
      pg.fillRect(0, y, 64, 1)
    }
    const pages = new MeshStandardMaterial({ map: texture(pc), roughness: 0.9 })
    const cover = new MeshPhysicalMaterial({ color: colour, roughness: 0.55, clearcoat: 0.2, sheen: 0.4 })
    // Two books, the top one a little smaller and turned, so the pile looks real.
    const lower = new Mesh(new RoundedBoxGeometry(hw * 2, h * 0.55, hd * 2, 2, 0.03), [pages, cover, cover, cover, pages, pages])
    lower.position.y = h * 0.275
    const upper = new Mesh(new RoundedBoxGeometry(hw * 1.8, h * 0.45, hd * 1.75, 2, 0.03), [pages, new MeshPhysicalMaterial({ color: new Color(colour).offsetHSL(0.08, -0.1, 0.12), roughness: 0.55 }), cover, cover, pages, pages])
    upper.position.y = h * 0.55 + h * 0.225
    upper.rotation.y = 0.07
    for (const m of [lower, upper]) {
      m.castShadow = true
      m.receiveShadow = true
    }
    g.add(lower, upper)
    g.position.set(x, 0, z)
    return g
  }

  /** Fits the table into the screen, leaving room for the HUD above and below. */
  private frame(): void {
    if (!this.level) return
    const { hw, hd } = this.level
    const aspect = this.width / this.height
    this.camera.aspect = aspect
    this.camera.fov = aspect < 1 ? 42 : 36
    const corners = [
      new Vector3(-hw, 0, -hd),
      new Vector3(hw, 0, -hd),
      new Vector3(-hw, 0, hd),
      new Vector3(hw, 0, hd),
      new Vector3(-hw, 0.9, -hd),
      new Vector3(hw, 0.9, -hd),
    ]
    const look = new Vector3(0, 0, 0.35)
    const dir = new Vector3(0, 1, 0.78).normalize()
    let d = 6
    const top = aspect < 1 ? 0.78 : 0.82
    const bottom = aspect < 1 ? -0.74 : -0.84
    for (let i = 0; i < 200; i++) {
      this.camera.position.copy(look).addScaledVector(dir, d)
      this.camera.lookAt(look)
      this.camera.updateProjectionMatrix()
      this.camera.updateMatrixWorld()
      const fits = corners.every((c) => {
        const p = c.clone().project(this.camera)
        return Math.abs(p.x) < 0.93 && p.y < top && p.y > bottom
      })
      if (fits) break
      d += 0.15
    }
  }

  resize(w: number, h: number): void {
    this.width = w
    this.height = h
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = `${w}px`
    this.renderer.domElement.style.height = `${h}px`
    this.frame()
  }

  /** The table point under a screen point, or null off the table plane. */
  pick(x: number, y: number): Vec | null {
    const v = new Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1)
    this.ray.setFromCamera(v, this.camera)
    const hit = new Vector3()
    if (!this.ray.ray.intersectPlane(this.plane, hit)) return null
    return { x: hit.x, z: hit.z }
  }

  /** A table point on screen in CSS pixels. */
  toScreen(p: Vec, y = 0): { x: number; y: number } {
    const v = new Vector3(p.x, y, p.z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
  }

  /** Brings the meshes in line with the board's dominoes (new ones pop in, removed ones go). */
  sync(dominoes: readonly Domino[]): void {
    while (this.pieces.length > dominoes.length) {
      const p = this.pieces.pop()!
      this.board.remove(p.pivot)
    }
    for (let i = this.pieces.length; i < dominoes.length; i++) {
      const body = new Mesh(this.geo, i === 0 ? this.startMat : this.faces[(i * 5 + 3) % this.faces.length])
      body.castShadow = true
      body.receiveShadow = true
      body.position.set(0, H / 2, -THICK / 2)
      const pivot = new Group()
      pivot.add(body)
      this.board.add(pivot)
      this.pieces.push({ pivot, body, born: this.time })
    }
    this.standAll(dominoes)
  }

  private standAll(dominoes: readonly Domino[]): void {
    dominoes.forEach((d, i) => this.place(this.pieces[i], d, d.a, 0))
  }

  private place(p: Piece, d: Domino, a: number, tilt: number): void {
    // The pivot sits on the front bottom edge (in the direction of the fall).
    const fx = Math.cos(a)
    const fz = Math.sin(a)
    p.pivot.position.set(d.x + (fx * THICK) / 2, 0, d.z + (fz * THICK) / 2)
    p.pivot.rotation.set(tilt, Math.atan2(fx, fz), 0, 'YXZ')
  }

  /** Plays a worked-out fall from now on. */
  play(result: Topple, dominoes: readonly Domino[]): void {
    this.fall = { result, dominoes, t0: this.time }
  }

  /** Stands every domino back up (after a failed run). */
  reset(dominoes: readonly Domino[]): void {
    this.fall = null
    this.bells.forEach((b) => {
      b.rung = -1
      b.mat.emissiveIntensity = 0
    })
    this.standAll(dominoes)
  }

  /** Effects when a bell is struck: swing, glow, a ring on the table and a burst of brass sparks. */
  ring(index: number): void {
    const b = this.bells[index]
    if (!b) return
    b.rung = this.time
    for (let i = 0; i < 14; i++) this.spark(b.group.position.clone().add(new Vector3(0, 0.5, 0)), '#ffd27a', true)
  }

  celebrate(): void {
    if (!this.level) return
    const colours = ['#f4c95d', '#e86a5b', '#5bc0be', '#f1e9da', '#8fd16a']
    for (let i = 0; i < 90; i++) {
      const c = colours[i % colours.length]
      this.spark(new Vector3((Math.random() - 0.5) * this.level.hw * 1.6, 3 + Math.random() * 2, (Math.random() - 0.5) * this.level.hd * 1.4), c, false)
    }
  }

  private spark(at: Vector3, colour: string, small: boolean): void {
    const mesh = new Mesh(small ? this.sparkGeo : this.confettiGeo, new MeshBasicMaterial({ color: colour, side: DoubleSide, transparent: true, blending: small ? AdditiveBlending : undefined }))
    mesh.position.copy(at)
    this.scene.add(mesh)
    const v = small ? new Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3) : new Vector3((Math.random() - 0.5) * 1.2, -0.5 - Math.random(), (Math.random() - 0.5) * 1.2)
    this.sparks.push({ mesh, v, spin: new Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8), life: small ? 0.8 : 3.2 })
  }

  /** Dotted line of the tutorial path, or none. */
  showHint(path: Vec[] | null): void {
    if (this.hintDots) this.board.remove(this.hintDots)
    this.hintDots = null
    if (!path) return
    const g = new Group()
    const mat = new MeshBasicMaterial({ color: '#ffe3a3', transparent: true, opacity: 0.55, depthWrite: false })
    const dot = new CircleGeometry(0.06, 16)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]
      const b = path[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.28)
      for (let k = 0; k < n; k++) {
        const m = new Mesh(dot, mat)
        m.rotation.x = -Math.PI / 2
        m.position.set(a.x + ((b.x - a.x) * k) / n, 0.01, a.z + ((b.z - a.z) * k) / n)
        g.add(m)
      }
    }
    this.hintDots = g
    this.board.add(g)
  }

  /** Advances animation by dt seconds and draws. */
  render(dt: number): void {
    this.time += dt
    const t = this.time
    // New dominoes pop in with a small overshoot.
    for (const p of this.pieces) {
      const age = (t - p.born) / 0.16
      const s = age >= 1 ? 1 : 0.6 + 0.4 * Math.sin(Math.min(1, age) * Math.PI * 0.75) / Math.sin(Math.PI * 0.75)
      p.body.scale.setScalar(s)
    }
    if (this.fall) {
      const { result, dominoes, t0 } = this.fall
      const ft = t - t0
      result.falls.forEach((f, i) => {
        const piece = this.pieces[i]
        if (!piece) return
        if (!Number.isFinite(f.start) || ft < f.start) {
          this.place(piece, dominoes[i], dominoes[i].a, 0)
          return
        }
        const k = Math.min(1, (ft - f.start) / FALL_TIME)
        // Accelerates as it tips (gravity), a tiny settle at the end.
        const e = k * k * (1.6 - 0.6 * k)
        this.place(piece, dominoes[i], f.a, f.tilt * Math.min(1, e))
      })
    }
    this.bells.forEach((b) => {
      if (b.rung < 0) {
        b.bell.rotation.z = 0
        // Waiting bells breathe a soft gold ring: the targets read at a glance.
        b.wave.scale.setScalar(1 + 0.06 * Math.sin(t * 3.2 + 1))
        ;(b.wave.material as MeshBasicMaterial).opacity = this.fall ? 0.12 : 0.3 + 0.18 * Math.sin(t * 3.2 + 1)
        return
      }
      const age = t - b.rung
      b.bell.rotation.z = Math.sin(age * 22) * 0.35 * Math.exp(-age * 2.2)
      b.mat.emissiveIntensity = 0.25 + 0.9 * Math.exp(-age * 3)
      b.wave.scale.setScalar(1 + age * 3.2)
      ;(b.wave.material as MeshBasicMaterial).opacity = Math.max(0, 0.8 - age * 0.9)
    })
    if (this.startRing) {
      const playing = this.fall !== null
      ;(this.startRing.material as MeshBasicMaterial).opacity = playing ? 0 : 0.28 + 0.22 * Math.sin(t * 3.2)
      this.startRing.scale.setScalar(1 + 0.08 * Math.sin(t * 3.2))
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      s.life -= dt
      s.v.y -= 9.8 * dt * (s.mesh.geometry === this.sparkGeo ? 0.6 : 0.08)
      s.mesh.position.addScaledVector(s.v, dt)
      s.mesh.rotation.x += s.spin.x * dt
      s.mesh.rotation.y += s.spin.y * dt
      ;(s.mesh.material as MeshBasicMaterial).opacity = Math.min(1, s.life * 2)
      if (s.life <= 0 || s.mesh.position.y < 0.02) {
        this.scene.remove(s.mesh)
        ;(s.mesh.material as Material).dispose()
        this.sparks.splice(i, 1)
      }
    }
    this.renderer.render(this.scene, this.camera)
  }
}
