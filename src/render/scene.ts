// A real dining table in a real room (Poly Haven HDRI and oak, CC0): painted wooden dominoes, chrome desk bells,
// books, soft window light and depth of field. Reads the board and the worked-out fall, never changes them.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  BackSide,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  BoxGeometry,
  PlaneGeometry,
  Quaternion,
  QuadraticBezierCurve3,
  TubeGeometry,
  TorusKnotGeometry,
  PMREMGenerator,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  PointLight,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderTarget,
  HalfFloatType,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import type { BellSkin, DominoSkin } from '../game/logic/rewards.ts'
import { EXTRA_START, FRAGILE_CLEAR, H, heightAt, MARBLE_PACE, type Bell, type Deck, type Run, type Block, type Domino, type Gate, type Level, type Vec } from '../game/logic/board.ts'
import { GATE_DELAY, tiltsAt, topple, type Topple } from '../game/logic/topple.ts'
import roomHdr from '../assets/room.hdr?url'
import roomJpg from '../assets/room.jpg?url'
// Every world's room photo and table surface, by file name (rooms/w3.jpg, tables/walnut_diff.jpg ...).
const ROOMS = import.meta.glob('../assets/rooms/*.jpg', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const TABLES = import.meta.glob('../assets/tables/*.jpg', { query: '?url', import: 'default', eager: true }) as Record<string, string>

export interface Theme {
  room: number
  table: string
}

// The default view: from the near long side of the table, turned a touch.
const BASE_YAW = -0.12
const THICK = 0.16
const WIDE = 0.5
/** The table runs this far past the play area on every side. */
const RIM_X = 16
const RIM_Z = 6

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** A soft round shadow for under things that touch the table (the contact the shadow map is too coarse for). */
function blobTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(0,0,0,0.85)')
  grad.addColorStop(0.5, 'rgba(0,0,0,0.35)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

/** Page edges of a book block: fine horizontal lines. */
function pagesTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#ddd0b4'
  g.fillRect(0, 0, 64, 256)
  const r = rng(9)
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = `rgba(110,90,60,${0.05 + r() * 0.12})`
    g.fillRect(0, y, 64, 1)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** A round badge with a number (bell order) or a mark, always facing the camera. */
function badgeTexture(text: string, colour: string): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = colour
  g.beginPath()
  g.arc(64, 64, 56, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 8
  g.strokeStyle = '#ffffff'
  g.stroke()
  g.fillStyle = '#ffffff'
  g.font = '900 64px ui-rounded, system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 64, 68)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** A desk bell's dome. */
function domeGeometry(): LatheGeometry {
  const pts: Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2)
    pts.push(new Vector2(Math.cos(a) * 0.36 + 0.0001, 0.06 + Math.sin(a) * 0.3))
  }
  pts.unshift(new Vector2(0.37, 0.04), new Vector2(0.36, 0.06))
  return new LatheGeometry(pts, 48)
}

/** Painted wooden dominoes: saturated but matte, like the real ones. */
const PAINT = ['#d8402c', '#ec7a26', '#f1bf2e', '#57ad4a', '#2aa198', '#2f7dcc', '#7a4fbf', '#d9558f']

/** Bell metals by skin: colour, the glow when it rings, metalness and roughness. */
const BELL_METAL: Record<BellSkin, { color: string; glow: string; metal: number; rough: number }> = {
  brass: { color: '#e8c47a', glow: '#ffd58a', metal: 1, rough: 0.18 },
  silver: { color: '#e4e7ec', glow: '#eaf4ff', metal: 1, rough: 0.12 },
  copper: { color: '#de8a5c', glow: '#ffb48a', metal: 1, rough: 0.2 },
  rose: { color: '#f2b5a4', glow: '#ffd2c4', metal: 1, rough: 0.16 },
  black: { color: '#2c2c31', glow: '#ffd58a', metal: 0.7, rough: 0.28 },
}

/** White marble with soft grey veins, drawn once. */
function marbleTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#f3f0ea'
  g.fillRect(0, 0, 256, 256)
  const r = rng(7)
  for (let k = 0; k < 14; k++) {
    g.strokeStyle = `rgba(120,118,125,${0.08 + r() * 0.22})`
    g.lineWidth = 0.6 + r() * 2.2
    g.beginPath()
    let x = r() * 256
    let y = -10
    g.moveTo(x, y)
    while (y < 266) {
      x += (r() - 0.5) * 26
      y += 8 + r() * 14
      g.lineTo(x, y)
    }
    g.stroke()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** Red and white diagonal stripes for a barrier arm. */
function stripeTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 32
  const g = c.getContext('2d')!
  g.fillStyle = '#f4efe6'
  g.fillRect(0, 0, 256, 32)
  g.fillStyle = '#d63a2f'
  for (let x = -32; x < 256; x += 64) {
    g.beginPath()
    g.moveTo(x, 32)
    g.lineTo(x + 32, 0)
    g.lineTo(x + 64, 0)
    g.lineTo(x + 32, 32)
    g.fill()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** White glowing border on black (each face of a domino gets its own frame), with a faint glow inside. */
function neonEdgeTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 128, 256)
  g.shadowColor = '#fff'
  g.shadowBlur = 18
  g.strokeStyle = '#fff'
  g.lineWidth = 12
  g.strokeRect(6, 6, 116, 244)
  g.shadowBlur = 0
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.fillRect(20, 20, 88, 216)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** The dominoes' materials for a skin: a row cycles through them three at a time. */
function dominoMaterials(skin: DominoSkin, painted: Material[]): Material[] {
  const lacquer = (color: string, extra: Partial<MeshPhysicalMaterialParameters> = {}) => new MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, ...extra })
  switch (skin) {
    case 'candy':
      return ['#ff9fbd', '#9fd3ff', '#aee8a4', '#ffe48a', '#d4b2ff', '#ffc08f'].map((c) => lacquer(c, { roughness: 0.3 }))
    case 'ebony':
      return ['#1d1a19', '#2b211c'].map((c) => lacquer(c, { roughness: 0.18 }))
    case 'marble': {
      const map = marbleTexture()
      return [lacquer('#ffffff', { map, roughness: 0.14 }), lacquer('#efeae6', { map, roughness: 0.14 })]
    }
    case 'glass':
      return ['#6cc8ff', '#ff8fb0', '#7fe896', '#ffd75c'].map((c) => new MeshPhysicalMaterial({ color: c, transmission: 0.85, thickness: 0.5, attenuationColor: c, attenuationDistance: 0.5, roughness: 0.06, ior: 1.5, clearcoat: 1, specularIntensity: 1 }))
    case 'gold':
      return ['#ffd27a', '#f5c25a'].map((c) => new MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.14, envMapIntensity: 1.6, emissive: '#6b4a10', emissiveIntensity: 0.35 }))
    case 'neon':
    {
      // A dark glossy body with glowing tubes along every edge, so the shape reads on any table.
      const edges = neonEdgeTexture()
      return ['#ff3df2', '#3dfcff', '#a6ff3d', '#ffd23d'].map((c) => new MeshPhysicalMaterial({ color: new Color(c).multiplyScalar(0.12), emissive: c, emissiveMap: edges, emissiveIntensity: 2.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }))
    }
    default:
      return painted
  }
}

interface Piece {
  pivot: Group
  body: Mesh
  blob: Mesh
  born: number
}

interface Toy {
  group: Group
  on: number
  glow: Mesh
  dome: Mesh
  metal: MeshPhysicalMaterial
}

interface Spark {
  mesh: Mesh
  v: Vector3
  life: number
}

export class TableScene {
  readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(34, 1, 0.1, 200)
  private readonly composer: EffectComposer
  private readonly bokeh: BokehPass
  private readonly board = new Group()
  private readonly pieces: Piece[] = []
  private readonly toys: Toy[] = []
  private readonly badges: Mesh[] = []
  /** Marble runs: the marble and its path. */
  private readonly runParts: { marble: Mesh; curve: QuadraticBezierCurve3; lever: Group; time: number }[] = []
  /** Chain colours (blue first start, orange second) for levels with two starts. */
  private readonly chainMats = ['#2f7dcc', '#ec7a26', '#57ad4a'].map((c) => new MeshPhysicalMaterial({ color: c, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 }))
  /** Barriers: the arm that lifts and the switch lever that flips. */
  private readonly gateParts: { lift: Group; lever: Group }[] = []
  private readonly sparks: Spark[] = []
  private readonly paints: Material[] = []
  /** The dominoes' look now: the painted set or a bought skin. */
  private skinMats: Material[] = []
  private bellSkin: BellSkin = 'brass'
  private readonly starter: Material
  private readonly fixedMat: Material
  private readonly geo = new RoundedBoxGeometry(WIDE, H, THICK, 2, 0.025)
  private readonly blobGeo = new PlaneGeometry(1, 1)
  private readonly blobMat: MeshBasicMaterial
  private readonly ray = new Raycaster()
  private readonly plane = new Plane(new Vector3(0, 1, 0), 0)
  private readonly tex = new TextureLoader()
  private readonly cache = new Map<string, Texture>()
  private readonly tableMat: MeshPhysicalMaterial
  private readonly backMat: MeshBasicMaterial
  private theme: Theme = { room: 1, table: 'oak' }
  private readonly pages = pagesTexture()
  private readonly sparkGeo = new SphereGeometry(0.03, 6, 4)
  private level: Level | null = null
  private time = 0
  private fall: { result: Topple; dominoes: readonly Domino[] } | null = null
  private fallTime = 0
  private startRing: Mesh | null = null
  private hintDots: Group | null = null
  private width = 1
  private height = 1
  private yaw = BASE_YAW
  private baseYaw = BASE_YAW
  private backdrop!: Mesh
  private pitch = 0.66
  private zoom = 1
  private baseDist = 14
  private look = new Vector3(0, 0, 0.4)
  private readonly camPos = new Vector3()
  private readonly camAim = new Vector3()
  private follow = false
  private focus = 14

  constructor(host: HTMLElement) {
    const phone = Math.min(window.innerWidth, window.innerHeight) < 700
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 2 : 1.5))
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.9
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    host.appendChild(this.renderer.domElement)

    const tex = this.tex
    this.tableMat = new MeshPhysicalMaterial({ roughness: 0.9, normalScale: new Vector2(0.6, 0.6), clearcoat: 0.25, clearcoatRoughness: 0.35 })

    // The room: the photo behind, its light on everything.
    const bg = tex.load(roomJpg)
    bg.mapping = EquirectangularReflectionMapping
    bg.colorSpace = SRGBColorSpace
    this.scene.background = bg
    // Turned so the garden window is behind the table (the light comes from it, like the sun below).
    this.scene.backgroundRotation.y = 0
    this.scene.environmentRotation.y = 0
    // The photo is soft anyway: a little blur reads as depth of field and hides its pixels.
    this.scene.backgroundBlurriness = 0.06
    // The room behind the table: a softened photo on a wide curved backdrop (three mirrored copies, so no edge
    // shows while the view turns). The HDRI still lights the scene and fills what the backdrop does not cover.
    const R = 42
    const arc = 1.25 * 3
    const tall = (R * 1.25) / (1376 / 614)
    const backdrop = (this.backdrop = new Mesh(new CylinderGeometry(R, R, tall, 96, 1, true, Math.PI - arc / 2, arc), (this.backMat = new MeshBasicMaterial({ side: BackSide, toneMapped: false }))))
    backdrop.position.y = tall / 2 - 13
    this.scene.add(backdrop)
    const pmrem = new PMREMGenerator(this.renderer)
    new HDRLoader().load(roomHdr, (hdr) => {
      hdr.mapping = EquirectangularReflectionMapping
      this.scene.environment = pmrem.fromEquirectangular(hdr).texture
      hdr.dispose()
    })
    this.scene.environmentIntensity = 0.85

    // The window's daylight as one soft sun, for the shadows.
    const sun = new DirectionalLight('#fff4e6', 1.9)
    sun.position.set(-9, 13, -7)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = -12
    sc.right = 12
    sc.top = 12
    sc.bottom = -12
    sc.near = 4
    sc.far = 40
    sun.shadow.radius = 4
    sun.shadow.bias = -0.0002
    sun.shadow.normalBias = 0.012
    this.scene.add(sun, this.board)

    this.blobMat = new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.55, color: '#000000' })
    const rand = rng(21)
    for (const p of PAINT) {
      for (let k = 0; k < 2; k++) {
        // Two slightly different tins of each colour, so a row is not uniform.
        const c = new Color(p).offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.04)
        this.paints.push(new MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.15 }))
      }
    }
    this.skinMats = this.paints
    this.starter = new MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2 })
    // Fixed pieces: dark charcoal lacquer, so they read as not the player's on every table.
    this.fixedMat = new MeshPhysicalMaterial({ color: '#2a2f38', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15 })

    // A multisampled target: the composer otherwise renders without antialiasing and every edge is jagged.
    const size = this.renderer.getDrawingBufferSize(new Vector2())
    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: HalfFloatType, samples: 4 }))
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 14, aperture: 0.0016, maxblur: 0.008 })
    this.composer.addPass(this.bokeh)
    this.composer.addPass(new OutputPass())
  }

  private texture(url: string, srgb: boolean, repeat = true): Texture {
    let t = this.cache.get(url)
    if (!t) {
      t = this.tex.load(url)
      if (srgb) t.colorSpace = SRGBColorSpace
      if (repeat) t.wrapS = t.wrapT = RepeatWrapping
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      this.cache.set(url, t)
    }
    return t
  }

  /** The world's room photo and table surface (files load once and stay cached). */
  private applyTheme(tw: number, td: number): void {
    const room = ROOMS[`../assets/rooms/w${this.theme.room}.jpg`] ?? ROOMS['../assets/rooms/w1.jpg']
    const back = this.texture(room, true)
    back.wrapS = RepeatWrapping
    back.repeat.x = -1
    this.backMat.map = back
    this.backMat.needsUpdate = true
    const name = TABLES[`../assets/tables/${this.theme.table}_diff.jpg`] ? this.theme.table : 'oak'
    const map = this.texture(TABLES[`../assets/tables/${name}_diff.jpg`], true)
    const rough = this.texture(TABLES[`../assets/tables/${name}_rough.jpg`], false)
    const nor = this.texture(TABLES[`../assets/tables/${name}_nor.jpg`], false)
    // About 40 cm of surface per texture repeat (a domino is about 5 cm tall).
    for (const t of [map, rough, nor]) t.repeat.set((tw * 2) / 8, (td * 2) / 8)
    this.tableMat.map = map
    this.tableMat.roughnessMap = rough
    this.tableMat.normalMap = nor
    this.tableMat.needsUpdate = true
  }

  setLevel(level: Level, theme: Theme = this.theme): void {
    this.theme = theme
    this.level = level
    this.fall = null
    this.follow = false
    this.board.clear()
    this.pieces.length = 0
    this.toys.length = 0
    this.badges.length = 0
    this.gateParts.length = 0
    this.runParts.length = 0
    this.hintDots = null
    const { hw, hd } = level
    const tw = hw + RIM_X
    const td = hd + RIM_Z
    this.applyTheme(tw, td)
    const top = new Mesh(new RoundedBoxGeometry(tw * 2, 0.9, td * 2, 4, 0.18), this.tableMat)
    top.position.y = -0.45
    top.receiveShadow = true
    this.board.add(top)
    for (const b of level.blocks) this.board.add(this.decor(b))
    level.bells.forEach((b) => this.bell(b))
    for (const g of level.gates ?? []) this.gate(g)
    for (const r of level.runs ?? []) this.run(r)
    for (const d of level.decks ?? []) this.deck(d)
    this.ribbons(level)
    this.startRing = new Mesh(new RingGeometry(0.34, 0.42, 48), new MeshBasicMaterial({ color: '#fff1cf', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }))
    this.startRing.rotation.x = -Math.PI / 2
    this.startRing.position.set(level.start.x, 0.01, level.start.z)
    this.board.add(this.startRing)
    this.frame()
  }

  private blob(x: number, z: number, w: number, d: number, opacity = 0.55): Mesh {
    const m = new Mesh(this.blobGeo, this.blobMat.clone())
    ;(m.material as MeshBasicMaterial).opacity = opacity
    m.rotation.x = -Math.PI / 2
    m.scale.set(w, d, 1)
    m.position.set(x, 0.004, z)
    return m
  }

  /** An obstacle on the table, drawn as the object its kind names. */
  private decor(b: Block): Group {
    switch (b.kind) {
      case 'mug':
        return this.mug(b)
      case 'vase':
        return this.vase(b)
      case 'bowl':
        return this.bowl(b)
      case 'candle':
        return this.candle(b)
      case 'plant':
        return this.plant(b)
      case 'box':
        return this.box(b)
      case 'glass':
        return this.glass(b)
      default:
        return this.books(b)
    }
  }

  private lathe(points: [number, number][], scale: number, mat: Material): Mesh {
    const m = new Mesh(new LatheGeometry(points.map(([x, y]) => new Vector2(x * scale, y * scale)), 48), mat)
    m.castShadow = true
    m.receiveShadow = true
    return m
  }

  private ceramic(colour: string): MeshPhysicalMaterial {
    return new MeshPhysicalMaterial({ color: colour, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15, side: DoubleSide })
  }

  /** A glazed mug with a handle and a dark drink inside. */
  private mug(b: Block): Group {
    const g = new Group()
    const r = b.hw
    const mat = this.ceramic(b.colour)
    const body = this.lathe([[0, 0], [0.92, 0], [1, 0.06], [1, 1.5], [0.93, 1.5], [0.93, 0.12], [0, 0.12]], r, mat)
    const handle = new Mesh(new TorusGeometry(r * 0.42, r * 0.09, 12, 32, Math.PI), mat)
    handle.position.set(r * 0.98, r * 0.78, 0)
    handle.rotation.z = -Math.PI / 2
    handle.castShadow = true
    const drink = new Mesh(new CircleGeometry(r * 0.9, 40), new MeshPhysicalMaterial({ color: '#3b2314', roughness: 0.15, clearcoat: 1 }))
    drink.rotation.x = -Math.PI / 2
    drink.position.y = r * 1.3
    g.add(this.blob(0, 0, r * 2.6, r * 2.6, 0.55), body, handle, drink)
    g.position.set(b.x, 0, b.z)
    g.rotation.y = (b.x * 7 + b.z * 3) % (Math.PI * 2)
    return g
  }

  /** A tall ceramic vase with a few dried stems. */
  private vase(b: Block): Group {
    const g = new Group()
    const r = b.hw
    const body = this.lathe([[0, 0], [0.7, 0], [0.95, 0.5], [1, 1.1], [0.75, 1.9], [0.42, 2.3], [0.45, 2.5], [0.38, 2.5]], r, this.ceramic(b.colour))
    const stem = new MeshStandardMaterial({ color: '#b39a6e', roughness: 0.8 })
    for (let k = 0; k < 5; k++) {
      const s2 = new Mesh(new CylinderGeometry(0.01, 0.014, r * 2.2, 6), stem)
      s2.position.set(Math.sin(k * 1.3) * r * 0.15, r * 3.2, Math.cos(k * 1.3) * r * 0.15)
      s2.rotation.set(Math.sin(k) * 0.25, 0, Math.cos(k * 2) * 0.25)
      s2.castShadow = true
      g.add(s2)
    }
    g.add(this.blob(0, 0, r * 2.6, r * 2.6, 0.55), body)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** A wide bowl with fruit. */
  private bowl(b: Block): Group {
    const g = new Group()
    const r = b.hw
    const body = this.lathe([[0, 0], [0.45, 0], [0.8, 0.18], [1, 0.5], [0.96, 0.5], [0.76, 0.22], [0, 0.12]], r, this.ceramic(b.colour))
    const fruit = ['#e3b23c', '#c8412f', '#7fa83a', '#e07b2a']
    for (let k = 0; k < 5; k++) {
      const f = new Mesh(new SphereGeometry(r * 0.28, 20, 14), new MeshPhysicalMaterial({ color: fruit[k % fruit.length], roughness: 0.35, clearcoat: 0.6 }))
      const a = k * 1.25
      f.position.set(Math.cos(a) * r * 0.4, r * (k === 4 ? 0.62 : 0.4), Math.sin(a) * r * 0.4)
      f.castShadow = true
      g.add(f)
    }
    g.add(this.blob(0, 0, r * 2.4, r * 2.4, 0.5), body)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** A pillar candle on a brass dish, its flame glowing. */
  private candle(b: Block): Group {
    const g = new Group()
    const r = b.hw * 0.7
    const dish = this.lathe([[0, 0], [1.35, 0], [1.45, 0.08], [1.3, 0.1], [0, 0.06]], r, new MeshPhysicalMaterial({ color: '#cfa65a', metalness: 1, roughness: 0.25 }))
    const wax = new Mesh(new CylinderGeometry(r, r, r * 2.6, 32), new MeshPhysicalMaterial({ color: '#f3ead8', roughness: 0.6, transmission: 0.15, thickness: 0.5 }))
    wax.position.y = r * 1.35
    wax.castShadow = true
    const flame = new Mesh(new SphereGeometry(r * 0.16, 12, 8), new MeshBasicMaterial({ color: '#ffcf73' }))
    flame.scale.y = 2.2
    flame.position.y = r * 2.85
    const light = new PointLight('#ffb35c', 1.2, 4, 2)
    light.position.y = r * 3
    g.add(this.blob(0, 0, r * 3.2, r * 3.2, 0.5), dish, wax, flame, light)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** A small potted plant: terracotta pot, round leaves. */
  private plant(b: Block): Group {
    const g = new Group()
    const r = b.hw
    const pot = this.lathe([[0, 0], [0.72, 0], [1, 1.1], [1.06, 1.1], [1.06, 1.25], [0.95, 1.25], [0.9, 1.15], [0, 1.15]], r, new MeshStandardMaterial({ color: '#b8613e', roughness: 0.85 }))
    const leafMat = new MeshPhysicalMaterial({ color: '#4f8a3c', roughness: 0.45, sheen: 0.4, side: DoubleSide })
    for (let k = 0; k < 9; k++) {
      const leaf = new Mesh(new SphereGeometry(r * 0.42, 14, 10), leafMat)
      const a = k * 2.4
      leaf.scale.set(1, 0.35, 0.6)
      leaf.position.set(Math.cos(a) * r * 0.5, r * (1.5 + (k % 3) * 0.35), Math.sin(a) * r * 0.5)
      leaf.rotation.set(0.4 * Math.sin(k), a, 0.5)
      leaf.castShadow = true
      g.add(leaf)
    }
    g.add(this.blob(0, 0, r * 2.4, r * 2.4, 0.55), pot)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** A wine glass: thin clear stem and bowl, with a faint red ring showing how much room it needs. */
  private glass(b: Block): Group {
    const g = new Group()
    const r = b.hw
    const mat = new MeshPhysicalMaterial({ color: '#eaf6ff', roughness: 0.04, transmission: 0.85, thickness: 0.08, ior: 1.5, transparent: true, opacity: 0.75, side: DoubleSide, clearcoat: 1, specularIntensity: 1, emissive: '#cfe6ff', emissiveIntensity: 0.18 })
    const body = this.lathe([[0, 0], [0.9, 0], [0.9, 0.04], [0.12, 0.08], [0.1, 1.2], [0.5, 1.45], [0.95, 2.0], [1.0, 2.9], [0.97, 2.9], [0.92, 2.05]], r, mat)
    body.castShadow = false
    const wine = this.lathe([[0, 1.62], [0.55, 1.62], [0.8, 1.95], [0.86, 2.2], [0, 2.2]], r, new MeshPhysicalMaterial({ color: '#7a1022', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.85 }))
    const ring = new Mesh(new RingGeometry(r + FRAGILE_CLEAR - 0.06, r + FRAGILE_CLEAR, 64), new MeshBasicMaterial({ color: '#e0523f', transparent: true, opacity: 0.55, depthWrite: false }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.006
    g.add(this.blob(0, 0, r * 2.4, r * 2.4, 0.35), ring, body, wine)
    g.position.set(b.x, 0, b.z)
    return g
  }

  /** A wooden box with a lid. */
  private box(b: Block): Group {
    const g = new Group()
    const mat = new MeshPhysicalMaterial({ color: b.colour, roughness: 0.55, clearcoat: 0.3 })
    const body = new Mesh(new RoundedBoxGeometry(b.hw * 2, b.h * 0.8, b.hd * 2, 2, 0.03), mat)
    body.position.y = b.h * 0.4
    const lid = new Mesh(new RoundedBoxGeometry(b.hw * 2 + 0.06, b.h * 0.2, b.hd * 2 + 0.06, 2, 0.03), mat)
    lid.position.y = b.h * 0.9
    for (const m of [body, lid]) {
      m.castShadow = true
      m.receiveShadow = true
    }
    g.add(this.blob(0, 0, b.hw * 2.4, b.hd * 2.4, 0.5), body, lid)
    g.position.set(b.x, 0, b.z)
    g.rotation.y = -(b.angle ?? 0)
    return g
  }

  /** A pile of two hardback books, cloth covers and cream page edges. */
  private books(b: Block): Group {
    const g = new Group()
    const pages = new MeshStandardMaterial({ map: this.pages, roughness: 0.85 })
    const cover = new MeshPhysicalMaterial({ color: b.colour, roughness: 0.75, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new Color(b.colour).offsetHSL(0, 0, 0.2) })
    const cover2 = new MeshPhysicalMaterial({ color: new Color(b.colour).offsetHSL(0.45, -0.15, 0.08), roughness: 0.75, sheen: 0.6 })
    const h1 = b.h * 0.5
    const lower = new Mesh(new RoundedBoxGeometry(b.hw * 2, h1, b.hd * 2, 2, 0.04), [pages, cover, cover, cover, pages, pages])
    lower.position.y = h1 / 2
    const upper = new Mesh(new RoundedBoxGeometry(b.hw * 1.75, h1 * 0.8, b.hd * 1.8, 2, 0.04), [pages, cover2, cover2, cover2, pages, pages])
    upper.position.y = h1 + (h1 * 0.8) / 2
    upper.rotation.y = 0.12
    for (const m of [lower, upper]) {
      m.castShadow = true
      m.receiveShadow = true
    }
    g.add(this.blob(0, 0, b.hw * 2.4, b.hd * 2.4, 0.5), lower, upper)
    g.position.set(b.x, 0, b.z)
    g.rotation.y = -(b.angle ?? 0)
    return g
  }

  /** A chrome desk bell on a black stand, with a soft halo while it waits. */
  /** A raised wooden track: a lever where the row lands, the marble rolling down to the chute at the far end. */
  private run(r: Run): void {
    const wood = new MeshPhysicalMaterial({ color: '#b9854f', roughness: 0.45, clearcoat: 0.5 })
    const dark = new MeshPhysicalMaterial({ color: '#5a3a22', roughness: 0.4, clearcoat: 0.6 })
    const a = new Vector3(r.in.x, 0.95, r.in.z)
    const b = new Vector3(r.out.x - Math.cos(r.out.a) * 0.15, 0.32, r.out.z - Math.sin(r.out.a) * 0.15)
    const mid = a.clone().lerp(b, 0.5).add(new Vector3(0, 0.25, 0))
    const curve = new QuadraticBezierCurve3(a, mid, b)
    // A wide wooden bed with a dark rail on each side, so the track reads from the building view.
    const track = new Mesh(new TubeGeometry(curve, 64, 0.11, 12), wood)
    track.scale.y = 0.6
    track.castShadow = true
    const side = new Vector3(-Math.sin(Math.atan2(b.z - a.z, b.x - a.x)), 0, Math.cos(Math.atan2(b.z - a.z, b.x - a.x)))
    const rails = [-1, 1].map((k) => {
      const off = side.clone().multiplyScalar(0.11 * k).add(new Vector3(0, 0.07, 0))
      const c = new QuadraticBezierCurve3(a.clone().add(off), mid.clone().add(off), b.clone().add(off))
      const m = new Mesh(new TubeGeometry(c, 64, 0.025, 8), dark)
      m.castShadow = true
      return m
    })
    const legs: Mesh[] = [...rails]
    for (const t of [0.15, 0.5, 0.85]) {
      const p = curve.getPoint(t)
      const leg = new Mesh(new CylinderGeometry(0.04, 0.05, p.y, 10), dark)
      leg.position.set(p.x, p.y / 2, p.z)
      leg.castShadow = true
      legs.push(leg)
    }
    const lever = new Group()
    lever.position.set(r.in.x, 0, r.in.z)
    const pad = new Mesh(new CylinderGeometry(0.36, 0.4, 0.08, 32), dark)
    pad.position.y = 0.04
    const arm = new Group()
    arm.position.y = 0.1
    const stick = new Mesh(new BoxGeometry(0.08, 0.8, 0.08), wood)
    stick.position.y = 0.4
    arm.add(stick)
    arm.rotation.z = 0.35
    lever.add(this.blob(0, 0, 0.95, 0.95, 0.5), pad, arm)
    const marble = new Mesh(new SphereGeometry(0.1, 24, 16), new MeshPhysicalMaterial({ color: '#4fa3e0', transmission: 0.6, thickness: 0.2, roughness: 0.05, clearcoat: 1 }))
    marble.castShadow = true
    marble.position.copy(a).add(new Vector3(0, 0.12, 0))
    this.board.add(track, ...legs, lever, marble)
    this.runParts.push({ marble, curve, lever: arm, time: Math.hypot(r.in.x - r.out.x, r.in.z - r.out.z) * MARBLE_PACE })
  }

  /** A wooden crate the row climbs onto, or the plank ramp up to it. */
  private deck(d: Deck): void {
    const g = new Group()
    g.position.set(d.x, 0, d.z)
    g.rotation.y = -d.angle
    const wood = new MeshPhysicalMaterial({ color: d.ramp ? '#c79a62' : '#a8743f', roughness: 0.55, clearcoat: 0.3 })
    if (d.ramp) {
      const len = Math.hypot(d.hw * 2, d.h)
      const plank = new Mesh(new RoundedBoxGeometry(len, 0.05, d.hd * 2, 2, 0.015), wood)
      plank.position.y = d.h / 2 - 0.02
      plank.rotation.z = Math.atan2(d.h, d.hw * 2)
      plank.castShadow = true
      plank.receiveShadow = true
      g.add(plank)
    } else {
      const box = new Mesh(new RoundedBoxGeometry(d.hw * 2, d.h, d.hd * 2, 2, 0.03), wood)
      box.position.y = d.h / 2 - 0.004
      box.castShadow = true
      box.receiveShadow = true
      // Plank lines on the sides.
      const slat = new MeshPhysicalMaterial({ color: '#7a5028', roughness: 0.6 })
      for (const y of [0.33, 0.66]) {
        const band = new Mesh(new BoxGeometry(d.hw * 2 + 0.012, 0.025, d.hd * 2 + 0.012), slat)
        band.position.y = d.h * y
        g.add(band)
      }
      g.add(box)
    }
    this.board.add(g)
  }

  /** A red and white barrier arm on a post, and the red switch that lifts it. */
  private gate(g: Gate): void {
    const len = Math.hypot(g.x2 - g.x1, g.z2 - g.z1)
    const wood = new MeshPhysicalMaterial({ color: '#3a2417', roughness: 0.35, clearcoat: 1 })
    const red = new MeshPhysicalMaterial({ color: '#d63a2f', roughness: 0.35, clearcoat: 0.8 })
    const post = new Mesh(new CylinderGeometry(0.09, 0.11, 0.78, 20), red)
    post.position.set(g.x1, 0.39, g.z1)
    const cap = new Mesh(new CylinderGeometry(0.07, 0.08, 0.62, 16), wood)
    cap.position.set(g.x2, 0.31, g.z2)
    const yaw = new Group()
    yaw.position.set(g.x1, 0.66, g.z1)
    yaw.rotation.y = -Math.atan2(g.z2 - g.z1, g.x2 - g.x1)
    const lift = new Group()
    yaw.add(lift)
    const arm = new Mesh(new RoundedBoxGeometry(len + 0.16, 0.15, 0.09, 2, 0.03), new MeshPhysicalMaterial({ map: stripeTexture(), roughness: 0.35, clearcoat: 0.8 }))
    arm.position.x = len / 2
    lift.add(arm)
    // The switch: a red plate with a lever, struck like a bell.
    const sw = new Group()
    sw.position.set(g.sx, 0, g.sz)
    sw.scale.setScalar(1.35)
    const plate = new Mesh(new CylinderGeometry(0.4, 0.43, 0.08, 40), red)
    plate.position.y = 0.04
    const lever = new Group()
    lever.position.y = 0.08
    const stick = new Mesh(new CylinderGeometry(0.035, 0.035, 0.5, 12), new MeshPhysicalMaterial({ color: '#e8e2d6', metalness: 0.6, roughness: 0.25 }))
    stick.position.y = 0.25
    const knob = new Mesh(new SphereGeometry(0.09, 20, 12), red)
    knob.position.y = 0.5
    lever.add(stick, knob)
    lever.rotation.z = 0.5
    sw.add(this.blob(0, 0, 1.05, 1.05, 0.5), plate, lever)
    for (const m of [post, cap, arm, plate, stick, knob]) m.castShadow = true
    this.board.add(post, cap, yaw, sw)
    this.gateParts.push({ lift, lever })
  }

  /** A gold ribbon between tied bells, so the pair reads as one. */
  private ribbons(level: Level): void {
    const groups = new Map<number, Bell[]>()
    for (const b of level.bells) if (b.pair !== undefined) groups.set(b.pair, [...(groups.get(b.pair) ?? []), b])
    for (const pair of groups.values()) {
      for (let k = 1; k < pair.length; k++) {
        const a = pair[k - 1]
        const b = pair[k]
        const mid = new Vector3((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2)
        const curve = new QuadraticBezierCurve3(new Vector3(a.x, 0.32, a.z), mid, new Vector3(b.x, 0.32, b.z))
        const ribbon = new Mesh(new TubeGeometry(curve, 48, 0.035, 8), new MeshPhysicalMaterial({ color: '#e0b23c', roughness: 0.3, sheen: 1, sheenColor: '#fff0b0' }))
        ribbon.castShadow = true
        const bow = new Mesh(new TorusKnotGeometry(0.09, 0.03, 48, 8, 2, 3), ribbon.material)
        bow.position.copy(curve.getPoint(0.5)).add(new Vector3(0, 0.05, 0))
        this.board.add(ribbon, bow)
      }
    }
  }

  private bell(b: Bell): void {
    const group = new Group()
    group.position.set(b.x, this.level ? heightAt(this.level, b) : 0, b.z)
    // Bigger than a real desk bell, so it reads from the building view.
    group.scale.setScalar(1.35)
    const glow = new Mesh(new RingGeometry(0.5, 0.56, 64), new MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))
    glow.rotation.x = -Math.PI / 2
    glow.position.y = 0.006
    const stand = new Mesh(new CylinderGeometry(0.42, 0.45, 0.07, 48), new MeshPhysicalMaterial({ color: '#3a2417', roughness: 0.3, clearcoat: 1 }))
    stand.position.y = 0.035
    const m = BELL_METAL[this.bellSkin]
    const metal = new MeshPhysicalMaterial({ color: m.color, metalness: m.metal, roughness: m.rough, emissive: m.glow, emissiveIntensity: 0 })
    const dome = new Mesh(domeGeometry(), metal)
    dome.position.y = 0.05
    const stem = new Mesh(new CylinderGeometry(0.025, 0.025, 0.12, 12), metal)
    stem.position.y = 0.46
    const knob = new Mesh(new SphereGeometry(0.06, 20, 12), metal)
    knob.position.y = 0.53
    knob.scale.y = 0.7
    for (const m of [stand, dome, stem, knob]) m.castShadow = true
    stand.receiveShadow = true
    group.add(this.blob(0, 0, 1.15, 1.15, 0.6), glow, stand, dome, stem, knob)
    // A gong needs two strikes: a second dome on the stand and two dots on the badge.
    if ((b.hits ?? 1) > 1) {
      group.scale.setScalar(1.6)
      dome.scale.set(1, 0.85, 1)
    }
    if (b.colour !== undefined) (stand.material as MeshPhysicalMaterial).color.set(['#2f7dcc', '#ec7a26', '#57ad4a'][b.colour])
    if (b.order !== undefined || (b.hits ?? 1) > 1 || b.pair !== undefined || b.colour !== undefined) {
      const text = b.order !== undefined ? String(b.order) : b.pair !== undefined ? '=' : b.colour !== undefined ? ['●', '▲', '■'][b.colour] : '×2'
      const colour = b.order !== undefined ? '#2f6fd1' : b.pair !== undefined ? '#c48a12' : b.colour !== undefined ? ['#2f7dcc', '#ec7a26', '#57ad4a'][b.colour] : '#c0392b'
      const badge = new Mesh(new PlaneGeometry(0.5, 0.5), new MeshBasicMaterial({ map: badgeTexture(text, colour), transparent: true, depthWrite: false }))
      badge.position.y = 1.05
      badge.renderOrder = 5
      group.add(badge)
      this.badges.push(badge)
    }
    this.board.add(group)
    this.toys.push({ group, on: -1, glow, dome, metal })
  }

  private frame(): void {
    if (!this.level) return
    // Frame what is on the table (start, bells, obstacles) with a margin, not the whole play area. On a tall
    // screen the camera may look along the table's other axis, whichever brings the level closer.
    const L = this.level
    const gs = L.gates ?? []
    const xs = [L.start.x, ...L.bells.map((b) => b.x), ...L.blocks.flatMap((b) => [b.x - b.hw, b.x + b.hw]), ...gs.flatMap((g) => [g.x1, g.x2, g.sx])]
    const zs = [L.start.z, ...L.bells.map((b) => b.z), ...L.blocks.flatMap((b) => [b.z - b.hd, b.z + b.hd]), ...gs.flatMap((g) => [g.z1, g.z2, g.sz])]
    // A phone held upright is short of width, so it frames tighter.
    const pad = this.width < this.height ? 0.55 : 0.7
    const x0 = Math.max(-L.hw, Math.min(...xs) - pad)
    const x1 = Math.min(L.hw, Math.max(...xs) + pad)
    const z0 = Math.max(-L.hd, Math.min(...zs) - pad)
    const z1 = Math.min(L.hd, Math.max(...zs) + pad)
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    const aspect = this.width / this.height
    this.camera.aspect = aspect
    this.camera.fov = aspect < 1 ? 42 : 32
    const corners: Vector3[] = []
    for (const y of [0, 0.7]) for (const x of [x0, x1]) for (const z of [z0, z1]) corners.push(new Vector3(x, y, z))
    const pitch = aspect < 1 ? 1.05 : 0.42
    const top = aspect < 1 ? 0.7 : this.height < 500 ? 0.4 : 0.45
    const bottom = aspect < 1 ? -0.72 : -0.82
    const fit = (yaw: number): number => {
      // Find the distance at which the box fits, then slide the aim so the box sits in the middle of the
      // allowed window (a turned view throws it off centre), and fit again.
      this.look.set(cx, 0, cz)
      // A phone held upright may come closer than a wide screen, so small tables fill it.
      const near = aspect < 1 ? 1.4 : 2.5
      let d = near
      for (let pass = 0; pass < 3; pass++) {
        d = near
        for (let i = 0; i < 400; i++) {
          this.placeOrbit(d, yaw, pitch)
          const fits = corners.every((c) => {
            const p = c.clone().project(this.camera)
            return Math.abs(p.x) < 0.95 && p.y < top && p.y > bottom
          })
          if (fits) break
          d += 0.06
        }
        const ps = corners.map((c) => c.clone().project(this.camera))
        const mx = (Math.min(...ps.map((p) => p.x)) + Math.max(...ps.map((p) => p.x))) / 2
        const my = (Math.min(...ps.map((p) => p.y)) + Math.max(...ps.map((p) => p.y))) / 2 - (top + bottom) / 2
        // Screen right and screen up, laid on the table.
        const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
        const up = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
        const k = d * Math.tan((this.camera.fov * Math.PI) / 360)
        this.look.addScaledVector(right, mx * k * this.camera.aspect).addScaledVector(up, (my * k) / Math.sin(pitch))
      }
      return d
    }
    const side = BASE_YAW + Math.PI / 2
    const dMain = fit(BASE_YAW)
    const dSide = aspect < 1 ? fit(side) : Infinity
    this.baseYaw = dSide < dMain * 0.9 ? side : BASE_YAW
    this.baseDist = fit(this.baseYaw)
    // The room turns with the camera, so the photo always faces the player.
    const turn = this.baseYaw - BASE_YAW
    this.backdrop.rotation.y = turn
    this.scene.environmentRotation.y = turn
    this.yaw = this.baseYaw
    this.pitch = pitch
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
    this.focus = d
  }

  private applyOrbit(): void {
    this.placeOrbit(this.baseDist * this.zoom, this.yaw, this.pitch)
  }

  /** Dev only: turn the room photo and set the view, for picking the best angle. */
  debugView(roomYaw: number, yaw: number, pitch: number, blur: number): void {
    this.scene.backgroundRotation.y = roomYaw
    this.scene.environmentRotation.y = roomYaw
    this.scene.backgroundBlurriness = blur
    this.yaw = yaw
    this.pitch = pitch
    this.applyOrbit()
  }

  orbit(dx: number, dy: number): void {
    if (this.follow) return
    this.yaw = Math.max(this.baseYaw - 0.9, Math.min(this.baseYaw + 0.9, this.yaw - dx * 0.006))
    this.pitch = Math.max(0.3, Math.min(1.32, this.pitch + dy * 0.004))
    this.applyOrbit()
  }

  zoomBy(f: number): void {
    if (this.follow) return
    this.zoom = Math.max(0.45, Math.min(1.25, this.zoom * f))
    this.applyOrbit()
  }

  resize(w: number, h: number): void {
    this.width = w
    this.height = h
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = `${w}px`
    this.renderer.domElement.style.height = `${h}px`
    this.composer.setSize(w, h)
    this.frame()
  }

  pick(x: number, y: number): Vec | null {
    const v = new Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1)
    this.ray.setFromCamera(v, this.camera)
    const hit = new Vector3()
    if (!this.ray.ray.intersectPlane(this.plane, hit)) return null
    // On a deck the finger points at its top, not the table under it.
    for (let k = 0; k < 2 && this.level?.decks; k++) {
      const h = heightAt(this.level, { x: hit.x, z: hit.z })
      if (!this.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -h), hit)) break
    }
    return { x: hit.x, z: hit.z }
  }

  toScreen(p: Vec, y = 0): { x: number; y: number } {
    const v = new Vector3(p.x, y, p.z).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
  }

  /** Dresses the dominoes and bells in the player's skins (pieces already standing change too). */
  setSkins(domino: DominoSkin, bell: BellSkin): void {
    this.skinMats = dominoMaterials(domino, this.paints)
    this.bellSkin = bell
    const m = BELL_METAL[bell]
    for (const toy of this.toys) {
      toy.metal.color.set(m.color)
      toy.metal.emissive.set(m.glow)
      toy.metal.metalness = m.metal
      toy.metal.roughness = m.rough
    }
    this.pieces.forEach((p, i) => {
      if (i > 0 && p.body.material !== this.fixedMat) p.body.material = this.skinMats[Math.floor((i - 1) / 3) % this.skinMats.length]
    })
  }

  /** The chain colour of each domino on a level with two starts (null when no chain reaches it). */
  private chainColours(dominoes: readonly Domino[]): (number | null)[] | null {
    if (!this.level || !dominoes.some((d) => d.stroke === EXTRA_START)) return null
    return topple(this.level, dominoes).falls.map((f) => (Number.isFinite(f.start) ? f.colour : null))
  }

  sync(dominoes: readonly Domino[]): void {
    while (this.pieces.length > dominoes.length) {
      const p = this.pieces.pop()!
      this.board.remove(p.pivot, p.blob)
    }
    for (let i = this.pieces.length; i < dominoes.length; i++) {
      const d = dominoes[i]
      const body = new Mesh(this.geo, i === 0 ? this.starter : d.stroke === -2 ? this.fixedMat : this.skinMats[Math.floor((i - 1) / 3) % this.skinMats.length])
      body.castShadow = true
      body.receiveShadow = true
      const size = d.size ?? 1
      body.scale.setScalar(size)
      body.position.set(0, (H * size) / 2, (-THICK * size) / 2)
      const pivot = new Group()
      pivot.add(body)
      const blob = this.blob(0, 0, 0.62, 0.3, 0.6)
      this.board.add(pivot, blob)
      this.pieces.push({ pivot, body, blob, born: this.time })
    }
    const colours = this.chainColours(dominoes)
    if (colours) {
      this.pieces.forEach((p, i) => {
        const c = colours[i]
        if (dominoes[i]?.stroke === -2) return
        p.body.material = c === null ? this.skinMats[0] : this.chainMats[c]
      })
    }
    dominoes.forEach((d, i) => this.place(this.pieces[i], d, d.a, 0))
  }

  private place(p: Piece, d: Domino, a: number, tilt: number): void {
    const fx = Math.cos(a)
    const fz = Math.sin(a)
    const size = d.size ?? 1
    const y = this.level ? heightAt(this.level, d) : 0
    p.pivot.position.set(d.x + (fx * THICK * size) / 2, y, d.z + (fz * THICK * size) / 2)
    p.pivot.rotation.set(tilt, Math.atan2(fx, fz), 0, 'YXZ')
    // The contact shadow follows the domino as it lies down.
    const s = Math.sin(tilt)
    p.blob.position.set(d.x + fx * ((H * size) / 2) * s, y + 0.004, d.z + fz * ((H * size) / 2) * s)
    p.blob.rotation.set(-Math.PI / 2, 0, -Math.atan2(fz, fx) + Math.PI / 2)
    p.blob.scale.set(0.66 * size, (0.3 + H * s * 0.95) * size, 1)
    ;(p.blob.material as MeshBasicMaterial).opacity = 0.6 - 0.25 * s
  }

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
    const at = t.group.position.clone().add(new Vector3(0, 0.5, 0))
    for (let i = 0; i < 12; i++) this.spark(at)
  }

  celebrate(): void {
    // A real table gets no confetti: every bell glints once more instead.
    for (const t of this.toys) t.on = this.time - 0.05
  }

  private spark(at: Vector3): void {
    const mesh = new Mesh(this.sparkGeo, new MeshBasicMaterial({ color: '#fff0c8', transparent: true, blending: AdditiveBlending }))
    mesh.position.copy(at)
    this.scene.add(mesh)
    this.sparks.push({ mesh, v: new Vector3((Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4), life: 0.6 })
  }

  showHint(path: Vec[] | null): void {
    if (this.hintDots) this.board.remove(this.hintDots)
    this.hintDots = null
    if (!path) return
    const g = new Group()
    const mat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false })
    const dot = new CircleGeometry(0.05, 16)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]
      const b = path[i]
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.24)
      for (let k = 0; k < n; k++) {
        const m = new Mesh(dot, mat)
        m.rotation.x = -Math.PI / 2
        m.position.set(a.x + ((b.x - a.x) * k) / n, 0.008, a.z + ((b.z - a.z) * k) / n)
        g.add(m)
      }
    }
    this.hintDots = g
    this.board.add(g)
  }

  /** The follow shot: low, a little to the side of the falling front, looking along the row. */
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
    const front = new Vector3(sx / n, 0.35, sz / n)
    const dir = new Vector3(dx, 0, dz).normalize()
    const side = new Vector3(-dir.z, 0, dir.x)
    const tall = this.width < this.height
    const want = front.clone().addScaledVector(dir, tall ? -6.2 : -4.6).addScaledVector(side, tall ? 1.8 : 2.2).add(new Vector3(0, tall ? 2.3 : 1.5, 0))
    this.camPos.lerp(want, 1 - Math.exp(-dt * 2.4))
    this.camAim.lerp(front.clone().addScaledVector(dir, 1.4), 1 - Math.exp(-dt * 4))
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camAim)
    this.camera.updateMatrixWorld()
    this.focus = this.camPos.distanceTo(front)
  }

  render(dt: number): void {
    this.time += dt
    const t = this.time
    for (const p of this.pieces) {
      const age = (t - p.born) / 0.14
      p.body.scale.setScalar(age >= 1 ? 1 : 0.7 + 0.3 * Math.min(1, age))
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
        toy.glow.scale.setScalar(1 + 0.05 * Math.sin(t * 3 + 1))
        glowMat.opacity = this.fall ? 0.08 : 0.28 + 0.16 * Math.sin(t * 3 + 1)
        toy.dome.rotation.z = 0
        toy.metal.emissiveIntensity = 0
        continue
      }
      const age = t - toy.on
      toy.glow.scale.setScalar(1 + Math.min(age, 1.4) * 2.2)
      glowMat.opacity = Math.max(0, 0.7 - age * 0.6)
      toy.dome.rotation.z = Math.sin(age * 38) * 0.05 * Math.exp(-age * 3)
      toy.metal.emissiveIntensity = 0.35 * Math.exp(-age * 2.5)
    }
    // Barriers lift (and switches flip) when the chain strikes them; they stay down while building.
    this.gateParts.forEach((g, k) => {
      const open = this.fall ? this.fall.result.gates[k] : Infinity
      const lift = Math.max(0, Math.min(1, (this.fallTime - open) / 0.3))
      g.lift.rotation.z = (lift * lift * (3 - 2 * lift) * Math.PI * 0.45)
      g.lever.rotation.z = this.fallTime >= open - GATE_DELAY ? -0.5 : 0.5
    })
    this.runParts.forEach((r, k) => {
      const start = this.fall ? this.fall.result.runs[k] : Infinity
      const u = Math.max(0, Math.min(1, (this.fallTime - start) / r.time))
      r.marble.position.copy(r.curve.getPoint(u)).add(new Vector3(0, 0.12, 0))
      r.lever.rotation.z = this.fallTime >= start ? -0.35 : 0.35
    })
    // Badges are for building; in the close follow shot they would fill the screen.
    for (const b of this.badges) b.visible = !this.follow
    for (const b of this.badges) b.quaternion.copy(this.camera.quaternion).premultiply(b.parent!.getWorldQuaternion(new Quaternion()).invert())
    if (this.startRing) {
      ;(this.startRing.material as MeshBasicMaterial).opacity = this.fall ? 0 : 0.25 + 0.2 * Math.sin(t * 3.2)
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      s.life -= dt
      s.v.y -= 6 * dt
      s.mesh.position.addScaledVector(s.v, dt)
      ;(s.mesh.material as MeshBasicMaterial).opacity = Math.min(1, s.life * 2.5)
      if (s.life <= 0) {
        this.scene.remove(s.mesh)
        ;(s.mesh.material as Material).dispose()
        this.sparks.splice(i, 1)
      }
    }
    const u = this.bokeh.uniforms as Record<string, { value: number }>
    u.focus.value += (this.focus - u.focus.value) * Math.min(1, dt * 6)
    u.aperture.value += ((this.follow ? 0.0016 : 0.0005) - u.aperture.value) * Math.min(1, dt * 4)
    this.composer.render(dt)
  }
}
