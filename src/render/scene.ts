// The toy town on a table in three.js: oak, daylight, lacquered dominoes, wooden toys that come alive.
// Reads the board and the worked-out fall, never changes them.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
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
  PointLight,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  Shape,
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
import { H, type Bell, type Block, type Domino, type Level, type Vec } from '../game/logic/board.ts'
import { tiltsAt, type Topple } from '../game/logic/topple.ts'

const THICK = 0.16
const WIDE = 0.5
/** Extra table around the play mat, where the rest of the town stands. */
const RIM = 1.9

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

/** Light oak planks with long grain; a matching roughness map. */
function oak(): { map: Texture; rough: Texture } {
  const W = 1024
  const [c, g] = canvas(W, W)
  const [rc, rg] = canvas(W, W)
  const r = rng(11)
  const planks = 4
  const pw = W / planks
  for (let p = 0; p < planks; p++) {
    const tone = 0.9 + r() * 0.16
    g.fillStyle = `rgb(${Math.round(196 * tone)},${Math.round(150 * tone)},${Math.round(104 * tone)})`
    g.fillRect(p * pw, 0, pw, W)
    rg.fillStyle = 'rgb(120,120,120)'
    rg.fillRect(p * pw, 0, pw, W)
    const phase = r() * 100
    for (let i = 0; i < 90; i++) {
      const x0 = p * pw + r() * pw
      const dark = r() < 0.6
      g.strokeStyle = dark ? `rgba(120,78,40,${0.08 + r() * 0.2})` : `rgba(240,206,160,${0.06 + r() * 0.12})`
      g.lineWidth = 0.5 + r() * 2.2
      rg.strokeStyle = dark ? 'rgba(190,190,190,0.25)' : 'rgba(70,70,70,0.2)'
      rg.lineWidth = g.lineWidth
      g.beginPath()
      rg.beginPath()
      for (let y = 0; y <= W; y += 16) {
        const x = x0 + Math.sin(y / 160 + phase + i * 0.27) * 7 + Math.sin(y / 41 + i) * 1.4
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
    g.fillStyle = 'rgba(80,48,20,0.55)'
    g.fillRect(p * pw, 0, 2, W)
  }
  const map = texture(c)
  const rough = texture(rc, false)
  for (const t of [map, rough]) t.wrapS = t.wrapT = RepeatWrapping
  return { map, rough }
}

/** Linen felt for the play mat. */
function felt(): Texture {
  const [c, g] = canvas(512, 512)
  g.fillStyle = '#e9dcc4'
  g.fillRect(0, 0, 512, 512)
  const r = rng(5)
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(120,90,50,0.07)'
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1)
  }
  const t = texture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

/** The room behind the table, painted out of focus: warm wall, a bright window, shelves, a plant, a lamp. */
function backdrop(): Texture {
  const [c, g] = canvas(2048, 768)
  const wall = g.createLinearGradient(0, 0, 0, 768)
  wall.addColorStop(0, '#7d6a5a')
  wall.addColorStop(0.55, '#a48a72')
  wall.addColorStop(1, '#5b4636')
  g.fillStyle = wall
  g.fillRect(0, 0, 2048, 768)
  g.filter = 'blur(26px)'
  const win = g.createLinearGradient(0, 90, 0, 520)
  win.addColorStop(0, '#fff4dc')
  win.addColorStop(1, '#d8e6ee')
  g.fillStyle = win
  g.fillRect(760, 90, 520, 430)
  g.fillStyle = 'rgba(110,84,60,0.85)'
  g.fillRect(1012, 90, 22, 430)
  g.fillRect(760, 296, 520, 18)
  const r = rng(3)
  for (const [x0, y0] of [
    [120, 260],
    [1500, 220],
  ]) {
    g.fillStyle = 'rgba(70,45,28,0.9)'
    g.fillRect(x0, y0, 380, 16)
    g.fillRect(x0, y0 + 170, 380, 16)
    for (let k = 0; k < 2; k++) {
      let x = x0 + 12
      while (x < x0 + 360) {
        const w = 16 + r() * 22
        const h = 70 + r() * 70
        g.fillStyle = ['#a4473b', '#36606f', '#c99a3d', '#5d7a4b', '#e7dcc8', '#7a4a6b'][Math.floor(r() * 6)]
        g.fillRect(x, y0 + k * 170 - h, w, h)
        x += w + 3
      }
    }
  }
  g.fillStyle = 'rgba(60,96,58,0.9)'
  for (let i = 0; i < 14; i++) {
    g.beginPath()
    g.ellipse(640 + Math.sin(i) * 70, 470 - i * 16, 60, 22, i * 0.6, 0, Math.PI * 2)
    g.fill()
  }
  const glow = g.createRadialGradient(1820, 470, 10, 1820, 470, 260)
  glow.addColorStop(0, 'rgba(255,214,150,0.95)')
  glow.addColorStop(1, 'rgba(255,214,150,0)')
  g.fillStyle = glow
  g.fillRect(1500, 160, 640, 620)
  g.filter = 'none'
  const t = texture(c)
  t.wrapS = RepeatWrapping
  return t
}

function bellGeometry(): LatheGeometry {
  const pts = (
    [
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
    ] as [number, number][]
  ).map(([x, y]) => new Vector2(x, y))
  return new LatheGeometry(pts, 40)
}

/** Lacquered domino colours: a rainbow that runs along the row. */
const HUES = ['#e8483b', '#f07a2c', '#f5b52a', '#9cc63b', '#3fae6a', '#2fa3a8', '#3a7bd5', '#6a5acd', '#b65bc7', '#e85a8e']

interface Piece {
  pivot: Group
  body: Mesh
  born: number
}

interface Toy {
  group: Group
  kind: 'bell' | 'lamp' | 'mill'
  /** Scene seconds when it was set off, or -1. */
  on: number
  glow: Mesh
  bell?: Mesh
  blades?: Group
  bulb?: MeshPhysicalMaterial
  light?: PointLight
  metal?: MeshPhysicalMaterial
}

interface Spark {
  mesh: Mesh
  v: Vector3
  spin: Vector3
  life: number
  heavy: boolean
}

export class TableScene {
  readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(40, 1, 0.1, 120)
  private readonly board = new Group()
  private readonly pieces: Piece[] = []
  private readonly toys: Toy[] = []
  private readonly sparks: Spark[] = []
  private readonly lacquer: Material[] = []
  private readonly starter: Material
  private readonly geo = new RoundedBoxGeometry(WIDE, H, THICK, 3, 0.04)
  private readonly ray = new Raycaster()
  private readonly plane = new Plane(new Vector3(0, 1, 0), 0)
  private readonly wood = oak()
  private readonly mat = felt()
  private readonly paint: Record<string, MeshPhysicalMaterial> = {}
  private readonly confettiGeo = new PlaneGeometry(0.1, 0.15)
  private readonly sparkGeo = new SphereGeometry(0.035, 6, 4)
  private level: Level | null = null
  private time = 0
  private fall: { result: Topple; dominoes: readonly Domino[] } | null = null
  private fallTime = 0
  private startRing: Mesh | null = null
  private hintDots: Group | null = null
  private width = 1
  private height = 1
  private yaw = -0.18
  private pitch = 0.95
  private zoom = 1
  private baseDist = 12
  private readonly look = new Vector3(0, 0, 0.3)
  private readonly camPos = new Vector3()
  private readonly camAim = new Vector3()
  private follow = false
  private readonly lowEnd: boolean

  constructor(host: HTMLElement) {
    this.lowEnd = Math.min(window.innerWidth, window.innerHeight) < 700
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.lowEnd ? 2 : 1.75))
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    host.appendChild(this.renderer.domElement)

    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.55
    this.scene.background = new Color('#5b4636')

    // Soft daylight from the window side, a warm fill from the room.
    const sun = new DirectionalLight('#fff1dc', 3.0)
    sun.position.set(-6, 12, -5)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = -8
    sc.right = 8
    sc.top = 8
    sc.bottom = -8
    sc.near = 2
    sc.far = 34
    sun.shadow.radius = 3
    sun.shadow.bias = -0.0003
    sun.shadow.normalBias = 0.015
    this.scene.add(sun, new HemisphereLight('#fff2e0', '#6b4a32', 0.75))
    const fill = new DirectionalLight('#ffc98f', 0.6)
    fill.position.set(8, 5, 9)
    this.scene.add(fill)

    const room = new Mesh(new CylinderGeometry(26, 26, 16, 64, 1, true, Math.PI * 0.5, Math.PI * 1.25), new MeshBasicMaterial({ map: backdrop(), side: BackSide }))
    room.position.y = 3
    room.rotation.y = Math.PI * 0.12
    const floor = new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({ color: '#4a3527', roughness: 0.9 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -5
    this.scene.add(room, floor, this.board)

    for (const h of HUES) this.lacquer.push(new MeshPhysicalMaterial({ color: h, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }))
    this.starter = new MeshPhysicalMaterial({ color: '#fbf6ec', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#ffcf6e', emissiveIntensity: 0.12 })
  }

  private painted(colour: string, rough = 0.5): MeshPhysicalMaterial {
    const key = `${colour}/${rough}`
    this.paint[key] ??= new MeshPhysicalMaterial({ color: colour, roughness: rough, clearcoat: 0.5, clearcoatRoughness: 0.3 })
    return this.paint[key]
  }

  setLevel(level: Level): void {
    this.level = level
    this.fall = null
    this.follow = false
    this.board.clear()
    this.pieces.length = 0
    this.toys.length = 0
    this.hintDots = null
    const { hw, hd } = level
    const tw = hw + RIM
    const td = hd + RIM
    this.wood.map.repeat.set(tw / 3.2, td / 3.2)
    this.wood.rough.repeat.copy(this.wood.map.repeat)
    const top = new Mesh(new RoundedBoxGeometry(tw * 2, 0.5, td * 2, 3, 0.12), new MeshPhysicalMaterial({ map: this.wood.map, roughnessMap: this.wood.rough, roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.25 }))
    top.position.y = -0.25
    top.receiveShadow = true
    this.board.add(top)
    // The play mat: the part of the table where dominoes may stand, edged with a red ribbon.
    this.mat.repeat.set(hw / 2, hd / 2)
    const mat = new Mesh(new RoundedBoxGeometry(hw * 2, 0.03, hd * 2, 2, 0.012), new MeshStandardMaterial({ map: this.mat, color: '#cdb994', roughness: 0.95 }))
    mat.receiveShadow = true
    this.board.add(mat)
    const ribbon = new MeshStandardMaterial({ color: '#b5413a', roughness: 0.7 })
    for (const [w, d, x, z] of [
      [hw * 2, 0.06, 0, -hd],
      [hw * 2, 0.06, 0, hd],
      [0.06, hd * 2, -hw, 0],
      [0.06, hd * 2, hw, 0],
    ]) {
      const b = new Mesh(new BoxGeometry(w, 0.035, d), ribbon)
      b.position.set(x, 0.006, z)
      this.board.add(b)
    }
    this.decorate(level)
    for (const b of level.blocks) this.board.add(b.kind === 'books' ? this.books(b) : this.house(b, b.colour))
    level.bells.forEach((b) => this.toy(b))
    this.startRing = new Mesh(new RingGeometry(0.36, 0.5, 48), new MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }))
    this.startRing.rotation.x = -Math.PI / 2
    this.startRing.position.set(level.start.x, 0.03, level.start.z)
    this.board.add(this.startRing)
    this.frame()
  }

  /** Houses and trees round the mat, the same every time for a level. */
  private decorate(level: Level): void {
    const r = rng(level.id * 97 + 13)
    const { hw, hd } = level
    const colours = ['#d9574a', '#e8b04a', '#5b9bd5', '#7fb069', '#e9e2d0', '#c97b9b']
    const spots: Vec[] = []
    for (let x = -hw - 1; x <= hw + 1; x += 1.25) spots.push({ x, z: -hd - 1.05 })
    for (let z = -hd + 0.4; z <= hd - 0.4; z += 1.35) {
      spots.push({ x: -hw - 1.05, z })
      spots.push({ x: hw + 1.05, z })
    }
    for (let x = -hw - 0.6; x <= hw + 0.6; x += 1.6) spots.push({ x, z: hd + 1.0 })
    for (const s of spots) {
      const g = r() < 0.5 ? this.house({ x: s.x, z: s.z, hw: 0.32 + r() * 0.12, hd: 0.3 + r() * 0.1, h: 0.55 + r() * 0.45, colour: '' }, colours[Math.floor(r() * colours.length)]) : this.tree(s.x, s.z, 0.6 + r() * 0.5)
      g.rotation.y = (r() - 0.5) * 0.5
      this.board.add(g)
    }
  }

  /** A wooden toy house: painted walls, a pitched roof, a door and windows. */
  private house(b: Block, colour: string): Group {
    const g = new Group()
    const wallH = b.h * 0.62
    const body = new Mesh(new RoundedBoxGeometry(b.hw * 2, wallH, b.hd * 2, 2, 0.03), this.painted(colour || '#e9e2d0', 0.45))
    body.position.y = wallH / 2
    const roofShape = new Shape()
    roofShape.moveTo(-b.hw - 0.06, 0)
    roofShape.lineTo(0, b.h * 0.42)
    roofShape.lineTo(b.hw + 0.06, 0)
    roofShape.closePath()
    const roof = new Mesh(new ExtrudeGeometry(roofShape, { depth: b.hd * 2 + 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), this.painted('#8a3b2e', 0.5))
    roof.position.set(0, wallH, -b.hd - 0.05)
    const door = new Mesh(new BoxGeometry(Math.min(0.16, b.hw * 0.5), wallH * 0.5, 0.02), this.painted('#3b2a20', 0.6))
    door.position.set(0, wallH * 0.25, b.hd + 0.005)
    const winMat = this.painted('#fff1c9', 0.3)
    for (const sx of [-1, 1]) {
      const w = new Mesh(new BoxGeometry(0.1, 0.1, 0.02), winMat)
      w.position.set(sx * b.hw * 0.55, wallH * 0.65, b.hd + 0.005)
      g.add(w)
    }
    for (const m of [body, roof]) {
      m.castShadow = true
      m.receiveShadow = true
    }
    g.add(body, roof, door)
    g.position.set(b.x, 0, b.z)
    return g
  }

  private tree(x: number, z: number, s: number): Group {
    const g = new Group()
    const trunk = new Mesh(new CylinderGeometry(0.05 * s, 0.07 * s, 0.4 * s, 10), this.painted('#7a5230', 0.7))
    trunk.position.y = 0.2 * s
    const crown = new Mesh(new SphereGeometry(0.32 * s, 20, 14), this.painted('#5f9e4f', 0.55))
    crown.position.y = 0.62 * s
    crown.scale.y = 1.15
    trunk.castShadow = crown.castShadow = true
    g.add(trunk, crown)
    g.position.set(x, 0, z)
    return g
  }

  private books(b: Block): Group {
    const g = new Group()
    const cover = this.painted(b.colour, 0.55)
    const pages = this.painted('#efe4cc', 0.9)
    const lower = new Mesh(new RoundedBoxGeometry(b.hw * 2, b.h * 0.55, b.hd * 2, 2, 0.03), [pages, cover, cover, cover, pages, pages])
    lower.position.y = b.h * 0.275
    lower.castShadow = true
    g.add(lower)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** The toys the chain sets off. */
  private toy(b: Bell): void {
    const kind = b.kind ?? 'bell'
    const group = new Group()
    group.position.set(b.x, 0, b.z)
    group.scale.setScalar(1.15)
    const glow = new Mesh(new RingGeometry(0.44, 0.58, 48), new MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
    glow.rotation.x = -Math.PI / 2
    glow.position.y = 0.035
    const base = new Mesh(new CylinderGeometry(0.5, 0.54, 0.08, 40), this.painted('#6b4428', 0.5))
    base.position.y = 0.04
    base.castShadow = true
    base.receiveShadow = true
    group.add(glow, base)
    const toy: Toy = { group, kind, on: -1, glow }
    if (kind === 'bell') {
      const woodMat = this.painted('#8a5a34', 0.5)
      for (const sx of [-1, 1]) {
        const post = new Mesh(new BoxGeometry(0.08, 1.15, 0.08), woodMat)
        post.position.set(sx * 0.46, 0.62, 0)
        post.castShadow = true
        group.add(post)
      }
      const bar = new Mesh(new BoxGeometry(1.06, 0.09, 0.09), woodMat)
      bar.position.y = 1.18
      bar.castShadow = true
      const metal = new MeshPhysicalMaterial({ color: '#f0bf55', metalness: 0.9, roughness: 0.18, clearcoat: 0.6, emissive: '#ffb347', emissiveIntensity: 0.05, side: DoubleSide })
      const bell = new Mesh(bellGeometry(), metal)
      bell.scale.setScalar(1.05)
      bell.position.y = 0.42
      bell.castShadow = true
      group.add(bar, bell)
      toy.bell = bell
      toy.metal = metal
    } else if (kind === 'lamp') {
      const iron = this.painted('#2f3b45', 0.4)
      const pole = new Mesh(new CylinderGeometry(0.045, 0.06, 1.5, 14), iron)
      pole.position.y = 0.8
      pole.castShadow = true
      const cap = new Mesh(new ConeGeometry(0.26, 0.2, 24), iron)
      cap.position.y = 1.72
      cap.castShadow = true
      const bulb = new MeshPhysicalMaterial({ color: '#fff6dd', roughness: 0.15, emissive: '#ffcc66', emissiveIntensity: 0.05 })
      const globe = new Mesh(new SphereGeometry(0.17, 24, 16), bulb)
      globe.position.y = 1.55
      const light = new PointLight('#ffc46b', 0, 5, 1.6)
      light.position.y = 1.5
      group.add(pole, cap, globe, light)
      toy.bulb = bulb
      toy.light = light
    } else {
      const tower = new Mesh(new CylinderGeometry(0.22, 0.36, 1.3, 8), this.painted('#efe6d6', 0.5))
      tower.position.y = 0.73
      tower.castShadow = true
      const cap = new Mesh(new ConeGeometry(0.3, 0.38, 8), this.painted('#a8473b', 0.5))
      cap.position.y = 1.57
      cap.castShadow = true
      const blades = new Group()
      blades.position.set(0, 1.3, 0.3)
      const sail = this.painted('#f5efe2', 0.6)
      const arm = this.painted('#7a5230', 0.6)
      for (let k = 0; k < 4; k++) {
        const b2 = new Group()
        b2.rotation.z = (k * Math.PI) / 2
        const rod = new Mesh(new BoxGeometry(0.04, 0.85, 0.03), arm)
        rod.position.y = 0.42
        const cloth = new Mesh(new BoxGeometry(0.2, 0.62, 0.012), sail)
        cloth.position.set(0.1, 0.5, 0)
        rod.castShadow = cloth.castShadow = true
        b2.add(rod, cloth)
        blades.add(b2)
      }
      group.add(tower, cap, blades)
      toy.blades = blades
    }
    this.board.add(group)
    this.toys.push(toy)
  }

  /** The default building view, fitted to the screen. */
  private frame(): void {
    if (!this.level) return
    const { hw, hd } = this.level
    const aspect = this.width / this.height
    this.camera.aspect = aspect
    this.camera.fov = aspect < 1 ? 44 : 36
    const corners = [new Vector3(-hw, 0, -hd), new Vector3(hw, 0, -hd), new Vector3(-hw, 0, hd), new Vector3(hw, 0, hd), new Vector3(-hw, 1.2, -hd), new Vector3(hw, 1.2, -hd)]
    let d = 5
    const top = aspect < 1 ? 0.74 : 0.8
    const bottom = aspect < 1 ? -0.72 : -0.8
    for (let i = 0; i < 260; i++) {
      this.placeOrbit(d, -0.18, 0.95)
      const fits = corners.every((c) => {
        const p = c.clone().project(this.camera)
        return Math.abs(p.x) < 0.96 && p.y < top && p.y > bottom
      })
      if (fits) break
      d += 0.12
    }
    this.baseDist = d
    this.yaw = -0.18
    this.pitch = 0.95
    this.zoom = 1
    this.applyOrbit()
    this.camPos.copy(this.camera.position)
    this.camAim.copy(this.look)
  }

  private placeOrbit(d: number, yaw: number, pitch: number): void {
    this.camera.position.set(this.look.x + Math.sin(yaw) * Math.cos(pitch) * d, this.look.y + Math.sin(pitch) * d, this.look.z + Math.cos(yaw) * Math.cos(pitch) * d)
    this.camera.lookAt(this.look)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
  }

  private applyOrbit(): void {
    this.placeOrbit(this.baseDist * this.zoom, this.yaw, this.pitch)
  }

  /** Two-finger drag or right mouse: turn and tilt the view. */
  orbit(dx: number, dy: number): void {
    if (this.follow) return
    this.yaw -= dx * 0.006
    this.pitch = Math.max(0.42, Math.min(1.35, this.pitch + dy * 0.004))
    this.applyOrbit()
  }

  /** Pinch or wheel: closer or further. */
  zoomBy(f: number): void {
    if (this.follow) return
    this.zoom = Math.max(0.55, Math.min(1.25, this.zoom * f))
    this.applyOrbit()
  }

  resize(w: number, h: number): void {
    this.width = w
    this.height = h
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = `${w}px`
    this.renderer.domElement.style.height = `${h}px`
    this.frame()
  }

  pick(x: number, y: number): Vec | null {
    const v = new Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1)
    this.ray.setFromCamera(v, this.camera)
    const hit = new Vector3()
    if (!this.ray.ray.intersectPlane(this.plane, hit)) return null
    return { x: hit.x, z: hit.z }
  }

  toScreen(p: Vec, y = 0): { x: number; y: number } {
    const v = new Vector3(p.x, y, p.z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
  }

  sync(dominoes: readonly Domino[]): void {
    while (this.pieces.length > dominoes.length) this.board.remove(this.pieces.pop()!.pivot)
    for (let i = this.pieces.length; i < dominoes.length; i++) {
      const body = new Mesh(this.geo, i === 0 ? this.starter : this.lacquer[Math.floor((i - 1) / 2) % this.lacquer.length])
      body.castShadow = true
      body.receiveShadow = true
      body.position.set(0, H / 2, -THICK / 2)
      const pivot = new Group()
      pivot.add(body)
      this.board.add(pivot)
      this.pieces.push({ pivot, body, born: this.time })
    }
    dominoes.forEach((d, i) => this.place(this.pieces[i], d, d.a, 0))
  }

  private place(p: Piece, d: Domino, a: number, tilt: number): void {
    const fx = Math.cos(a)
    const fz = Math.sin(a)
    p.pivot.position.set(d.x + (fx * THICK) / 2, 0.015, d.z + (fz * THICK) / 2)
    p.pivot.rotation.set(tilt, Math.atan2(fx, fz), 0, 'YXZ')
  }

  /** Starts showing a worked-out fall; the app drives its clock with setFallTime. */
  play(result: Topple, dominoes: readonly Domino[], cinematic: boolean): void {
    this.fall = { result, dominoes }
    this.fallTime = 0
    this.follow = cinematic
    this.toys.forEach((t) => (t.on = -1))
    this.camPos.copy(this.camera.position)
    this.camAim.copy(this.look)
  }

  setFallTime(t: number): void {
    this.fallTime = t
  }

  /** Ends the follow shot and returns to the building view. */
  release(): void {
    this.follow = false
    this.applyOrbit()
  }

  reset(dominoes: readonly Domino[]): void {
    this.fall = null
    this.release()
    this.toys.forEach((t) => (t.on = -1))
    dominoes.forEach((d, i) => this.pieces[i] && this.place(this.pieces[i], d, d.a, 0))
  }

  ring(index: number): void {
    const t = this.toys[index]
    if (!t) return
    t.on = this.time
    const at = t.group.position.clone().add(new Vector3(0, t.kind === 'lamp' ? 1.5 : 0.8, 0))
    for (let i = 0; i < 16; i++) this.spark(at, '#ffd27a', false)
  }

  celebrate(): void {
    if (!this.level) return
    for (let i = 0; i < 110; i++) {
      this.spark(new Vector3((Math.random() - 0.5) * this.level.hw * 2.2, 4 + Math.random() * 2.5, (Math.random() - 0.5) * this.level.hd * 2), HUES[i % HUES.length], true)
    }
  }

  private spark(at: Vector3, colour: string, heavy: boolean): void {
    const mesh = new Mesh(heavy ? this.confettiGeo : this.sparkGeo, new MeshBasicMaterial({ color: colour, side: DoubleSide, transparent: true, blending: heavy ? undefined : AdditiveBlending }))
    mesh.position.copy(at)
    this.scene.add(mesh)
    const v = heavy ? new Vector3((Math.random() - 0.5) * 1.2, -0.6 - Math.random(), (Math.random() - 0.5) * 1.2) : new Vector3((Math.random() - 0.5) * 3, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 3)
    this.sparks.push({ mesh, v, spin: new Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8), life: heavy ? 3.4 : 0.8, heavy })
  }

  showHint(path: Vec[] | null): void {
    if (this.hintDots) this.board.remove(this.hintDots)
    this.hintDots = null
    if (!path) return
    const g = new Group()
    const mat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false })
    const dot = new CircleGeometry(0.06, 16)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]
      const b = path[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.26)
      for (let k = 0; k < n; k++) {
        const m = new Mesh(dot, mat)
        m.rotation.x = -Math.PI / 2
        m.position.set(a.x + ((b.x - a.x) * k) / n, 0.035, a.z + ((b.z - a.z) * k) / n)
        g.add(m)
      }
    }
    this.hintDots = g
    this.board.add(g)
  }

  /** The follow shot: low behind the front of the falling row, looking along it. */
  private followShot(dt: number, tilts: number[]): void {
    if (!this.fall) return
    const { result, dominoes } = this.fall
    let sx = 0
    let sz = 0
    let dx = 0
    let dz = 0
    let n = 0
    result.falls.forEach((f, i) => {
      if (!Number.isFinite(f.start) || this.fallTime < f.start) return
      if (tilts[i] > 1.0 && this.fallTime > f.start + 0.6) return
      const w = 1 + f.start
      sx += dominoes[i].x * w
      sz += dominoes[i].z * w
      dx += Math.cos(f.a) * w
      dz += Math.sin(f.a) * w
      n += w
    })
    if (n === 0) return
    const front = new Vector3(sx / n, 0.3, sz / n)
    const dir = new Vector3(dx, 0, dz).normalize()
    const side = new Vector3(-dir.z, 0, dir.x)
    const tall = this.width < this.height
    const want = front.clone().addScaledVector(dir, tall ? -4.4 : -3.4).addScaledVector(side, tall ? 1.3 : 1.6).add(new Vector3(0, tall ? 1.8 : 1.35, 0))
    this.camPos.lerp(want, 1 - Math.exp(-dt * 2.6))
    this.camAim.lerp(front.clone().addScaledVector(dir, 1.6), 1 - Math.exp(-dt * 4))
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camAim)
    this.camera.updateMatrixWorld()
  }

  render(dt: number): void {
    this.time += dt
    const t = this.time
    for (const p of this.pieces) {
      const age = (t - p.born) / 0.16
      p.body.scale.setScalar(age >= 1 ? 1 : 0.6 + (0.4 * Math.sin(Math.min(1, age) * Math.PI * 0.75)) / Math.sin(Math.PI * 0.75))
    }
    if (this.fall) {
      const { result, dominoes } = this.fall
      const tilts = tiltsAt(result, dominoes, this.fallTime)
      result.falls.forEach((f, i) => {
        const piece = this.pieces[i]
        if (piece) this.place(piece, dominoes[i], Number.isFinite(f.start) ? f.a : dominoes[i].a, tilts[i])
      })
      if (this.follow) this.followShot(dt, tilts)
    }
    for (const toy of this.toys) {
      const glowMat = toy.glow.material as MeshBasicMaterial
      if (toy.on < 0) {
        toy.glow.scale.setScalar(1 + 0.06 * Math.sin(t * 3.2 + 1))
        glowMat.opacity = this.fall ? 0.1 : 0.32 + 0.18 * Math.sin(t * 3.2 + 1)
        if (toy.bell) toy.bell.rotation.z = 0
        if (toy.light) toy.light.intensity = 0
        if (toy.bulb) toy.bulb.emissiveIntensity = 0.05
        if (toy.blades) toy.blades.rotation.z += dt * 0.05
        continue
      }
      const age = t - toy.on
      toy.glow.scale.setScalar(1 + Math.min(age, 1.2) * 2.6)
      glowMat.opacity = Math.max(0, 0.8 - age * 0.8)
      if (toy.bell && toy.metal) {
        toy.bell.rotation.z = Math.sin(age * 20) * 0.38 * Math.exp(-age * 1.8)
        toy.metal.emissiveIntensity = 0.2 + 0.8 * Math.exp(-age * 2.5)
      }
      if (toy.light && toy.bulb) {
        const on = Math.min(1, age * 4)
        toy.light.intensity = 3.2 * on
        toy.bulb.emissiveIntensity = 2.4 * on
      }
      if (toy.blades) toy.blades.rotation.z += dt * Math.min(6, 1 + age * 5)
    }
    if (this.startRing) {
      ;(this.startRing.material as MeshBasicMaterial).opacity = this.fall ? 0 : 0.3 + 0.22 * Math.sin(t * 3.2)
      this.startRing.scale.setScalar(1 + 0.08 * Math.sin(t * 3.2))
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      s.life -= dt
      s.v.y -= 9.8 * dt * (s.heavy ? 0.08 : 0.6)
      s.mesh.position.addScaledVector(s.v, dt)
      s.mesh.rotation.x += s.spin.x * dt
      s.mesh.rotation.y += s.spin.y * dt
      ;(s.mesh.material as MeshBasicMaterial).opacity = Math.min(1, s.life * 2)
      if (s.life <= 0 || s.mesh.position.y < 0.03) {
        this.scene.remove(s.mesh)
        ;(s.mesh.material as Material).dispose()
        this.sparks.splice(i, 1)
      }
    }
    this.renderer.render(this.scene, this.camera)
  }
}
