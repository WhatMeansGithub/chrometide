import { tidalCarving } from "./tidal-carving"
// The world as plain data. Everything the picture shows is in one of these objects, so a world can
// be saved, shared as a link, undone, randomized and animated by changing numbers.

import { SHAPE_BY_ID, SHAPES } from "./shapes"

export type Vec3 = [number, number, number]

const BUILT_IN_KINDS = ["sphere", "box", "pyramid", "cylinder", "cone", "torus", "disc", "stone", "blob", "tree", "pine", "crag", "model", "text", "plane"] as const
// the shapes in src/engine/shapes come after the built-in kinds, so the built-in numbers never move
export type Kind = (typeof BUILT_IN_KINDS)[number] | (string & {})
// "light" is not drawn as a shape: it is a lamp the ray tracer lights the world with (see Light below)
export const KINDS: readonly Kind[] = [...BUILT_IN_KINDS, ...SHAPES.map((s) => s.id), "cutout", "light"]
export const KIND_LABEL: Record<Kind, string> = {
  cutout: "PNG cutout", light: "Light", sphere: "Sphere", box: "Box", pyramid: "Pyramid", cylinder: "Cylinder", cone: "Cone", torus: "Ring",
  plane: "Plane", disc: "Disc", stone: "Stone", blob: "Blob", tree: "Tree", pine: "Pine", crag: "Floating rock", model: "Imported model", text: "Lettering",
  ...Object.fromEntries(SHAPES.map((s) => [s.id, s.label])),
}
export const ROLES = ["solid", "cut", "keep"] as const
export type Role = (typeof ROLES)[number]
export const TEXTURES = ["none", "stone", "marble", "wood", "checker", "stripes", "dots", "clouded", "picture",
  "granite", "strata", "cracks", "ripples", "bricks", "tiles", "rust", "swirl", "camouflage", "gradient", "flecks", "weave", "plasma", "spots", "contours", "dunes"] as const
export type Texture = (typeof TEXTURES)[number]

export interface Material {
  name: string
  color: string; color2: string
  texture: Texture; texScale: number
  diffuse: number; reflect: number; metal: number; shine: number; gloss: number
  clear: number; ior: number; bump: number; glow: number
  /** a second pattern laid over the first */
  layer?: Texture; layerColor?: string; layerMix?: number
  /** 0 solid; above 0 the shape is made of cloud */
  cloud?: number
}
export interface Thing {
  id: string; name: string; kind: Kind
  pos: Vec3; size: Vec3; rot: Vec3 // rot in degrees: turn, tilt, roll
  round: number; role: Role; group: number
  mat: Material; hidden?: boolean
  bob?: number; spin?: number // used by loops
  text?: TextSpec
  eq?: number // a meter bar: its height follows this band of the music, 0 (lowest) to 15
  light?: Light // only for kind "light"
  parent?: string // the id of a thing this one is anchored to: it follows that thing when it is moved
  beam?: number // for glowing things: 0 lights all around, above 0 is a spotlight this many degrees wide, pointing down its own axis
}
/** A light, after the four kinds Bryce had. It shines down its own axis (the thing's -Y), like a spotlight beam. */
export const LIGHT_TYPES = ["radial", "spot", "parallel", "area"] as const
export type LightType = (typeof LIGHT_TYPES)[number]
export const LIGHT_LABEL: Record<LightType, string> = { radial: "Radial light", spot: "Spot light", parallel: "Parallel light", area: "Area light" }
export const FALLOFFS = ["none", "linear", "square"] as const
export type Falloff = (typeof FALLOFFS)[number]
export interface Light {
  type: LightType
  power: number // brightness, 0 to 10
  angle: number // spot: the cone's width in degrees
  edge: number // spot: how soft the cone's rim is, 0 to 1
  soft: number // soft shadows: radial and spot light from a ball this wide; parallel light spreads this much; area light uses its size
  falloff: Falloff // how light fades with distance (parallel light never fades)
}
export const MAX_LIGHTS = 8 // lamps the ray tracer lights with, lights and glowing things together (MAXL in shader.ts)
export const lightSpec = (type: LightType, o: Partial<Light> = {}): Light => ({ type, power: type === "parallel" ? 0.8 : 1.5, angle: 40, edge: 0.3, soft: type === "parallel" ? 0 : 0.15, falloff: type === "parallel" ? "none" : "square", ...o })
/** A new light of the given kind at pos, pointing straight down (parallel light comes in at a slant). */
export function lightThing(type: LightType, pos: Vec3, o: Partial<Light> = {}): Thing {
  const size: Vec3 = type === "area" ? [1.5, 0.05, 1] : [0.35, 0.35, 0.35]
  const m = { ...MATERIALS[0], name: "Light", color: "#fff4e0", texture: "none" as Texture }
  return thing("light", pos, size, m, { name: LIGHT_LABEL[type], round: 0, rot: type === "parallel" ? [30, 40, 0] : [0, 0, 0], light: lightSpec(type, o) })
}
export interface TextSpec {
  str: string; font: string
  style: "solid" | "outline" | "tube"; edge: "round" | "chisel" | "sharp"
  bevel: number; stroke: number // both as a share of the letter height
  bend: number; arch: number // degrees: around a ring, and up into an arch
  motion?: "none" | "rise" | "wave"; order?: number
}
export const textSpec = (str: string, o: Partial<TextSpec> = {}): TextSpec => ({ str, font: "sans", style: "solid", edge: "round", bevel: 0.03, stroke: 0.035, bend: 0, arch: 0, ...o })
export interface Sky {
  zenith: string; horizon: string; haze: string; sunColor: string
  sun: { az: number; el: number }; sunSize: number; sunGlow: number; sunSoft: number
  hazeAmt: number; hazeStart: number; ambient: number
  fog: number; fogHeight: number; fogColor: string
  cloud: number; streak: number; cloudScale: number; cloudColor: string; seed: number
  cloud2: number; cloud2Color: string
  stars: number
  moon: number; moonAz: number; moonEl: number; moonSize: number; moonPhase: number
  rainbow: number; halo: number
  rays?: number; comet?: number
}
export const SEA_KINDS = ["water", "checker", "lava", "sand", "mirror", "none"] as const
export type SeaKind = (typeof SEA_KINDS)[number]
export interface Sea { calmPatches?: number; rippleWidth?: number; rippleAngle?: number; kind: SeaKind; c1: string; c2: string; wave: number; grain: number; reflect: number; scale: number }
export const MAX_TERRAINS = 8
export type TerrainPiece = Land & { id: string; name: string }
export interface Land {
  pos?: Vec3
  on: boolean; mode: "island" | "range"; height: number; radius: number; freq: number; ridge: number; seed: number
  cliffSnow?: number; snowFacing?: number
  snow: number; c1: string; c2: string; c3: string
  terrace: number; plateau: number; sharp: number
  channel?: { offset: number; angle: number; width: number; bend: number }
  sculpt?: string // base64 of a 128 x 128 grid of heights, 128 = untouched
  flat?: boolean // no generated land: only what the grid holds (used for land made from a photo)
}
export interface Camera { yaw: number; pitch: number; dist: number; target: Vec3; fov: number; roll: number; lens: number; focus: number; pano?: boolean }
export interface Title { text: string; x: number; z: number; yaw: number; width: number; lift: number; depth: number; mat: Material }
export interface Frame { w: number; h: number; name: string }
export const CUTOUT_EDGE = 384
export interface Cutout { width: number; height: number; rgba: string } // RGBA8, top row first
export interface World {
  v: 2; name: string
  sky: Sky; sea: Sea; land: Land; terrains?: TerrainPiece[]; things: Thing[]; title?: Title
  cam: Camera; views: (Camera | null)[]
  frame: Frame
  remixOf?: string
  anim?: Anim
  cutout?: Cutout
  picture?: string // a small picture (data URL) that materials with the "picture" pattern show
  model?: { n: number; data: string } // an imported shape, kept as a grid of distances
  sound?: SoundSet // how this world moves to music
  bloom?: number // bright things spill light around themselves
  customFont?: string // a font file the user brought (data URL); letters set in "My font" use it
}
export type Band = "bass" | "mid" | "high" | "beat"
/** How a world answers music. Every amount runs from 0 (not at all) to 1 (a lot). */
export interface SoundSet {
  pulse: number; pulseTo: Band // things swell
  float: number // things ride up and down
  ripple: number // the water roughens with the bass
  glow: number // lamps, neon and the sun brighten
  twinkle: number // stars flicker with the highs
  breathe: number // haze and clouds move with the middle
  meters: number // meter bars and single letters jump with their own bands
  orbit: number // the camera circles slowly
  kick: number // the camera steps round on each beat
  punch: number // the camera leans in on each beat
  journey: "off" | "sunset" | "candy" | "night" | "surprise" // the sky changes colour as the song goes
  every: number // beats between colour changes
}
export const soundSet = (o: Partial<SoundSet> = {}): SoundSet => ({ pulse: 0.5, pulseTo: "bass", float: 0.4, ripple: 0.5, glow: 0.5, twinkle: 0.5, breathe: 0.3, meters: 0.8, orbit: 0.3, kick: 0, punch: 0.2, journey: "off", every: 16, ...o })
export type Pose = Pick<World, "sky" | "sea" | "land" | "cam" | "things" | "title">
/** A flight path: a smooth curve through points that the camera (or a thing) follows over the length of the animation. */
export interface FlyPath {
  pts: Vec3[]
  /** who follows it: "camera", or the id of a thing */
  who: string
  /** the camera looks the way it flies ("ahead") or keeps looking at one place ("focus"); a thing turns to face the way it goes when face is set */
  look: "ahead" | "focus"; focus: Vec3; face: boolean
  /** the end joins up with the start, so a looped film has no jump */
  closed: boolean
}
export const MAX_PATH_POINTS = 32
export interface Anim { seconds: number; loop: boolean; ease: boolean; zoomCurve?: "linear" | "smooth"; keys: { t: number; pose: Pose }[]; path?: FlyPath }

// ---------- materials (all original) ----------
const M = (name: string, color: string, o: Partial<Material> = {}): Material => ({
  name, color, color2: "#222222", texture: "none", texScale: 1, diffuse: 1, reflect: 0.06, metal: 0, shine: 0.7, gloss: 0.8,
  clear: 0, ior: 1.33, bump: 0, glow: 0, ...o,
})
const G = (title: string, items: Material[]) => ({ title, items })
const GLOSS = { reflect: 0.08, shine: 1 }
const METAL = { diffuse: 0.06, reflect: 0.9, metal: 0.8, gloss: 1 }
const GLASS = { diffuse: 0.05, reflect: 0.05, clear: 0.95, shine: 1, gloss: 1 }
const ROCK = { reflect: 0, shine: 0.08, gloss: 0.3, bump: 0.5 }
const MATT = { reflect: 0, shine: 0.1, gloss: 0.2 }
/** Every preset, by family, in the order the picker shows them. All looks are procedural and original. */
export const MATERIAL_GROUPS: { title: string; items: Material[] }[] = [
  G("Simple & fast", [
    M("Red gloss", "#e2261a", GLOSS), M("Blue gloss", "#1a48e0", GLOSS), M("Bubblegum", "#ff6ab0", GLOSS), M("Black pearl", "#0a0a10", { reflect: 0.12, shine: 1, gloss: 0.95 }),
    M("Clay", "#c9b8a4", MATT), M("Lime gloss", "#8fd91f", GLOSS), M("Sunshine", "#ffd21a", GLOSS), M("Orange gloss", "#ff7a14", GLOSS), M("Violet gloss", "#7b2fd6", GLOSS),
    M("Teal gloss", "#14b5a6", GLOSS), M("Pure white", "#f6f6f6", { reflect: 0.04, shine: 0.5 }), M("Charcoal", "#2a2c30", { reflect: 0.02, shine: 0.3 }),
    M("Flat grey", "#8c8f94", { reflect: 0, shine: 0, gloss: 0 }), M("Chalk", "#efeee8", { reflect: 0, shine: 0, gloss: 0, texture: "flecks", color2: "#cfcdc4", texScale: 2 }),
    M("Rubber", "#1c1c1e", { reflect: 0.02, shine: 0.25, gloss: 0.3 }), M("Plastic toy", "#ff3b30", { reflect: 0.1, shine: 0.9, gloss: 0.7 }),
    M("Velvet", "#7a1030", { reflect: 0, shine: 0, gloss: 0, bump: 0.3, texture: "flecks", color2: "#a03050", texScale: 3 }), M("Felt", "#3c6a5a", { reflect: 0, shine: 0, gloss: 0, bump: 0.7, texture: "flecks", color2: "#5a8a78", texScale: 3 }),
    M("Pastel pink", "#f6c1d2", { reflect: 0.05, shine: 0.5 }), M("Pastel mint", "#bfeed6", { reflect: 0.05, shine: 0.5 }), M("Sky blue", "#7fc4ff", GLOSS),
    M("Gradient sunset", "#ff9a3c", { texture: "gradient", color2: "#b01b6e", reflect: 0.06, shine: 0.8 }), M("Gradient ocean", "#2fd6ff", { texture: "gradient", color2: "#14307a", reflect: 0.06, shine: 0.8 }),
    M("Candy stripe", "#ffffff", { color2: "#e2261a", texture: "stripes", reflect: 0.1, shine: 1 }), M("Ladybird", "#e2261a", { color2: "#0c0c10", texture: "dots", reflect: 0.1, shine: 1 }),
    M("Harlequin", "#f4f1e8", { color2: "#16161c", texture: "checker", reflect: 0.15, gloss: 0.95 }), M("Tile grid", "#e8ecef", { color2: "#8a9097", texture: "tiles", reflect: 0.2, shine: 0.9, gloss: 0.9 }),
    M("Weave", "#202226", { color2: "#4a4e56", texture: "weave", texScale: 1.4, reflect: 0.2, shine: 0.9 }), M("Zebra", "#f4f4f4", { color2: "#101010", texture: "stripes", texScale: 1.6, reflect: 0.06 }),
  ]),
  G("Rocks & stones", [
    M("Stone", "#6a6c74", { color2: "#3b3a40", texture: "stone", ...ROCK }), M("Granite", "#9a9aa0", { color2: "#24242a", texture: "granite", texScale: 1.3, reflect: 0.1, shine: 0.5, gloss: 0.8, bump: 0.2 }),
    M("Pink granite", "#d89a96", { color2: "#4a2a2c", texture: "granite", texScale: 1.3, reflect: 0.1, shine: 0.5, gloss: 0.8, bump: 0.2 }), M("Black granite", "#30323a", { color2: "#d8dce6", texture: "granite", texScale: 1.6, reflect: 0.2, shine: 0.9, gloss: 0.9 }),
    M("Sandstone", "#d9a566", { color2: "#a86a38", texture: "strata", texScale: 1.5, ...ROCK }), M("Red canyon", "#c4552b", { color2: "#6e2410", texture: "strata", texScale: 2, ...ROCK }),
    M("Limestone", "#d8d2c0", { color2: "#a59d86", texture: "strata", texScale: 1, ...ROCK, bump: 0.35 }), M("Slate", "#4b525e", { color2: "#252a32", texture: "strata", texScale: 3, reflect: 0.05, shine: 0.3, gloss: 0.4, bump: 0.4 }),
    M("Basalt", "#2f3036", { color2: "#121216", texture: "stone", texScale: 1.4, ...ROCK }), M("Volcanic rock", "#3a2a26", { color2: "#ff5a14", texture: "cracks", texScale: 1.2, reflect: 0, shine: 0.1, gloss: 0.3, bump: 0.7, glow: 0.35 }),
    M("Cobblestone", "#8a8479", { color2: "#4a463e", texture: "tiles", texScale: 1.6, ...ROCK, bump: 0.7 }), M("Brick", "#a8452e", { color2: "#cfc5b2", texture: "bricks", texScale: 1, ...ROCK, bump: 0.4 }),
    M("Old brick", "#7a4a3a", { color2: "#8a8478", texture: "bricks", texScale: 0.8, layer: "rust", layerColor: "#3a3028", layerMix: 0.4, ...ROCK, bump: 0.5 }),
    M("Concrete", "#a4a4a0", { color2: "#74746e", texture: "flecks", texScale: 1.5, reflect: 0, shine: 0.05, gloss: 0.2, bump: 0.45 }), M("Marble", "#f1ece4", { color2: "#57606e", texture: "marble", reflect: 0.12, gloss: 0.9 }),
    M("Black marble", "#16161c", { color2: "#d6d0c0", texture: "marble", reflect: 0.2, shine: 1, gloss: 0.95 }), M("Green marble", "#2f7d5a", { color2: "#e8f0e0", texture: "marble", reflect: 0.15, gloss: 0.9 }),
    M("Rose quartz", "#f2b8c8", { color2: "#fff0f4", texture: "clouded", diffuse: 0.5, clear: 0.35, reflect: 0.1, shine: 1, gloss: 0.9 }), M("Obsidian", "#0b0b10", { reflect: 0.35, shine: 1, gloss: 1, texture: "clouded", color2: "#2a2a44" }),
    M("Jade", "#3fae7d", { color2: "#0f4f3c", texture: "clouded", reflect: 0.14, gloss: 0.9 }), M("Lapis", "#1a3a9a", { color2: "#d8b04a", texture: "flecks", texScale: 1, reflect: 0.12, shine: 0.9, gloss: 0.9 }),
    M("Malachite", "#1f8a5a", { color2: "#0a3a26", texture: "swirl", texScale: 1.4, reflect: 0.14, gloss: 0.9 }), M("Tiger eye", "#b87a22", { color2: "#3a2208", texture: "strata", texScale: 3, reflect: 0.2, shine: 1, gloss: 0.9 }),
    M("Moss rock", "#5a6a46", { color2: "#2a3a22", texture: "clouded", texScale: 3, layer: "stone", layerColor: "#6a6c74", layerMix: 0.5, ...ROCK, bump: 0.7 }),
    M("Pumice", "#c8c2b8", { color2: "#8a847a", texture: "flecks", texScale: 2, ...ROCK, bump: 0.8 }), M("Ancient ruin", "#b8a888", { color2: "#6a5a44", texture: "stone", texScale: 0.8, layer: "rust", layerColor: "#403424", layerMix: 0.35, ...ROCK, bump: 0.6 }),
  ]),
  G("Planes & terrains", [
    M("Grass", "#4f9a3a", { color2: "#2c6a24", texture: "clouded", texScale: 6, ...MATT, bump: 0.5 }), M("Meadow", "#7ab048", { color2: "#d8c84a", texture: "flecks", texScale: 3, ...MATT, bump: 0.4 }),
    M("Forest floor", "#4a3a22", { color2: "#2a3a18", texture: "camouflage", texScale: 3, ...MATT, bump: 0.7 }), M("Desert sand", "#e2c27e", { color2: "#b48e48", texture: "dunes", texScale: 1.2, reflect: 0, shine: 0.05, gloss: 0.2, bump: 0.3 }),
    M("White sand", "#f3ead2", { color2: "#d4c8a8", texture: "dunes", texScale: 1.5, ...MATT, bump: 0.25 }), M("Red earth", "#a8502c", { color2: "#6a2c14", texture: "clouded", texScale: 3, ...MATT, bump: 0.5 }),
    M("Dry cracked mud", "#8a6a48", { color2: "#4a3624", texture: "cracks", texScale: 1.5, ...MATT, bump: 0.6 }), M("Soil", "#4a3424", { color2: "#2a1c12", texture: "flecks", texScale: 2, ...MATT, bump: 0.6 }),
    M("Gravel", "#8a8680", { color2: "#4a4844", texture: "flecks", texScale: 1.2, reflect: 0, shine: 0.1, gloss: 0.2, bump: 0.9 }), M("Snow field", "#f4f8ff", { color2: "#c8dcf4", texture: "clouded", texScale: 3, reflect: 0.04, shine: 0.6, gloss: 0.5, bump: 0.25 }),
    M("Glacier ice", "#bfe4f4", { color2: "#6aa8d0", texture: "cracks", texScale: 1.4, diffuse: 0.45, clear: 0.4, reflect: 0.25, shine: 1, gloss: 0.9 }), M("Tundra", "#8a8a62", { color2: "#4e5a44", texture: "camouflage", texScale: 3, ...MATT, bump: 0.5 }),
    M("Contour map", "#d8c898", { color2: "#6a4a28", texture: "contours", texScale: 1, ...MATT }), M("Salt flats", "#f0f0ea", { color2: "#c8c8bc", texture: "cracks", texScale: 1, reflect: 0.1, shine: 0.6, gloss: 0.5 }),
    M("Asphalt", "#2c2c30", { color2: "#4a4a50", texture: "flecks", texScale: 2, reflect: 0.02, shine: 0.2, gloss: 0.3, bump: 0.5 }), M("Paving", "#9a9890", { color2: "#5a5850", texture: "tiles", texScale: 1, ...ROCK, bump: 0.3 }),
    M("Wood floor", "#a8723a", { color2: "#5a3a1a", texture: "stripes", texScale: 1.2, layer: "wood", layerColor: "#3a2410", layerMix: 0.6, reflect: 0.12, gloss: 0.7 }), M("Checker floor", "#e8e4d8", { color2: "#2a2a30", texture: "checker", texScale: 1.2, reflect: 0.25, shine: 1, gloss: 0.95 }),
    M("Lunar dust", "#aeaeb2", { color2: "#6e6e74", texture: "flecks", texScale: 1.5, ...MATT, bump: 0.6 }), M("Mars regolith", "#b8603a", { color2: "#6a3220", texture: "dunes", texScale: 1, ...MATT, bump: 0.5 }),
    M("Alien moss", "#6a2fa0", { color2: "#2fd6a8", texture: "clouded", texScale: 4, reflect: 0.05, shine: 0.4, bump: 0.6 }), M("Leaf", "#3f7a36", { color2: "#1f4a22", texture: "clouded", texScale: 3, reflect: 0, shine: 0.15, gloss: 0.3, bump: 0.6 }),
  ]),
  G("Waters & liquids", [
    M("Clear water", "#a8dcff", { ...GLASS, clear: 0.97, ior: 1.33, reflect: 0.08, texture: "ripples", color2: "#d8f0ff", texScale: 1.2, bump: 0.25 }), M("Deep ocean", "#0a4a7a", { ...GLASS, clear: 0.7, ior: 1.33, reflect: 0.12, texture: "ripples", color2: "#1a6aa8", texScale: 1.5, bump: 0.3 }),
    M("Tropical lagoon", "#3fe0d0", { ...GLASS, clear: 0.9, ior: 1.33, texture: "ripples", color2: "#a8fff0", texScale: 1.3, bump: 0.25 }), M("Murky pond", "#4a6a3a", { diffuse: 0.3, clear: 0.55, ior: 1.33, reflect: 0.1, shine: 0.9, gloss: 0.8, texture: "clouded", color2: "#2a4a22", bump: 0.15 }),
    M("Mercury", "#dfe4ea", { ...METAL, metal: 0.95, reflect: 0.97, diffuse: 0.02, texture: "ripples", color2: "#b8c0cc", texScale: 0.8, bump: 0.12 }), M("Honey", "#e8a418", { ...GLASS, clear: 0.85, ior: 1.5, texture: "swirl", color2: "#c07a08", texScale: 0.8 }),
    M("Oil slick", "#101018", { reflect: 0.5, shine: 1, gloss: 1, texture: "plasma", color2: "#8a3ad8", texScale: 0.9, layer: "swirl", layerColor: "#14c8a0", layerMix: 0.4 }), M("Slime", "#7ee02a", { ...GLASS, clear: 0.75, ior: 1.4, diffuse: 0.3, texture: "clouded", color2: "#3ea010", bump: 0.3 }),
    M("Blood", "#8a0a14", { ...GLASS, clear: 0.7, ior: 1.38, diffuse: 0.3, reflect: 0.1 }), M("Wine", "#6a0a2a", { ...GLASS, clear: 0.88, ior: 1.36 }), M("Milk", "#fbfbf4", { diffuse: 0.9, reflect: 0.08, shine: 0.9, gloss: 0.9, clear: 0.1 }),
    M("Cola", "#2a1208", { ...GLASS, clear: 0.55, ior: 1.34, diffuse: 0.25 }), M("Tea", "#b86a22", { ...GLASS, clear: 0.88, ior: 1.34 }), M("Toxic goo", "#c8ff1a", { diffuse: 0.4, clear: 0.5, ior: 1.4, glow: 0.5, texture: "plasma", color2: "#2aa010", bump: 0.3, shine: 1 }),
    M("Frozen water", "#d6f0ff", { diffuse: 0.4, clear: 0.7, ior: 1.31, reflect: 0.2, shine: 1, gloss: 0.95, texture: "cracks", color2: "#ffffff", texScale: 1.5 }), M("Soap bubble", "#e6f4ff", { ...GLASS, clear: 0.98, ior: 1.05, reflect: 0.3, texture: "plasma", color2: "#ffc8f0", texScale: 1.4 }),
    M("Lava", "#ff5a0a", { color2: "#1a0a06", texture: "cracks", texScale: 1.1, diffuse: 0.3, reflect: 0, glow: 1.4, shine: 0.1, bump: 0.3 }), M("Molten gold", "#ffc020", { texture: "plasma", color2: "#ff7a08", glow: 1.2, diffuse: 0.3, reflect: 0.2, shine: 0.8 }),
  ]),
  G("Glasses & gems", [
    M("Glass", "#bfe8ff", GLASS), M("Amber glass", "#ffb040", { ...GLASS, clear: 0.9, ior: 1.5 }), M("Frosted", "#e8f4ff", { diffuse: 0.3, reflect: 0.2, clear: 0.55, gloss: 0.35 }),
    M("Green bottle", "#2f8a3a", { ...GLASS, clear: 0.85, ior: 1.5 }), M("Cobalt glass", "#1a2fd0", { ...GLASS, clear: 0.88, ior: 1.5 }), M("Ruby", "#d0102a", { ...GLASS, clear: 0.9, ior: 1.77 }),
    M("Emerald", "#10b060", { ...GLASS, clear: 0.9, ior: 1.58 }), M("Sapphire", "#1038d8", { ...GLASS, clear: 0.9, ior: 1.77 }), M("Amethyst", "#9a4ae0", { ...GLASS, clear: 0.88, ior: 1.55 }),
    M("Topaz", "#ffb82a", { ...GLASS, clear: 0.9, ior: 1.62 }), M("Diamond", "#f4fbff", { ...GLASS, clear: 0.99, ior: 2.42, reflect: 0.12 }), M("Aquamarine", "#7ae8e0", { ...GLASS, clear: 0.9, ior: 1.58 }),
    M("Smoked glass", "#2a2c30", { ...GLASS, clear: 0.75, ior: 1.5 }), M("Rose glass", "#ff9ab8", { ...GLASS, clear: 0.88, ior: 1.5 }), M("Sea glass", "#a8e8cc", { diffuse: 0.25, clear: 0.7, ior: 1.5, reflect: 0.1, shine: 0.8, gloss: 0.5 }),
    M("Ice", "#c6ecff", { diffuse: 0.2, clear: 0.85, ior: 1.31, reflect: 0.15, shine: 1, gloss: 0.9, texture: "cracks", color2: "#ffffff", texScale: 1.3 }), M("Crystal", "#e8f8ff", { ...GLASS, clear: 0.97, ior: 2, reflect: 0.2 }),
    M("Stained glass", "#e23a2a", { ...GLASS, clear: 0.8, ior: 1.5, texture: "tiles", color2: "#2a6ad8", texScale: 1.2, layer: "spots", layerColor: "#ffd21a", layerMix: 0.5 }), M("Opal", "#f4f0ea", { diffuse: 0.5, clear: 0.4, ior: 1.45, reflect: 0.15, shine: 1, texture: "plasma", color2: "#8ae0d0", texScale: 1.3, layer: "plasma", layerColor: "#ff8ad0", layerMix: 0.4 }),
    M("Mirror", "#f0f4f8", { diffuse: 0.02, reflect: 0.98, metal: 0.4, gloss: 1, shine: 1 }), M("Tinted mirror", "#9ac4ff", { diffuse: 0.02, reflect: 0.9, metal: 0.5, gloss: 1, shine: 1 }),
  ]),
  G("Metals", [
    M("Chrome", "#d9dee6", { diffuse: 0.04, reflect: 0.92, metal: 0.92, gloss: 1 }), M("Gold", "#f5b83a", METAL), M("Brushed steel", "#b9c0c8", { diffuse: 0.15, reflect: 0.75, metal: 0.5, gloss: 0.55 }),
    M("Copper", "#e0794a", { diffuse: 0.08, reflect: 0.85, metal: 0.9, gloss: 0.9 }), M("Silver", "#dcdfe4", { diffuse: 0.06, reflect: 0.9, metal: 0.85, gloss: 1 }), M("Bronze", "#b0763a", { diffuse: 0.1, reflect: 0.75, metal: 0.85, gloss: 0.8 }),
    M("Brass", "#d4a83a", { diffuse: 0.1, reflect: 0.8, metal: 0.85, gloss: 0.85 }), M("Rose gold", "#e8a898", METAL), M("Titanium", "#8a9098", { diffuse: 0.12, reflect: 0.7, metal: 0.8, gloss: 0.6 }),
    M("Gunmetal", "#3a3e46", { diffuse: 0.1, reflect: 0.7, metal: 0.85, gloss: 0.7 }), M("Aluminium", "#c8ccd0", { diffuse: 0.18, reflect: 0.7, metal: 0.6, gloss: 0.5 }), M("Black chrome", "#16181c", { diffuse: 0.04, reflect: 0.9, metal: 0.8, gloss: 1 }),
    M("Blue steel", "#3a5a8a", { diffuse: 0.08, reflect: 0.8, metal: 0.8, gloss: 0.85 }), M("Cast iron", "#34363a", { diffuse: 0.3, reflect: 0.2, metal: 0.5, gloss: 0.3, bump: 0.4, texture: "flecks", color2: "#5a5c62", texScale: 2 }),
    M("Rusty iron", "#8a4a24", { color2: "#3a2418", texture: "rust", texScale: 1.5, diffuse: 0.7, reflect: 0.1, metal: 0.3, gloss: 0.3, bump: 0.6 }), M("Verdigris", "#4aa890", { color2: "#b86a3a", texture: "rust", texScale: 1.5, diffuse: 0.5, reflect: 0.3, metal: 0.5, gloss: 0.5, bump: 0.4 }),
    M("Hammered copper", "#d0703a", { color2: "#8a4220", texture: "ripples", texScale: 3, bump: 0.5, diffuse: 0.1, reflect: 0.8, metal: 0.9, gloss: 0.8 }), M("Diamond plate", "#a8acb2", { color2: "#6a6e74", texture: "tiles", texScale: 2, reflect: 0.6, metal: 0.7, gloss: 0.6, bump: 0.5 }),
    M("Carbon fibre", "#16181c", { color2: "#3a3e46", texture: "weave", texScale: 1.5, reflect: 0.35, shine: 1, gloss: 0.9 }), M("Anodised purple", "#6a2ad0", { diffuse: 0.1, reflect: 0.75, metal: 0.8, gloss: 0.7, texture: "gradient", color2: "#e03aa0" }),
    M("Pewter", "#8c8e92", { diffuse: 0.2, reflect: 0.6, metal: 0.7, gloss: 0.5 }), M("Platinum", "#e4e6ea", { diffuse: 0.06, reflect: 0.92, metal: 0.8, gloss: 0.95 }), M("Oxidised silver", "#60646c", { color2: "#a8acb4", texture: "rust", texScale: 1.5, diffuse: 0.2, reflect: 0.7, metal: 0.8, gloss: 0.6 }),
  ]),
  G("Wood & organic", [
    M("Walnut", "#8a5a34", { color2: "#3f2412", texture: "wood", reflect: 0.05, gloss: 0.6, texScale: 1.4 }), M("Oak", "#c8924e", { color2: "#8a5a26", texture: "wood", reflect: 0.05, gloss: 0.5, texScale: 1.3 }),
    M("Pine", "#e0b878", { color2: "#a87a3a", texture: "wood", reflect: 0.04, gloss: 0.4, texScale: 1.6 }), M("Ebony", "#1e1612", { color2: "#0a0604", texture: "wood", reflect: 0.12, gloss: 0.8, texScale: 1.4 }),
    M("Cherry", "#a8442a", { color2: "#5a2012", texture: "wood", reflect: 0.08, gloss: 0.7, texScale: 1.4 }), M("Birch", "#eadcc0", { color2: "#a89878", texture: "wood", reflect: 0.04, gloss: 0.4, texScale: 2 }),
    M("Driftwood", "#a89a86", { color2: "#6a5e4e", texture: "wood", reflect: 0, gloss: 0.2, texScale: 1.2, bump: 0.5 }), M("Bark", "#4a3626", { color2: "#241810", texture: "wood", texScale: 3, ...MATT, bump: 0.9 }),
    M("Bamboo", "#c8b45a", { color2: "#8a7a2a", texture: "stripes", texScale: 0.7, layer: "wood", layerColor: "#6a5a1a", layerMix: 0.4, reflect: 0.1, gloss: 0.6 }), M("Cork", "#c49a62", { color2: "#8a6430", texture: "flecks", texScale: 2, ...MATT, bump: 0.7 }),
    M("Leather", "#6a3a22", { color2: "#3a1c0e", texture: "clouded", texScale: 6, reflect: 0.08, shine: 0.6, gloss: 0.5, bump: 0.5 }), M("Cardboard", "#b8925a", { color2: "#8a6a38", texture: "stripes", texScale: 4, ...MATT, bump: 0.3 }),
    M("Paper", "#f6f2e6", { ...MATT, bump: 0.1, texture: "flecks", color2: "#e0d8c4", texScale: 3 }), M("Bone", "#eae0cc", { color2: "#c0b090", texture: "clouded", reflect: 0.08, shine: 0.5, gloss: 0.5 }),
    M("Pumpkin", "#f08a1a", { color2: "#a84a08", texture: "stripes", texScale: 0.8, reflect: 0.1, shine: 0.8, bump: 0.2 }), M("Watermelon", "#2f8a3a", { color2: "#0a3a14", texture: "stripes", texScale: 0.9, reflect: 0.12, shine: 1 }),
    M("Orange peel", "#ff8a14", { reflect: 0.1, shine: 0.8, bump: 0.7, texture: "flecks", color2: "#e06a08", texScale: 3 }), M("Chocolate", "#4a2a1a", { reflect: 0.1, shine: 0.9, gloss: 0.7, texture: "tiles", color2: "#2a140a", texScale: 1.5 }),
    M("Snakeskin", "#5a7a2a", { color2: "#d8c84a", texture: "spots", texScale: 3, reflect: 0.1, shine: 0.9, bump: 0.4 }), M("Leopard", "#e8a830", { color2: "#1a1008", texture: "spots", texScale: 2.5, ...MATT }),
    M("Camouflage", "#5a6a3a", { color2: "#2a3420", texture: "camouflage", texScale: 1.5, ...MATT }), M("Tree leaf", "#5aa03a", { color2: "#2a6a1a", texture: "clouded", texScale: 6, ...MATT, bump: 0.3 }),
  ]),
  G("Wild & fun", [
    M("Lamp", "#ffe2a8", { diffuse: 0.2, reflect: 0, glow: 2.2, shine: 0 }), M("Neon", "#ff3fa0", { diffuse: 0.2, reflect: 0, glow: 1.6, shine: 0 }), M("Neon green", "#3fff6a", { diffuse: 0.2, reflect: 0, glow: 1.6, shine: 0 }),
    M("Neon blue", "#3fa8ff", { diffuse: 0.2, reflect: 0, glow: 1.8, shine: 0 }), M("Hot ember", "#ff6a1a", { color2: "#401008", texture: "cracks", glow: 1, diffuse: 0.3, reflect: 0, shine: 0.1 }),
    M("Plasma ball", "#a83aff", { color2: "#3affd8", texture: "plasma", glow: 1.2, diffuse: 0.3, reflect: 0.05, shine: 1 }), M("Rainbow swirl", "#ff3a3a", { color2: "#3a6aff", texture: "swirl", layer: "plasma", layerColor: "#3aff6a", layerMix: 0.5, reflect: 0.1, shine: 1 }),
    M("Psychedelic", "#ff2fa0", { color2: "#2ffff0", texture: "plasma", texScale: 1.5, layer: "swirl", layerColor: "#ffe82f", layerMix: 0.5, reflect: 0.1, shine: 1 }), M("Galaxy", "#12082e", { color2: "#a83aff", texture: "plasma", layer: "flecks", layerColor: "#ffffff", layerMix: 0.9, texScale: 1.2, glow: 0.3 }),
    M("Starfield", "#04040c", { color2: "#ffffff", texture: "flecks", texScale: 2, glow: 0.4 }), M("Disco ball", "#e8e8f0", { color2: "#8a8a98", texture: "tiles", texScale: 3, reflect: 0.9, metal: 0.8, gloss: 1, bump: 0.3 }),
    M("Holographic", "#c8e0ff", { color2: "#ffb8f0", texture: "plasma", texScale: 1.6, reflect: 0.5, metal: 0.5, gloss: 1, shine: 1, glow: 0.2 }), M("Soap film", "#f0e6ff", { ...GLASS, clear: 0.9, texture: "plasma", color2: "#ff8ae0", ior: 1.1, reflect: 0.4 }),
    M("Cotton candy", "#ffb8e0", { color2: "#a8d8ff", texture: "clouded", texScale: 3, cloud: 0.8, ...MATT }), M("Jelly", "#ff2a5a", { ...GLASS, clear: 0.75, ior: 1.3, diffuse: 0.4, bump: 0.1 }),
    M("Gummy", "#3aff4a", { ...GLASS, clear: 0.6, ior: 1.4, diffuse: 0.5 }), M("Bubble wrap", "#e6f4ff", { ...GLASS, clear: 0.9, ior: 1.2, texture: "dots", color2: "#ffffff", texScale: 4, bump: 0.8 }),
    M("Newspaper", "#e8e4d4", { color2: "#2a2a2a", texture: "stripes", texScale: 8, ...MATT }), M("Polka dots", "#ff6ab0", { color2: "#ffffff", texture: "dots", texScale: 1.4, ...GLOSS }),
    M("Tartan", "#a8142a", { color2: "#14304a", texture: "weave", texScale: 0.8, layer: "stripes", layerColor: "#e8d84a", layerMix: 0.3, ...MATT }), M("Optical art", "#ffffff", { color2: "#000000", texture: "swirl", texScale: 1.8, ...MATT }),
    M("Radioactive", "#a8ff1a", { color2: "#1a3a04", texture: "plasma", glow: 0.9, diffuse: 0.4, reflect: 0.08, shine: 1 }), M("Ghost", "#e8f4ff", { diffuse: 0.3, clear: 0.6, glow: 0.5, reflect: 0.1, shine: 0.5 }),
    M("Force field", "#3affd8", { ...GLASS, clear: 0.7, glow: 0.6, texture: "tiles", color2: "#ffffff", texScale: 2, ior: 1.02 }), M("Hologram grid", "#1a8aff", { ...GLASS, clear: 0.6, glow: 1, texture: "tiles", color2: "#a8e8ff", texScale: 2.4, ior: 1.02 }),
  ]),
  G("Clouds & volumes", [
    M("Cumulus", "#ffffff", { color2: "#c8d4e4", texture: "clouded", texScale: 1.4, cloud: 0.85, reflect: 0, shine: 0 }), M("Thin haze", "#e8f0ff", { color2: "#c8d8f0", texture: "clouded", texScale: 1, cloud: 0.35, reflect: 0, shine: 0 }),
    M("Storm cloud", "#4a505c", { color2: "#1a1e26", texture: "clouded", texScale: 1.5, cloud: 0.95, reflect: 0, shine: 0 }), M("Sunset cloud", "#ffa86a", { color2: "#a83a5a", texture: "clouded", texScale: 1.4, cloud: 0.8, glow: 0.35, reflect: 0, shine: 0 }),
    M("Smoke", "#8a8a90", { color2: "#2a2a30", texture: "clouded", texScale: 2, cloud: 0.7, reflect: 0, shine: 0 }), M("Black smoke", "#202024", { color2: "#08080a", texture: "clouded", texScale: 2, cloud: 0.9, reflect: 0, shine: 0 }),
    M("Steam", "#f4f8ff", { color2: "#d8e4f4", texture: "clouded", texScale: 2.5, cloud: 0.5, reflect: 0, shine: 0 }), M("Ground fog", "#dce6f0", { color2: "#b8c8d8", texture: "clouded", texScale: 0.8, cloud: 0.3, reflect: 0, shine: 0 }),
    M("Fire", "#ff8a1a", { color2: "#ff2a08", texture: "plasma", texScale: 1.6, cloud: 0.75, glow: 2, reflect: 0, shine: 0 }), M("Magic mist", "#c88aff", { color2: "#6a3aff", texture: "plasma", texScale: 1.4, cloud: 0.6, glow: 0.8, reflect: 0, shine: 0 }),
    M("Aurora", "#3affa8", { color2: "#8a3aff", texture: "plasma", texScale: 0.8, cloud: 0.5, glow: 1.4, reflect: 0, shine: 0 }), M("Toxic gas", "#a8d81a", { color2: "#4a6a08", texture: "clouded", texScale: 1.6, cloud: 0.65, glow: 0.4, reflect: 0, shine: 0 }),
    M("Nebula", "#ff3a9a", { color2: "#3a3aff", texture: "plasma", texScale: 0.9, cloud: 0.55, glow: 1.2, reflect: 0, shine: 0 }), M("Dust cloud", "#c8a878", { color2: "#8a6a44", texture: "clouded", texScale: 2, cloud: 0.6, reflect: 0, shine: 0 }),
  ]),
  G("Planes", [
    M("Meadow", "#5d9a45", { color2: "#2f5a28", texture: "clouded", texScale: 0.5, reflect: 0, shine: 0.05, gloss: 0.2, bump: 0.5 }),
    M("Water plane", "#06307a", { color2: "#2f86d0", texture: "clouded", texScale: 0.6, reflect: 0.3, shine: 1, gloss: 0.85, bump: 0.35 }),
    M("Cloud layer", "#ffffff", { diffuse: 1, reflect: 0, shine: 0, cloud: 0.9 }),
  ]),
]
export const MATERIALS: Material[] = MATERIAL_GROUPS.flatMap((g) => g.items)
export const mat = (name: string): Material => ({ ...(MATERIALS.find((m) => m.name === name) ?? MATERIALS[0]) })

// ---------- palettes (all original) ----------
export interface SkyLook { name: string; zenith: string; horizon: string; haze: string; sunColor: string; cloudColor: string; stars?: number; extra?: Partial<Sky> }
type SkyRow = [string, string, string, string, string, string, Partial<Sky>?]
// name, top, horizon, haze, sun, cloud, and any weather that comes with the look
const MORE_SKIES: SkyRow[] = [
  ["Morning", "#3f8fe0", "#ffe9c7", "#fff3dc", "#fff1d0", "#ffffff"],
  ["Noon haze", "#2a6fd6", "#cfe6ff", "#eef6ff", "#ffffff", "#ffffff", { hazeAmt: 0.7 }],
  ["Golden hour", "#3b5bb5", "#ffb45a", "#ffd08a", "#ffd9a0", "#ffd6b0"],
  ["Ember dusk", "#2a1245", "#ff5a2a", "#ff8a4a", "#ffc080", "#7a2a4a"],
  ["Blue hour", "#0b1a4a", "#5a6fd0", "#7a86d8", "#dfe6ff", "#3a4a8a", { stars: 0.5 }],
  ["Moonlit", "#050a24", "#243a7a", "#30488a", "#cfe0ff", "#2a3a6a", { stars: 1.2, moon: 1, ambient: 0.35 }],
  ["Aurora", "#021a1a", "#1fd6a0", "#3fe0b0", "#d0fff0", "#0f5a4a", { stars: 1.3, cloud2: 0.6, cloud2Color: "#5fffd0" }],
  ["Storm", "#2a2f3a", "#7a8088", "#9aa0a8", "#e8e8f0", "#3a3f48", { cloud: 0.85, fog: 0.3 }],
  ["Overcast", "#8a93a0", "#cfd4da", "#e0e3e8", "#ffffff", "#b8bec8", { cloud: 0.9, cloud2: 0.5 }],
  ["Seafoam", "#1fae9a", "#d8fff0", "#eafff6", "#ffffff", "#ffffff"],
  ["Bubblegum", "#ff7ac0", "#ffe0f0", "#fff0f8", "#fff6fa", "#ffffff"],
  ["Cotton candy", "#7ac8ff", "#ffb8e0", "#ffd0ea", "#fff6fa", "#fff0fa"],
  ["Grape", "#3a0f6a", "#c05fe0", "#d88af0", "#ffe0ff", "#8a4ab0"],
  ["Lemon", "#f0d030", "#fff8c0", "#fffbe0", "#ffffff", "#ffffff"],
  ["Tangerine", "#ff7a1a", "#ffd08a", "#ffe0b0", "#fff0d0", "#ffe8c8"],
  ["Rosewater", "#e08aa0", "#ffe6e0", "#fff0ec", "#fff8f0", "#ffffff"],
  ["Mint", "#5fe0b0", "#f0fff0", "#f6fff6", "#ffffff", "#ffffff"],
  ["Vapor", "#ff4fa8", "#4fe0ff", "#9af0ff", "#ffffff", "#ffd0f0"],
  ["Synth", "#1a0540", "#ff2a8a", "#ff6ab0", "#ffd0a0", "#5a1a7a", { stars: 0.6 }],
  ["Toxic", "#0a2a0a", "#a0ff2a", "#c8ff6a", "#f0ffd0", "#2a5a1a"],
  ["Blood moon", "#1a0205", "#8a1a1a", "#a02a20", "#ffb090", "#3a0a0a", { stars: 0.8, moon: 1.2 }],
  ["Sandstorm", "#b08a4a", "#e8c890", "#f0d8a8", "#fff0d0", "#c9a870", { hazeAmt: 0.85, fog: 0.5 }],
  ["Arctic", "#5a8ab0", "#f0f8ff", "#ffffff", "#ffffff", "#ffffff", { halo: 0.8 }],
  ["Monsoon", "#1a3a4a", "#5a8a8a", "#7aa0a0", "#e0f0f0", "#2a4a55", { cloud: 0.8, rainbow: 0.9 }],
  ["Rainbow day", "#1c58c8", "#a8d8f8", "#dcf0fc", "#fff3d6", "#ffffff", { rainbow: 1 }],
  ["Cathedral", "#2a3a6a", "#ffd9a0", "#ffe6c0", "#fff0d0", "#fff0e0", { rays: 1, cloud: 0.6 }],
  ["Comet night", "#02030f", "#101a4a", "#1a2a6a", "#dfe8ff", "#141c40", { stars: 1.6, comet: 1.2 }],
  ["Eclipse", "#05050a", "#3a2a1a", "#5a4020", "#fff0d0", "#1a1410", { stars: 1, halo: 1, sunGlow: 2.5 }],
  ["Nebula", "#0a0220", "#5a1a8a", "#8a2ab0", "#ffd0ff", "#b04ad0", { stars: 1.8, cloud: 0.5, cloud2: 0.5, cloud2Color: "#ff7ad0" }],
  ["Paper", "#e8e2d4", "#f6f1e6", "#fbf8f0", "#ffffff", "#ffffff", { cloud: 0, hazeAmt: 0.2 }],
  ["Ink wash", "#2a2a30", "#c8c8c8", "#dcdcdc", "#ffffff", "#55555c"],
  ["Chrome sky", "#5a6a80", "#e8eef6", "#f4f8fc", "#ffffff", "#ffffff"],
  ["Deep teal", "#022a3a", "#2ab0b0", "#5fd0c8", "#e0fff8", "#0f5a66"],
  ["Coral", "#ff6a5a", "#ffd0b8", "#ffe2d0", "#fff4ea", "#fff0e6"],
  ["Lavender mist", "#8a7ad0", "#e6dcff", "#f2ecff", "#ffffff", "#ffffff", { hazeAmt: 0.75, fog: 0.4 }],
]
export const SKIES: SkyLook[] = [
  { name: "Postcard", zenith: "#1648b8", horizon: "#9fd0f5", haze: "#d8ecfb", sunColor: "#fff3d6", cloudColor: "#ffffff" },
  { name: "Sherbet", zenith: "#00d27a", horizon: "#f58cb8", haze: "#f9a8c6", sunColor: "#fff0e0", cloudColor: "#7f86b0" },
  { name: "Dusk", zenith: "#4a22b0", horizon: "#ff8a4a", haze: "#ffb27a", sunColor: "#ffd9a0", cloudColor: "#b0527a" },
  { name: "Lilac", zenith: "#6b4fd0", horizon: "#f0b8e8", haze: "#f6d6f0", sunColor: "#fff1f6", cloudColor: "#fbe9ff" },
  { name: "Acid", zenith: "#0c6b3a", horizon: "#e8f04a", haze: "#f2f59a", sunColor: "#ffffd0", cloudColor: "#2f8f5a" },
  { name: "Midnight", zenith: "#03051c", horizon: "#1b2f6e", haze: "#28407f", sunColor: "#cfe0ff", cloudColor: "#1a2550", stars: 1.4 },
  { name: "Mars", zenith: "#7a2a1a", horizon: "#f0b070", haze: "#f5c890", sunColor: "#fff0d0", cloudColor: "#c9744a" },
  { name: "Ice", zenith: "#0f6f8f", horizon: "#d8fbff", haze: "#eaffff", sunColor: "#ffffff", cloudColor: "#e8fbff" },
  { name: "Peach", zenith: "#ff7a6a", horizon: "#ffe2a0", haze: "#fff0c8", sunColor: "#fff6e0", cloudColor: "#fff4ea" },
  { name: "Deep space", zenith: "#000004", horizon: "#16062e", haze: "#2a0f4a", sunColor: "#e8e0ff", cloudColor: "#241040", stars: 2 },
  ...MORE_SKIES.map(([name, zenith, horizon, haze, sunColor, cloudColor, extra]) => ({ name, zenith, horizon, haze, sunColor, cloudColor, stars: extra?.stars, extra })),
]
/** Put a look on a sky: its colours, and whatever weather belongs to it. The sun stays where it is. */
export function applySky(sky: Sky, l: SkyLook) {
  Object.assign(sky, { zenith: l.zenith, horizon: l.horizon, haze: l.haze, sunColor: l.sunColor, cloudColor: l.cloudColor, fogColor: l.haze, cloud2Color: "#ffffff",
    stars: l.stars ?? 0, moon: 0, rainbow: 0, halo: 0, rays: 0, comet: 0, cloud2: 0, fog: 0, sunGlow: 1, ambient: 0.5, hazeAmt: Math.min(sky.hazeAmt, 0.6), ...l.extra })
}
export interface SeaLook { name: string; kind: SeaKind; c1: string; c2: string; reflect: number }
export const SEAS: SeaLook[] = [
  { name: "Ocean", kind: "water", c1: "#06257a", c2: "#1f6fd0", reflect: 0 },
  { name: "Teal", kind: "water", c1: "#0a5a5c", c2: "#2fd0b8", reflect: 0 },
  { name: "Lagoon", kind: "water", c1: "#0b3f8a", c2: "#38e0d0", reflect: 0 },
  { name: "Mercury", kind: "water", c1: "#2a2f3a", c2: "#5a6270", reflect: 0.92 },
  { name: "Ink", kind: "water", c1: "#02030a", c2: "#0a1028", reflect: 0.25 },
  { name: "Checker", kind: "checker", c1: "#f2f2f2", c2: "#16161c", reflect: 0.25 },
  { name: "Candy floor", kind: "checker", c1: "#f06aa8", c2: "#fff2d0", reflect: 0.2 },
  { name: "Lava", kind: "lava", c1: "#ff5a10", c2: "#1a0f0c", reflect: 0 },
  { name: "Dunes", kind: "sand", c1: "#e8c890", c2: "#c99a5a", reflect: 0 },
  { name: "Mirror", kind: "mirror", c1: "#20242c", c2: "#8aa0c0", reflect: 0.8 },
  { name: "Open sky", kind: "none", c1: "#000000", c2: "#000000", reflect: 0 },
]
export interface LandLook { name: string; c1: string; c2: string; c3: string; snow: number }
export const LANDS: LandLook[] = [
  { name: "Island", c1: "#e6d3a0", c2: "#5f7a3a", c3: "#6d6258", snow: 0 },
  { name: "Red rock", c1: "#e8b070", c2: "#b8542a", c3: "#6a2f1e", snow: 0 },
  { name: "Slate", c1: "#8a8f88", c2: "#5c625f", c3: "#3c3f44", snow: 0 },
  { name: "Alpine", c1: "#7a8a5a", c2: "#5a5f58", c3: "#777a80", snow: 1 },
  { name: "Alien", c1: "#f0a0d8", c2: "#6a3fb0", c3: "#2a1a5a", snow: 0 },
  { name: "Ember", c1: "#3a2a26", c2: "#2a2020", c3: "#15100f", snow: 0 },
  { name: "Pale rock", c1: "#c9c2b4", c2: "#9a968c", c3: "#77757a", snow: 0 },
]
export const FRAMES: Frame[] = [
  { name: "Classic 640 × 480", w: 640, h: 480 },
  { name: "Standard 1024 × 768", w: 1024, h: 768 },
  { name: "Cover 1200 × 1200", w: 1200, h: 1200 },
  { name: "Wide 1920 × 1080", w: 1920, h: 1080 },
  { name: "Phone 1080 × 1920", w: 1080, h: 1920 },
  { name: "Poster 2400 × 3000", w: 2400, h: 3000 },
  { name: "360° 2048 × 1024", w: 2048, h: 1024 },
  { name: "Full color 320 × 240", w: 320, h: 240 },
]

// ---------- helpers ----------
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
// the dice's luck: Math.random, unless a seeded roll lends its own for a moment (see withLuck)
let luck: () => number = Math.random
/** Run fn with every throw of the dice drawn from r instead of Math.random: the same r gives the same world. */
export function withLuck<T>(r: () => number, fn: () => T): T { const keep = luck; luck = r; try { return fn() } finally { luck = keep } }
let idn = 0
export const newId = () => `t${Date.now().toString(36)}${(idn++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
/** A deep copy of plain data, as JSON would make it, except that text is shared rather than copied:
 *  text never changes in place, and a world can carry a picture or a font several megabytes long. */
export function clone<T>(x: T): T {
  if (x === null || typeof x !== "object") return (typeof x === "number" && !isFinite(x) ? null : x) as T
  if (Array.isArray(x)) return x.map((v) => (v === undefined || typeof v === "function" ? null : clone(v))) as T
  if (typeof (x as any).toJSON === "function") return JSON.parse(JSON.stringify(x))
  const out: Record<string, unknown> = {}
  for (const k in x) { if (!Object.prototype.hasOwnProperty.call(x, k)) continue; const v = (x as any)[k]; if (v !== undefined && typeof v !== "function") out[k] = clone(v) }
  return out as T
}

export function thing(kind: Kind, pos: Vec3, size: number | Vec3, m: Material, o: Partial<Thing> = {}): Thing {
  const s: Vec3 = typeof size === "number" ? [size, size, size] : size
  return { id: newId(), name: KIND_LABEL[kind], kind, pos, size: s, rot: [0, 0, 0], round: kind === "torus" ? 0.5 : kind === "box" ? 0.04 : SHAPE_BY_ID[kind]?.dial?.value ?? luck(), role: "solid", group: 0, mat: { ...m }, ...o }
}
export function skyFrom(look: SkyLook, o: Partial<Sky> = {}): Sky {
  return {
    zenith: look.zenith, horizon: look.horizon, haze: look.haze, sunColor: look.sunColor, cloudColor: look.cloudColor,
    sun: { az: -1.1, el: 0.9 }, sunSize: 0.0245, sunGlow: 1, sunSoft: 0.012, hazeAmt: 0.4, hazeStart: 0, ambient: 0.5,
    fog: 0, fogHeight: 1.2, fogColor: look.haze, cloud: 0.5, streak: 0.3, cloudScale: 1, seed: 3, cloud2: 0, cloud2Color: "#ffffff",
    stars: look.stars ?? 0, moon: 0, moonAz: 2.2, moonEl: 0.6, moonSize: 0.06, moonPhase: 0.5, rainbow: 0, halo: 0, ...o,
  }
}
export const seaFrom = (l: SeaLook, o: Partial<Sea> = {}): Sea => ({ kind: l.kind, c1: l.c1, c2: l.c2, reflect: l.reflect, wave: 0.3, grain: 0.05, scale: 1, ...o })
export const landFrom = (l: LandLook, o: Partial<Land> = {}): Land => ({
  on: true, mode: "island", height: 5, radius: 8, freq: 0.22, ridge: 0.8, seed: 1, snow: l.snow, c1: l.c1, c2: l.c2, c3: l.c3, terrace: 0, plateau: 0, sharp: 0, ...o,
})
export const camFrom = (o: Partial<Camera> = {}): Camera => ({ yaw: 0.3, pitch: 0.15, dist: 16, target: [0, 3, 0], fov: 55.5, roll: 0, lens: 0, focus: 16, ...o })
export const titleFrom = (text: string, o: Partial<Title> = {}): Title => ({ text, x: 0, z: 8.5, yaw: -0.09, width: 14, lift: 0.85, depth: 0.5, mat: mat("Chrome"), ...o })

// ---------- arrangements of things ----------
export type Arrangement = "trail" | "cluster" | "monolith" | "floor" | "moon" | "ring" | "stack" | "garden"
export const ARRANGEMENTS: Arrangement[] = ["trail", "cluster", "monolith", "floor", "moon", "ring", "stack", "garden"]
export function arrange(style: Arrangement, count: number, seed: number, m: Material): Thing[] {
  const r = rng(seed), out: Thing[] = []
  const far = (p: Vec3, rad: number, flat = false) => out.every((o) => Math.hypot(o.pos[0] - p[0], flat ? 0 : o.pos[1] - p[1], o.pos[2] - p[2]) > o.size[0] + rad + 0.35)
  if (style === "trail") {
    for (let i = 0; i < count; i++) { const k = Math.pow(0.74, i), rad = 2.3 * k + 0.18
      out.push(thing("sphere", [-5.2 + i * 2.3 + (r() - 0.5) * 0.9, Math.max(rad + 0.5, 6.3 - i * 1.3 + (r() - 0.5) * 0.9) + (i > 3 ? (i - 3) * 0.5 : 0), 3.4 - i * 2.7 - (i > 3 ? (i - 3) * 3 : 0)], rad, m)) }
  } else if (style === "cluster") {
    let tries = 0
    while (out.length < count && tries++ < 400) { const rad = 0.5 + r() * r() * 2.1, a = r() * 6.283, d = r() * 7.5
      const p: Vec3 = [Math.cos(a) * d, rad + 0.3 + r() * 5.5, Math.sin(a) * d]; if (far(p, rad)) out.push(thing("sphere", p, rad, m)) }
  } else if (style === "monolith") {
    if (count > 0) out.push(thing("box", [0, 3.7, 0], [1.0, 3.6, 0.3], m, { rot: [24, 0, 0], name: "Monolith", round: 0.02 }))
    for (let i = 1; i < count; i++) { const a = i * 2.4 + r(), d = 3.2 + r() * 3.5, rad = 0.25 + r() * 0.5; out.push(thing("sphere", [Math.cos(a) * d, 2.2 + r() * 4.2, Math.sin(a) * d], rad, m)) }
  } else if (style === "floor") {
    const kinds: Kind[] = ["sphere", "sphere", "sphere", "pyramid", "box", "cone", "cylinder", "torus"]
    let tries = 0
    while (out.length < count && tries++ < 400) { const kind = kinds[Math.floor(r() * kinds.length)], rad = 0.6 + r() * 1.5, a = r() * 6.283, d = r() * 8
      const p: Vec3 = [Math.cos(a) * d, kind === "sphere" && r() < 0.35 ? rad + 1 + r() * 3 : kind === "torus" ? rad * 0.25 : rad, Math.sin(a) * d]
      if (far(p, rad, true)) out.push(thing(kind, p, rad, m, { rot: [r() * 90, 0, 0] })) }
  } else if (style === "moon") {
    if (count > 0) out.push(thing("sphere", [0, 4.2, 0], 3.2, m, { name: "Moon" }))
    for (let i = 1; i < count; i++) { const a = i * 1.9 + r() * 0.6, d = 5 + r() * 4, rad = 0.3 + r() * 0.7; out.push(thing("sphere", [Math.cos(a) * d, 1 + r() * 7, Math.sin(a) * d], rad, m)) }
  } else if (style === "ring") {
    const n = Math.max(count, 3), R = 5.5
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; out.push(thing(i % 2 ? "sphere" : "cone", [Math.cos(a) * R, 3.4 + Math.sin(a * 2) * 0.8, Math.sin(a) * R], 0.75, m)) }
    out.push(thing("torus", [0, 3.4, 0], [3.2, 1.6, 3.2], m, { round: 0.22, rot: [0, 18, 0], name: "Halo" }))
  } else if (style === "stack") {
    let y = 0
    for (let i = 0; i < Math.max(count, 3); i++) { const rad = 1.9 * Math.pow(0.78, i), kind: Kind = (["box", "sphere", "cylinder", "pyramid"] as Kind[])[Math.floor(r() * 4)]
      out.push(thing(kind, [(r() - 0.5) * 0.3, y + rad, (r() - 0.5) * 0.3], rad, m, { rot: [r() * 90, 0, 0] })); y += rad * 2 }
  } else {
    let tries = 0
    while (out.length < Math.max(count, 4) && tries++ < 400) { const a = r() * 6.283, d = 2 + r() * 8, h = 1.2 + r() * 1.6, kind: Kind = r() < 0.5 ? "tree" : r() < 0.6 ? "pine" : "stone"
      const p: Vec3 = [Math.cos(a) * d, kind === "stone" ? h * 0.3 : h, Math.sin(a) * d]
      if (far(p, h * 0.6, true)) out.push(thing(kind, p, kind === "stone" ? h * 0.6 : [h * 0.8, h, h * 0.8], kind === "stone" ? mat("Stone") : mat("Leaf"))) }
  }
  out.forEach((t, i) => (t.name = `${t.name} ${i + 1}`))
  return out
}

// ---------- the starting worlds ----------
export const world = (name: string, sky: Sky, sea: Sea, land: Land, things: Thing[], cam: Camera, o: Partial<World> = {}): World => ({
  v: 2, name, sky, sea, land, things, cam, views: [null, null, null, null, null, null, null], frame: FRAMES[1], ...o,
})
export const off = (o: Partial<Land> = {}) => landFrom(LANDS[0], { on: false, height: 4, ...o })
export const STARTERS: (() => World)[] = [
  () => world("Red Moons", skyFrom(SKIES[0], { sun: { az: -1.1, el: 0.95 }, hazeAmt: 0.42, cloud: 0.5, streak: 0.15, seed: 3.1 }), seaFrom(SEAS[0], { wave: 0.45, grain: 0.08 }), off(),
    arrange("trail", 7, 11, mat("Red gloss")), camFrom({ yaw: 0.3, pitch: 0.19, dist: 15.5, target: [0, 3.1, 0] })),
  () => world("Monolith", skyFrom(SKIES[1], { sun: { az: -2.2, el: 0.75 }, hazeAmt: 0.3, cloud: 0.66, streak: 0.72, seed: 8.4 }), seaFrom(SEAS[1], { wave: 0.25, grain: 0.75 }),
    landFrom(LANDS[6], { height: 1.7, radius: 4.4, freq: 0.9, ridge: 0.9, seed: 4.2 }), arrange("monolith", 1, 5, mat("Stone")), camFrom({ yaw: 0.25, pitch: 0.05, dist: 15, target: [0, 3.6, 0] })),
  () => world("Crag Lagoon", skyFrom(SKIES[0], { sun: { az: 0.9, el: 0.62 }, hazeAmt: 0.5, cloud: 0.4, streak: 0.3, seed: 12.7 }), seaFrom(SEAS[2], { wave: 0.3, grain: 0.05 }),
    landFrom(LANDS[0], { height: 7.5, radius: 12, freq: 0.26, ridge: 1, seed: 7.7 }), [], camFrom({ yaw: -0.5, pitch: 0.13, dist: 23, target: [0, 2.6, 0] })),
  () => world("Checker Dream", skyFrom(SKIES[2], { sun: { az: -2.6, el: 0.4 }, hazeAmt: 0.4, cloud: 0.55, streak: 0.6, seed: 1.3 }), seaFrom(SEAS[5], { grain: 0 }), off(),
    arrange("floor", 7, 21, mat("Chrome")), camFrom({ yaw: 0.6, pitch: 0.13, dist: 15, target: [0, 2.6, 0] })),
  () => world("Chrome Moon", skyFrom(SKIES[3], { sun: { az: 0.9, el: 0.55 }, hazeAmt: 0.35, cloud: 0.62, streak: 0.55, seed: 5.5 }), seaFrom(SEAS[3], { wave: 0.18, grain: 0 }), off(),
    arrange("moon", 7, 8, mat("Chrome")), camFrom({ yaw: -0.2, pitch: 0.07, dist: 17, target: [0, 3.9, 0] })),
  () => world("Lava Teeth", skyFrom(SKIES[6], { sun: { az: -0.6, el: 0.42 }, hazeAmt: 0.6, cloud: 0.35, streak: 0.5, seed: 2.2 }), seaFrom(SEAS[7], { grain: 0 }),
    landFrom(LANDS[5], { mode: "range", height: 9, radius: 9, freq: 0.2, ridge: 1, seed: 3.3 }), arrange("cluster", 3, 14, mat("Black pearl")), camFrom({ yaw: 1.1, pitch: 0.12, dist: 22, target: [0, 3, 0] })),
  () => {
    const g = mat("Gold"), cut = thing("sphere", [0.9, 3.9, 1.1], 1.7, mat("Red gloss"), { role: "cut", group: 1, name: "Bite" })
    return world("Carved Sun", skyFrom(SKIES[8], { sun: { az: -0.7, el: 0.5 }, hazeAmt: 0.5, cloud: 0.3, streak: 0.8, seed: 6.1, halo: 0.8 }), seaFrom(SEAS[9]), off(),
      [thing("box", [0, 3, 0], 2.2, g, { group: 1, rot: [32, 0, 0], name: "Block" }), cut, thing("torus", [0, 3, 0], [4.4, 1.6, 4.4], mat("Chrome"), { round: 0.12, rot: [0, 72, 12], name: "Orbit" }),
        thing("sphere", [-4.6, 1.1, 2.6], 1.1, mat("Glass"), { name: "Lens" })], camFrom({ yaw: 0.55, pitch: 0.12, dist: 15, target: [0, 2.8, 0] }))
  },
  () => world("Night Garden", skyFrom(SKIES[5], { sun: { az: 2.6, el: 0.35 }, hazeAmt: 0.35, cloud: 0.2, streak: 0.4, seed: 4.4, moon: 1, moonAz: 0.5, moonEl: 0.45, moonSize: 0.075, moonPhase: 0.42, fog: 0.5, fogColor: "#3a4f9a", ambient: 0.35 }),
    seaFrom(SEAS[4], { wave: 0.2 }), landFrom(LANDS[2], { height: 2.2, radius: 11, freq: 0.3, ridge: 0.4, seed: 2.2, plateau: 0.5 }),
    [...arrange("garden", 7, 31, mat("Leaf")).map((t) => ({ ...t, pos: [t.pos[0] * 0.6, t.pos[1] + 1.1, t.pos[2] * 0.6] as Vec3 })),
      thing("sphere", [1.5, 4.6, 0.5], 0.55, mat("Lamp"), { name: "Lantern" }), thing("sphere", [-3.5, 3.4, 2.5], 0.3, mat("Neon"), { name: "Firefly" })],
    camFrom({ yaw: 0.4, pitch: 0.14, dist: 20, target: [0, 3, 0] })),
]
export const blankWorld = (): World => world("Untitled world", skyFrom(SKIES[0]), seaFrom(SEAS[0]), off(), [], camFrom())

// ---------- roll the dice ----------
export type LockKey = "sky" | "sea" | "land" | "things" | "camera"
export function roll(w: World, locks: Set<LockKey>, only?: LockKey): World {
  const r = luck, pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  const out = clone(w); const does = (k: LockKey) => (only ? only === k : !locks.has(k))
  if (does("sky")) {
    const look = pick(SKIES)
    out.sky = skyFrom(look, { ...look.extra, sun: { az: r() * 6.283 - 3.14, el: 0.12 + r() * 1.05 }, hazeAmt: 0.2 + r() * 0.6, cloud: r() * 0.8, streak: r(), seed: r() * 40, cloudScale: 0.7 + r() * 0.8,
      cloud2: r() < 0.35 ? 0.3 + r() * 0.5 : 0, moon: look.stars || r() < 0.15 ? 1 : 0, moonAz: r() * 6.28, moonEl: 0.25 + r() * 0.7, moonPhase: 0.2 + r() * 0.6, moonSize: 0.04 + r() * 0.07,
      fog: r() < 0.25 ? 0.3 + r() * 0.6 : 0, halo: r() < 0.15 ? 0.8 : 0, rainbow: r() < 0.12 ? 0.9 : 0 })
  }
  if (does("sea")) out.sea = seaFrom(pick(SEAS.filter((s) => s.kind !== "none" || r() < 0.3)), { wave: 0.1 + r() * 0.6, grain: r() < 0.3 ? r() : r() * 0.12, scale: 0.6 + r() * 1.2 })
  if (does("land")) {
    const on = r() < 0.55
    out.land = landFrom(pick(LANDS), { on, mode: r() < 0.2 ? "range" : "island", height: 2 + r() * 7, radius: 5 + r() * 8, freq: 0.18 + r() * 0.3, ridge: 0.4 + r() * 0.6, seed: r() * 50,
      terrace: r() < 0.2 ? 0.5 + r() * 0.5 : 0, plateau: r() < 0.2 ? r() * 0.7 : 0, sharp: r() < 0.25 ? r() : 0 })
  }
  if (does("things")) {
    const style = pick(ARRANGEMENTS.filter((a) => a !== "garden" || out.land.on)), m = pick(MATERIALS.filter((x) => x.glow === 0 && !x.cloud && x.name !== "Leaf"))
    out.things = arrange(style, 2 + Math.floor(r() * 7), Math.floor(r() * 9999), { ...m })
    if (r() < 0.4) { const m2 = pick(MATERIALS.filter((x) => x.glow === 0 && !x.cloud)); out.things.forEach((t, i) => { if (i % 2) t.mat = { ...m2 } }) }
    if (out.land.on && out.land.mode === "island") out.things.forEach((t) => (t.pos[1] += out.land.height * 0.55))
  }
  if (does("camera")) out.cam = { ...out.cam, yaw: r() * 6.283, pitch: 0.04 + r() * 0.3, dist: 13 + r() * 10, target: [0, 2.5 + r() * 1.5, 0] }
  if (out.cutout && !usesCutout(out)) delete out.cutout
  if (!only) out.name = rollName()
  return out
}
/** A whole landscape in one throw: land that is always there and always tall, a sea or desert round it, a sky that
 *  suits the light, and a few strange things standing about. Parts in `locks` stay as they are. */
export function landscape(w: World, locks: Set<LockKey>): World {
  const r = luck, pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)], out = clone(w), does = (k: LockKey) => !locks.has(k)
  const dusk = r() < 0.35, night = r() < 0.15
  if (does("sky")) {
    const look = pick(SKIES.filter((s) => (night ? s.stars : !s.stars) && !/space|nebula|paper|ink|chrome/i.test(s.name)))
    out.sky = skyFrom(look, { ...look.extra, sun: { az: r() * 6.283 - 3.14, el: dusk ? 0.1 + r() * 0.22 : 0.3 + r() * 0.7 }, hazeAmt: 0.3 + r() * 0.4, cloud: 0.2 + r() * 0.6, streak: r(), seed: r() * 40, cloudScale: 0.8 + r() * 0.7,
      cloud2: r() < 0.3 ? 0.3 + r() * 0.4 : 0, moon: night || r() < 0.2 ? 1 : 0, moonAz: r() * 6.28, moonEl: 0.3 + r() * 0.5, moonSize: 0.05 + r() * 0.06, fog: r() < 0.2 ? 0.3 + r() * 0.4 : 0, rainbow: r() < 0.08 ? 0.9 : 0 })
  }
  if (does("sea")) out.sea = seaFrom(pick(SEAS.filter((s) => ["Ocean", "Teal", "Lagoon", "Mercury", "Ink", "Dunes", "Mirror", "Lava"].includes(s.name))), { wave: 0.15 + r() * 0.55, grain: r() * 0.15, scale: 0.7 + r() * 1.0 })
  if (does("land")) {
    const range = r() < 0.5, look = pick(LANDS)
    out.land = landFrom(look, { on: true, mode: range ? "range" : "island", height: 5 + r() * 8, radius: range ? 7 + r() * 5 : 9 + r() * 5, freq: 0.17 + r() * 0.15, ridge: 0.6 + r() * 0.4, seed: r() * 50,
      terrace: r() < 0.25 ? 0.4 + r() * 0.6 : 0, plateau: r() < 0.2 ? 0.2 + r() * 0.5 : 0, sharp: r() < 0.5 ? 0.2 + r() * 0.5 : 0, flat: false, sculpt: undefined, channel: undefined })
  }
  if (does("things")) {
    const things: Thing[] = [], n = 2 + Math.floor(r() * 5), h = out.land.height, a0 = r() * 6.283
    const kind = pick(["monoliths", "floaters", "ring", "temple", "trees"] as const)
    const stone = { ...pick(MATERIALS.filter((x) => ["Black pearl", "Chrome", "Gold", "Marble", "Stone", "Copper", "Jade"].includes(x.name))) }
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.4, d = (kind === "ring" ? 1 : 0.6 + r() * 0.8) * (out.land.radius * 0.5 + 3), x = Math.cos(a) * d, z = Math.sin(a) * d
      if (kind === "monoliths") { const t = 2 + r() * 3; things.push(thing("box", [x, t + h * 0.3, z], [0.7 + r() * 0.5, t, 0.2 + r() * 0.2], stone, { name: `Monolith ${i + 1}`, round: 0.02, rot: [r() * 40 - 20, 0, 0] })) }
      else if (kind === "floaters") { const rad = 0.7 + r() * 1.5; things.push(thing(pick(["sphere", "stone", "crag"] as const), [x, h * (0.9 + r() * 0.8) + rad, z], rad, stone, { name: `Floater ${i + 1}`, bob: 0.2 + r() * 0.3 })) }
      else if (kind === "ring") things.push(thing("sphere", [x, h * 0.5 + 1.2, z], 0.6 + r() * 0.5, stone, { name: `Orb ${i + 1}`, bob: 0.2 }))
      else if (kind === "temple") { if (i < 4) things.push(thing("cylinder", [x * 0.35, h * 0.45 + 2, z * 0.35], [0.45, 2, 0.45], stone, { name: `Pillar ${i + 1}` })) }
      else things.push(thing(pick(["tree", "pine"] as const), [x, h * 0.35 + 1, z], [0.9, 1.3, 0.9], mat("Leaf"), { name: `Tree ${i + 1}` }))
    }
    if (kind === "temple") things.push(thing("box", [0, h * 0.45 + 4.2, 0], [3, 0.25, 3], stone, { name: "Roof", round: 0.03 }))
    if (r() < 0.5) things.push(thing("sphere", [(r() - 0.5) * 10, h + 4 + r() * 4, -8 - r() * 8], 1 + r() * 1.4, mat(pick(["Chrome", "Gold", "Glass"])), { name: "Sky orb", bob: 0.3 }))
    out.things = things
  }
  if (does("camera")) out.cam = { ...out.cam, yaw: r() * 6.283, pitch: 0.05 + r() * 0.14, dist: 20 + r() * 8, target: [0, out.land.height * 0.45, 0] }
  if (out.cutout && !usesCutout(out)) delete out.cutout
  out.name = rollName()
  return out
}
const N1 = ["Slow", "Glass", "Chrome", "Soft", "Hollow", "Velvet", "Second", "Quiet", "Lunar", "Tidal", "Pale", "Neon", "Salt", "Amber", "Distant", "Paper"]
const N2 = ["Orbit", "Tide", "Garden", "Signal", "Harbour", "Weather", "Meridian", "Lagoon", "Monument", "Horizon", "Engine", "Archive", "Summer", "Static", "Atlas", "Mirage"]
export const rollName = () => `${N1[Math.floor(luck() * N1.length)]} ${N2[Math.floor(luck() * N2.length)]}`

// ---------- a world as a link ----------
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))
async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const w = stream.writable.getWriter(); w.write(data as BufferSource).catch(() => {}); w.close().catch(() => {})
  return new Uint8Array(await new Response(stream.readable).arrayBuffer())
}
/** Unpack, but stop at max bytes: a few kilobytes of code can claim to hold gigabytes. */
async function inflate(data: Uint8Array, max: number) {
  const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(data as BufferSource).catch(() => {}); w.close().catch(() => {})
  const r = ds.readable.getReader(), parts: Uint8Array[] = []; let total = 0
  for (;;) { const { done, value } = await r.read(); if (done) break; total += value.length; if (total > max) { void r.cancel().catch(() => {}); throw new Error("big") } parts.push(value) }
  const out = new Uint8Array(total); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out
}
export function usesCutout(w: World): boolean {
  const hasCard = (t: Thing) => t.kind === "cutout"
  return w.things.some(hasCard) || !!w.anim?.keys.some(key => key.pose.things.some(hasCard))
}
export async function encodeWorld(w: World, full = false): Promise<string> {
  const lean = clone(w)
  if (!full) {
    const builtIn = lean.model?.n === 48 && lean.model.data === tidalCarving().data
    if (!builtIn) {
      delete lean.model
      lean.things = lean.things.filter(t => t.kind !== "model")
    }
    delete lean.picture
    delete lean.customFont
  }
  lean.things.forEach((t) => { t.pos = t.pos.map(r3) as Vec3; t.size = t.size.map(r3) as Vec3 })
  if (!usesCutout(lean)) delete lean.cutout
  return "w2." + b64(await pipe(new TextEncoder().encode(JSON.stringify(lean)), new CompressionStream("deflate-raw")))
}
/** Read a share code. Never throws: a code that cannot be opened says why, in words for people. */
export async function readCode(raw: string): Promise<{ world: World; note?: string } | { world?: undefined; why: string }> {
  let code = String(raw ?? "").replace(/\s+/g, "")
  try { if (/%[0-9a-f]{2}/i.test(code)) code = decodeURIComponent(code) } catch { /* keep it as it came */ }
  code = code.replace(/^.*#w=/, "")
  if (!code) return { why: "This link has no world in it." }
  if (code.length > MAX_CODE) return { why: "This link is far too long to be a world." }
  if (!code.startsWith("w2.")) {
    try { const old = JSON.parse(atob(code)); if (old && typeof old === "object") return { why: "This link was made by an early test version and cannot be opened any more." } } catch { /* not that either */ }
    return { why: "This link does not hold a world. It may have been changed or cut short." }
  }
  let data: unknown
  try { data = JSON.parse(new TextDecoder().decode(await inflate(unb64(code.slice(3)), MAX_JSON))) }
  catch (e) { return { why: (e as Error)?.message === "big" ? "This world is too large to open." : "This link seems cut short. Copy the whole link and try again." } }
  const d = data as Partial<World> | null
  if (!d || typeof d !== "object" || d.v !== 2) return { why: "This link does not hold a world this version can read." }
  const many = Array.isArray(d.things) && d.things.length > MAX_THINGS
  return { world: tidyWorld(d), note: many ? `This world had more things than one world can hold, so the first ${MAX_THINGS} are here.` : undefined }
}
export async function decodeWorld(code: string): Promise<World | null> { return (await readCode(code)).world ?? null }

// ---------- keeping a world inside what the app can draw ----------
// Links and files come from anywhere: only known fields of known types are kept, numbers are
// finite and in range, text is short, and pictures and fonts must be data held in the world itself.
/** Planes run on for ever: ground, water and cloud, each at any height (Bryce's ground, water and cloud planes). The size is the pattern's tile (x, z) and the layer's half-thickness (y). */
export const PLANE_KINDS = [
  { id: "ground", label: "Ground plane", material: "Meadow", size: [6, 0.05, 6], y: 0 },
  { id: "water", label: "Water plane", material: "Water plane", size: [6, 0.05, 6], y: 0.3 },
  { id: "cloud", label: "Cloud plane", material: "Cloud layer", size: [10, 1.4, 10], y: 12 },
] as const
export const MAX_THINGS = 64 // as many as the ray tracer draws (MAXO in shader.ts)
const MAX_CODE = 4_000_000, MAX_JSON = 12_000_000
const HEX = /^#[0-9a-f]{6}$/i
const obj = (x: unknown): Record<string, any> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, any>) : {})
const numIn = (x: unknown, d: number, lo = -1e4, hi = 1e4) => (typeof x === "number" && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d)
const oneOf = <T,>(x: unknown, all: readonly T[], d: T): T => (all.includes(x as T) ? (x as T) : d)
/** Copy x into the shape of the template: each field of the template's own type (a colour stays a
 *  colour), anything else replaced by the template's value. Extra fields pass only as plain numbers,
 *  yes/no or short text, so a newer world still opens with its new dials. */
function fit<T>(tpl: T, x: unknown, extra = true, special: string[] = []): T {
  if (typeof tpl === "number") return numIn(x, tpl) as T
  if (typeof tpl === "boolean") return (typeof x === "boolean" ? x : tpl) as T
  if (typeof tpl === "string") return (typeof x !== "string" ? tpl : HEX.test(tpl) ? (HEX.test(x) ? x : tpl) : x.slice(0, 120)) as T
  if (Array.isArray(tpl)) return tpl.map((d, i) => fit(d, Array.isArray(x) ? x[i] : undefined, false)) as T
  if (tpl && typeof tpl === "object") {
    const src = obj(x), out: Record<string, unknown> = {}
    if (extra) for (const [k, v] of Object.entries(src)) if (!(k in tpl) && k !== "__proto__" && !special.includes(k)) { if (typeof v === "number" && isFinite(v)) out[k] = numIn(v, 0); else if (typeof v === "boolean") out[k] = v; else if (typeof v === "string" && v.length <= 120) out[k] = v }
    for (const k of Object.keys(tpl)) out[k] = fit((tpl as any)[k], src[k], false)
    return out as T
  }
  return tpl
}
const sometimes = (o: Record<string, any>, src: Record<string, any>, keys: string[], lo = -1e4, hi = 1e4) => { for (const k of keys) if (typeof src[k] === "number" && isFinite(src[k])) o[k] = numIn(src[k], 0, lo, hi) }
const dataUrl = (x: unknown, kinds: RegExp, max: number) => (typeof x === "string" && x.length <= max && kinds.test(x) && /^data:[\w/+.-]+;base64,[A-Za-z0-9+/=]*$/.test(x) ? x : undefined)
const b64ok = (x: unknown, max: number) => (typeof x === "string" && x.length <= max && /^[A-Za-z0-9+/=]*$/.test(x) ? x : undefined)

function tidyMat(x: unknown): Material {
  const m = fit({ ...MATERIALS[0], name: "Custom" }, x, true, ["layer", "layerColor", "layerMix", "cloud"]), src = obj(x)
  m.texture = oneOf(m.texture, TEXTURES, "none"); m.name = m.name.slice(0, 40)
  if (src.layer !== undefined) m.layer = oneOf(src.layer, TEXTURES, "none")
  if (typeof src.layerColor === "string" && HEX.test(src.layerColor)) m.layerColor = src.layerColor
  sometimes(m as any, src, ["layerMix", "cloud"], 0, 5)
  return m
}
function tidyThing(x: unknown, ids: Set<string>): Thing | null {
  const src = obj(x); if (!KINDS.includes(src.kind)) return null
  const base = thing(src.kind, [0, 2, 0], 1, MATERIALS[0]), t = fit(base, src, true, ["text", "light", "hidden", "bob", "spin", "beam", "eq"])
  t.kind = src.kind; t.role = oneOf(t.role, ROLES, "solid"); t.group = Math.round(numIn(t.group, 0, 0, 3)); t.name = t.name.slice(0, 60); t.mat = tidyMat(src.mat)
  t.size = t.size.map((n) => numIn(n, 1, 0.01, 500)) as Vec3; t.round = numIn(t.round, base.round, 0, 1)
  t.id = t.id.slice(0, 40); if (!t.id || ids.has(t.id)) t.id = newId(); ids.add(t.id)
  if (typeof src.hidden === "boolean") t.hidden = src.hidden
  sometimes(t as any, src, ["bob", "spin", "beam", "eq"], -1000, 1000)
  if (src.text !== undefined) { const ts = fit(textSpec(""), src.text), st = obj(src.text)
    ts.str = ts.str.slice(0, 120); ts.font = ts.font.slice(0, 24); ts.style = oneOf(ts.style, ["solid", "outline", "tube"] as const, "solid"); ts.edge = oneOf(ts.edge, ["round", "chisel", "sharp"] as const, "round")
    if (st.motion !== undefined) ts.motion = oneOf(st.motion, ["none", "rise", "wave"] as const, "none"); if (typeof st.order === "number" && isFinite(st.order)) ts.order = Math.round(numIn(st.order, 0, 0, 100))
    t.text = ts }
  if (t.kind === "light") { const ls = obj(src.light), type = oneOf(ls.type, LIGHT_TYPES, "radial"), l = fit(lightSpec(type), ls, false)
    l.type = type; l.falloff = oneOf(l.falloff, FALLOFFS, "square"); l.power = numIn(l.power, 1.5, 0, 10); l.angle = numIn(l.angle, 40, 1, 170); l.edge = numIn(l.edge, 0.3, 0, 1); l.soft = numIn(l.soft, 0.15, 0, 5)
    t.light = l }
  return t
}
const tidySky = (x: unknown): Sky => { const s = fit(skyFrom(SKIES[0]), x, true, ["rays", "comet"]); sometimes(s as any, obj(x), ["rays", "comet"], 0, 5); return s }
const tidySea = (x: unknown): Sea => { const s = fit(seaFrom(SEAS[0]), x); s.kind = oneOf(s.kind, SEA_KINDS, "water"); return s }
function tidyLand(x: unknown, keepSculpt = true): Land {
  const src = obj(x), l = fit(off(), src, true, ["channel", "sculpt", "flat", "pos", "id", "name"]); l.mode = oneOf(l.mode, ["island", "range"] as const, "island")
  if (Array.isArray(src.pos)) l.pos = fit<Vec3>([0, 0, 0], src.pos)
  if (src.channel !== undefined) l.channel = fit({ offset: 0, angle: 0, width: 1, bend: 0 }, src.channel, false)
  const sc = keepSculpt ? b64ok(src.sculpt, 30000) : undefined; if (sc) l.sculpt = sc
  if (typeof src.flat === "boolean") l.flat = src.flat
  return l
}
const tidyCam = (x: unknown): Camera => { const c = fit(camFrom(), x, true, ["pano"]); c.dist = numIn(c.dist, 16, 0.5, 2000); c.fov = numIn(c.fov, 55.5, 5, 170); if (obj(x).pano === true) c.pano = true; return c }
const tidyTitle = (x: unknown): Title | undefined => { if (!x || typeof x !== "object") return undefined; const t = fit(titleFrom(""), x); t.text = t.text.slice(0, 60); t.mat = tidyMat(obj(x).mat); return t }
const tidyThings = (x: unknown) => {
  const ids = new Set<string>(), list = (Array.isArray(x) ? x.slice(0, MAX_THINGS * 4) : []).map((t) => tidyThing(t, ids)).filter((t): t is Thing => !!t).slice(0, MAX_THINGS)
  const byId = new Map(list.map((t) => [t.id, t])) // an anchor must be to a thing that is there, and never round in a circle
  for (const t of list) { if (typeof t.parent !== "string" || !byId.has(t.parent) || t.parent === t.id) { delete t.parent; continue }
    const seen = new Set([t.id]); for (let at: string | undefined = t.parent; at; at = byId.get(at)?.parent) { if (seen.has(at)) { delete t.parent; break } seen.add(at) } }
  return list
}

/** Any value at all in, a world the app can safely show out. */
export function tidyWorld(x: unknown): World {
  const src = obj(x), base = blankWorld()
  const w: World = { ...fit({ v: 2, name: base.name }, src, true, ["sky", "sea", "land", "terrains", "things", "cam", "views", "frame", "remixOf", "title", "bloom", "picture", "cutout", "customFont", "model", "sound", "anim"]), v: 2, sky: tidySky(src.sky), sea: tidySea(src.sea), land: tidyLand(src.land), things: tidyThings(src.things), cam: tidyCam(src.cam),
    views: Array.from({ length: 7 }, (_, i) => { const v = Array.isArray(src.views) ? src.views[i] : null; return v && typeof v === "object" ? tidyCam(v) : null }), frame: fit(FRAMES[1], src.frame) }
  if (Array.isArray(src.terrains)) {
    const ids = new Set<string>()
    w.terrains = src.terrains.slice(0, MAX_TERRAINS - 1).filter((t: unknown): t is Record<string, unknown> => !!t && typeof t === "object" && !Array.isArray(t)).map((t: Record<string, unknown>, i: number) => {
      let id = typeof t.id === "string" ? t.id.slice(0, 40) : ""
      if (!id || ids.has(id)) id = newId()
      ids.add(id)
      return { ...tidyLand(t), id, name: typeof t.name === "string" ? t.name.slice(0, 60) : `Terrain ${i + 2}` }
    })
  }
  w.name = w.name.slice(0, 60) || "Untitled world"; w.frame.w = Math.round(numIn(w.frame.w, 1024, 64, 4096)); w.frame.h = Math.round(numIn(w.frame.h, 768, 64, 4096)); w.frame.name = w.frame.name.slice(0, 60)
  if (typeof src.remixOf === "string") w.remixOf = src.remixOf.slice(0, 60)
  const title = tidyTitle(src.title); if (title) w.title = title
  if (typeof src.bloom === "number" && isFinite(src.bloom)) w.bloom = numIn(src.bloom, 0, 0, 1.5)
  const { width, height, rgba } = obj(src.cutout)
  if ([width, height].every(n => Number.isInteger(n) && n > 0 && n <= CUTOUT_EDGE)) {
    const bytes = width * height * 4, length = Math.ceil(bytes / 3) * 4
    const padding = (3 - bytes % 3) % 3
    if (typeof rgba === "string" && rgba.length === length && /^[A-Za-z0-9+/]+={0,2}$/.test(rgba)
      && rgba.indexOf("=") === (padding ? length - padding : -1)) w.cutout = { width, height, rgba }
  }
  const pic = dataUrl(src.picture, /^data:image\/(png|jpeg|webp|gif);/, 3_000_000); if (pic) w.picture = pic
  const font = dataUrl(src.customFont, /^data:(font|application)\/[\w.+-]*;/, 4_200_000); if (font) w.customFont = font
  const md = obj(src.model); if (typeof md.n === "number" && md.n >= 4 && md.n <= 64) { const data = b64ok(md.data, Math.ceil(md.n ** 3 / 3) * 4 + 8); if (data) w.model = { n: Math.round(md.n), data } }
  if (src.sound && typeof src.sound === "object") { const s = fit(soundSet(), src.sound); s.pulseTo = oneOf(s.pulseTo, ["bass", "mid", "high", "beat"] as const, "bass"); s.journey = oneOf(s.journey, ["off", "sunset", "candy", "night", "surprise"] as const, "off"); s.every = Math.round(numIn(s.every, 16, 1, 256)); w.sound = s }
  const an = obj(src.anim); if (Array.isArray(an.keys)) {
    w.anim = { seconds: numIn(an.seconds, 6, 0.5, 600), loop: an.loop !== false, ease: an.ease !== false,
      zoomCurve: an.zoomCurve === "linear" || an.zoomCurve === "smooth" ? an.zoomCurve : undefined,
      keys: an.keys.slice(0, 60).filter((k: unknown) => k && typeof k === "object").map((k: any) => { const p = obj(k.pose), pose: Pose = { sky: tidySky(p.sky), sea: tidySea(p.sea), land: tidyLand(p.land, false), cam: tidyCam(p.cam), things: tidyThings(p.things), title: tidyTitle(p.title) }
        if (!pose.title) delete pose.title; return { t: numIn(k.t, 0, 0, 1), pose } }).sort((a: { t: number }, b: { t: number }) => a.t - b.t) }
    const fp = obj(an.path), v3 = (v: unknown, d: Vec3): Vec3 => Array.isArray(v) && v.length === 3 ? [numIn(v[0], d[0], -2000, 2000), numIn(v[1], d[1], -2000, 2000), numIn(v[2], d[2], -2000, 2000)] : d
    if (Array.isArray(fp.pts) && fp.pts.length >= 1 && typeof fp.who === "string" && fp.who.length <= 64)
      w.anim.path = { pts: fp.pts.slice(0, MAX_PATH_POINTS).map((p: unknown) => v3(p, [0, 0, 0])), who: fp.who, look: fp.look === "focus" ? "focus" : "ahead", focus: v3(fp.focus, [0, 0, 0]), face: fp.face !== false, closed: fp.closed === true }
  }
  return w
}
const r3 = (n: number) => Math.round(n * 1000) / 1000
