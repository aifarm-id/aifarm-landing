import * as THREE from "three"

import {
  animateAnimal,
  COATS,
  createAnimal,
  sculptAnimals,
  type AnimalMotion,
  type AnimalSpec,
  type Coat,
} from "@/scene/animals"
import type { SceneContext } from "@/scene/core"
import { BARN, barnToWorld, STALLS } from "@/scene/layout"
import { MILKING_STAND, type MilkLog } from "@/scene/stalls"
import type { AnimalAge, AnimalNote, AnimalRecord } from "../stops"
import { groundHeight, type Obstacle } from "./site"

/** Fine enough that visitors can walk right up to them. */
const specs = (fine: number) => {
  const doe = { species: "goat", udder: true } as const
  return {
    alert: {
      ...doe,
      pose: "alert",
      headYaw: 0.62,
      ears: "lop",
      horns: 0.13,
      beard: 0.7,
      stride: 0.35,
      cell: fine,
    },
    graze: {
      ...doe,
      pose: "graze",
      headYaw: 0.25,
      ears: "erect",
      horns: 0,
      beard: 0.5,
      stride: 0.55,
      cell: fine,
    },
    stand: {
      ...doe,
      pose: "stand",
      headYaw: 0.35,
      ears: "erect",
      horns: 0.15,
      beard: 0.6,
      stride: 0.7,
      cell: fine * 1.15,
    },
    penned: {
      ...doe,
      pose: "stand",
      headYaw: 0.2,
      ears: "lop",
      horns: 0.12,
      beard: 0.5,
      stride: 0.2,
      cell: fine * 1.35,
    },
    buck: {
      species: "goat",
      pose: "alert",
      headYaw: -0.4,
      ears: "lop",
      horns: 0.26,
      beard: 1,
      udder: false,
      stride: 0.25,
      cell: fine * 1.1,
    },
    sheepGraze: { species: "sheep", grazing: true, cell: fine * 1.25 },
    sheepUp: { species: "sheep", grazing: false, cell: fine * 1.25 },
    cow: { species: "cow", cell: fine * 1.75 },
  } satisfies Record<string, AnimalSpec>
}

type Pose = keyof ReturnType<typeof specs>

type Resident = {
  pose: Pose
  coat: Coat
  x: number
  z: number
  yaw: number
  scale: number
  record: AnimalRecord
  lift?: number
  /** At the feed barrier there is little room to look about. */
  hemmedIn?: boolean
  /** Lives in the barn: at the barrier in front, or deeper inside. */
  housed?: "front" | "deep"
}

const { etawa, saanen, bay, wool, ongole } = COATS
const kid = 0.6
const brown: Coat = {
  base: "#7d4a28",
  marking: "#24160d",
  pattern: 2,
  seed: 0.35,
}

const goat = (
  tag: string,
  breed: AnimalRecord["breed"],
  sex: AnimalRecord["sex"],
  age: AnimalAge,
  kilos: number,
  note: AnimalNote
): AnimalRecord => ({ tag, species: "goat", breed, sex, age, kilos, note })
const sheep = (
  tag: string,
  sex: AnimalRecord["sex"],
  age: AnimalAge,
  kilos: number,
  note: AnimalNote
): AnimalRecord => ({
  tag,
  species: "sheep",
  breed: "thinTailed",
  sex,
  age,
  kilos,
  note,
})
const cattle = (
  tag: string,
  breed: AnimalRecord["breed"],
  age: AnimalAge,
  kilos: number,
  note: AnimalNote
): AnimalRecord => ({
  tag,
  species: "cattle",
  breed,
  sex: "bull",
  age,
  kilos,
  note,
})
const milked = (litres: number): AnimalNote => ({ kind: "milk", litres })

const RESIDENTS: Resident[] = [
  // The herd by the track, as the landing page frames it.
  {
    pose: "alert",
    coat: etawa,
    x: 1.95,
    z: -7.3,
    yaw: Math.PI + 0.42,
    scale: 1.12,
    record: goat(
      "AF-0142",
      "etawa",
      "doe",
      { years: 3, months: 2 },
      61,
      milked(1.8)
    ),
  },
  {
    pose: "graze",
    coat: saanen,
    x: 3.35,
    z: -7.55,
    yaw: Math.PI - 0.5,
    scale: 1.02,
    record: goat("AF-0118", "saanen", "doe", { years: 4 }, 58, milked(2.4)),
  },
  {
    pose: "alert",
    coat: { ...etawa, seed: 0.71 },
    x: 1.15,
    z: -8,
    yaw: Math.PI + 0.3,
    scale: kid,
    record: goat("AF-0231", "etawa", "kid", { months: 4 }, 14, {
      kind: "dam",
      tag: "AF-0142",
    }),
  },
  {
    pose: "stand",
    coat: bay,
    x: 1.55,
    z: -11.9,
    yaw: 0.35,
    scale: 1,
    record: goat("AF-0107", "etawaCross", "doe", { years: 5 }, 52, {
      kind: "vaccinated",
    }),
  },
  {
    pose: "graze",
    coat: { ...etawa, seed: 0.52, marking: "#5b3018" },
    x: 5.6,
    z: -13.2,
    yaw: 0.4,
    scale: 1,
    record: goat(
      "AF-0163",
      "etawa",
      "doe",
      { years: 2, months: 7 },
      49,
      milked(1.5)
    ),
  },
  {
    pose: "stand",
    coat: saanen,
    x: 4.5,
    z: -15.6,
    yaw: Math.PI - 0.3,
    scale: 1,
    record: goat(
      "AF-0125",
      "saanen",
      "doe",
      { years: 3, months: 8 },
      56,
      milked(2.1)
    ),
  },
  {
    pose: "sheepGraze",
    coat: wool,
    x: 7.1,
    z: -14.4,
    yaw: 2.6,
    scale: 0.98,
    record: sheep("AF-0304", "ewe", { years: 2 }, 31, {
      kind: "pasture",
      name: "B",
    }),
  },
  {
    pose: "sheepUp",
    coat: { ...wool, seed: 0.5 },
    x: 6.4,
    z: -15.6,
    yaw: 0.5,
    scale: 0.95,
    record: sheep("AF-0309", "ewe", { years: 1, months: 6 }, 28, {
      kind: "pasture",
      name: "B",
    }),
  },
  {
    pose: "sheepGraze",
    coat: { ...wool, seed: 0.9 },
    x: 8.3,
    z: -15.9,
    yaw: -0.4,
    scale: 0.92,
    record: sheep("AF-0312", "ram", { years: 1, months: 9 }, 36, {
      kind: "pasture",
      name: "B",
    }),
  },
  {
    pose: "cow",
    coat: ongole,
    x: 4.5,
    z: -19.4,
    yaw: 0.12,
    scale: 1,
    record: cattle("AF-0402", "ongole", { years: 2, months: 4 }, 382, {
      kind: "gain",
      kilos: 0.6,
    }),
  },
  // Resting around the shade tree in the west pasture.
  {
    pose: "stand",
    coat: { ...etawa, seed: 0.33 },
    x: -9.4,
    z: 0.4,
    yaw: 2.6,
    scale: 1.04,
    record: goat("AF-0151", "etawa", "doe", { years: 3 }, 57, milked(1.7)),
  },
  {
    pose: "graze",
    coat: bay,
    x: -13.9,
    z: 0.9,
    yaw: 0.7,
    scale: 0.98,
    record: goat(
      "AF-0172",
      "etawaCross",
      "doe",
      { years: 2, months: 3 },
      47,
      milked(1.3)
    ),
  },
  {
    pose: "alert",
    coat: { ...saanen, seed: 0.77 },
    x: -10.3,
    z: -4.1,
    yaw: -0.6,
    scale: 1,
    record: goat(
      "AF-0133",
      "saanen",
      "doe",
      { years: 4, months: 5 },
      60,
      milked(2.6)
    ),
  },
  {
    pose: "stand",
    coat: { ...etawa, seed: 0.93 },
    x: -9.1,
    z: -0.7,
    yaw: 2.2,
    scale: 0.55,
    record: goat("AF-0236", "etawa", "kid", { months: 3 }, 12, {
      kind: "dam",
      tag: "AF-0151",
    }),
  },
  {
    pose: "sheepGraze",
    coat: { ...wool, seed: 0.31 },
    x: -5.4,
    z: 6.2,
    yaw: 1.2,
    scale: 1,
    record: sheep("AF-0318", "ewe", { years: 3 }, 34, {
      kind: "pasture",
      name: "A",
    }),
  },
  {
    pose: "sheepUp",
    coat: { ...wool, seed: 0.64 },
    x: -6.8,
    z: 7.1,
    yaw: -0.3,
    scale: 0.97,
    record: sheep("AF-0320", "ewe", { years: 2, months: 2 }, 32, {
      kind: "pasture",
      name: "A",
    }),
  },
  {
    pose: "sheepGraze",
    coat: { ...wool, seed: 0.12 },
    x: -17.2,
    z: 5.6,
    yaw: 2.9,
    scale: 0.95,
    record: sheep("AF-0325", "ram", { years: 2 }, 39, {
      kind: "pasture",
      name: "A",
    }),
  },
  // For sale in the QurbanFest pen.
  {
    pose: "cow",
    coat: { ...ongole, seed: 0.42 },
    x: 13.3,
    z: -8.2,
    yaw: 2.75,
    scale: 1.05,
    record: cattle("QF-0011", "ongole", { years: 3, months: 1 }, 441, {
      kind: "verified",
    }),
  },
  {
    pose: "cow",
    coat: brown,
    x: 15.6,
    z: -5.9,
    yaw: 3.35,
    scale: 0.98,
    record: cattle("QF-0014", "limousinCross", { years: 2, months: 9 }, 468, {
      kind: "verified",
    }),
  },
  {
    pose: "buck",
    coat: { ...etawa, seed: 0.58, marking: "#23130b" },
    x: 12,
    z: -5.6,
    yaw: 2.9,
    scale: 1.16,
    record: goat("QF-0027", "etawa", "buck", { years: 2, months: 1 }, 68, {
      kind: "verified",
    }),
  },
  {
    pose: "buck",
    coat: { ...bay, seed: 0.22 },
    x: 12.9,
    z: -4.4,
    yaw: -2.5,
    scale: 1.06,
    record: goat(
      "QF-0031",
      "etawaCross",
      "buck",
      { years: 1, months: 11 },
      54,
      { kind: "verified" }
    ),
  },
  {
    pose: "sheepUp",
    coat: { ...wool, seed: 0.81 },
    x: 11.7,
    z: -7.1,
    yaw: 3.5,
    scale: 1.04,
    record: sheep("QF-0042", "ram", { years: 1, months: 8 }, 38, {
      kind: "verified",
    }),
  },
  {
    pose: "sheepGraze",
    coat: { ...wool, seed: 0.27 },
    x: 16.6,
    z: -8.6,
    yaw: 1.1,
    scale: 1.02,
    record: sheep("QF-0045", "ram", { years: 1, months: 10 }, 41, {
      kind: "verified",
    }),
  },
]

// The milking herd at the feed barrier, with just enough room to turn a head.
for (const [i, lx] of [-4.7, -3.1, -1.9, 0.6, 2.2, 3.9].entries()) {
  const [x, z] = barnToWorld(lx, 1.96)
  const breed = i % 3 === 1 ? "etawaCross" : i % 3 ? "etawa" : "saanen"
  RESIDENTS.push({
    pose: "penned",
    coat: i % 3 === 1 ? bay : i % 3 ? { ...etawa, seed: i * 0.21 } : saanen,
    x,
    z,
    yaw: -Math.PI / 2 - 0.24 + (i % 2 ? 0.16 : -0.12),
    scale: 1,
    hemmedIn: true,
    housed: "front",
    lift: groundHeight(BARN.x, BARN.z + 1) + 0.93 - groundHeight(x, z),
    record: goat(
      `AF-01${80 + i}`,
      breed,
      "doe",
      { years: 2 + (i % 4) },
      48 + i * 2,
      milked(1.4 + i * 0.2)
    ),
  })
}

/** Litres this morning, for the board on the barn's end wall. */
export const MILK_LOG: MilkLog = RESIDENTS.flatMap(({ hemmedIn, record }) =>
  hemmedIn && record.note.kind === "milk"
    ? { tag: record.tag, litres: record.note.litres }
    : []
)

// The back row looks out over the aisle, where the visitors come by.
const inCage = (
  pose: Pose,
  coat: Coat,
  [lx, lz]: [x: number, z: number],
  turn: number,
  scale: number,
  record: AnimalRecord,
  height = STALLS.floor - 0.02
) => {
  const [x, z] = barnToWorld(lx, lz)
  RESIDENTS.push({
    pose,
    coat,
    x,
    z,
    yaw: BARN.yaw - Math.PI / 2 + turn,
    scale,
    housed: "deep",
    lift: groundHeight(BARN.x, BARN.z + 1) + height - groundHeight(x, z),
    record,
  })
}
const cage = (number: number): AnimalNote => ({ kind: "cage", number })
inCage(
  "alert",
  { ...etawa, seed: 0.27 },
  [-5.1, -1.82],
  0.12,
  1.04,
  goat("AF-0190", "etawa", "doe", { years: 3, months: 4 }, 59, cage(6))
)
inCage(
  "stand",
  { ...saanen, seed: 0.2 },
  [-4.1, -1.9],
  -0.2,
  0.98,
  goat("AF-0191", "saanen", "doe", { years: 2, months: 8 }, 53, cage(6))
)
inCage(
  "penned",
  { ...etawa, seed: 0.83, marking: "#5b3018" },
  [-2.95, -1.86],
  0.24,
  1,
  goat("AF-0193", "etawa", "doe", { years: 4, months: 1 }, 57, cage(7))
)
for (const [i, [lx, lz, turn, scale]] of [
  [-2.2, -1.62, -0.35, 0.5],
  [-1.72, -1.75, 0.3, 0.47],
  [-2.05, -2.25, 1.5, 0.48],
].entries())
  inCage(
    i === 1 ? "penned" : "alert",
    { ...etawa, seed: 0.41 + i * 0.17, marking: i ? "#5b3018" : etawa.marking },
    [lx, lz],
    turn,
    scale,
    goat(`AF-024${i}`, "etawa", "kid", { weeks: 5 }, 8 + i, {
      kind: "dam",
      tag: "AF-0193",
    })
  )
inCage(
  "buck",
  { ...etawa, seed: 0.66 },
  [0.1, -1.84],
  -0.1,
  1.14,
  goat("AF-0100", "etawa", "buck", { years: 4, months: 6 }, 82, cage(8))
)
inCage(
  "alert",
  { ...bay, seed: 0.6 },
  [1.85, -1.84],
  0.16,
  1,
  goat("AF-0195", "etawaCross", "doe", { years: 2, months: 5 }, 50, cage(9))
)
inCage(
  "penned",
  { ...saanen, seed: 0.5 },
  [2.85, -1.88],
  -0.14,
  1,
  goat("AF-0196", "saanen", "doe", { years: 3, months: 9 }, 58, cage(9))
)
inCage(
  "stand",
  { ...saanen, seed: 0.9 },
  [MILKING_STAND.x, MILKING_STAND.z],
  Math.PI / 2,
  0.98,
  goat("AF-0121", "saanen", "doe", { years: 4, months: 3 }, 60, milked(2.6)),
  MILKING_STAND.top
)

type Living = {
  housed: Resident["housed"]
  motion: AnimalMotion
  record: AnimalRecord
  center: THREE.Vector3
  radius: number
  headYaw: number
  fine: THREE.BufferGeometry
  coarse: THREE.BufferGeometry
  attention: number
}

/** Beyond this many metres an animal looks the same with a fifth of the detail. */
const FINE_UNTIL = 6

export type Herd = Awaited<ReturnType<typeof createHerd>>

export async function createHerd(
  ctx: SceneContext,
  options: { calm: boolean },
  signal: AbortSignal
) {
  const { calm } = options
  const plans = specs(ctx.detail > 0.5 ? 0.0112 : 0.0145)
  const bodies = await sculptAnimals(ctx.bin, plans, signal)
  if (signal.aborted) return null
  const group = new THREE.Group()
  const obstacles: Obstacle[] = []
  const living: Living[] = RESIDENTS.map((one, i) => {
    const geometry = bodies[one.pose]
    const grazing = one.pose === "graze" || one.pose === "sheepGraze"
    const cow = one.pose === "cow"
    const motion = createAnimal(ctx, geometry, one.coat, i * 1.37, {
      kind: cow ? "cow" : one.pose.startsWith("sheep") ? "sheep" : "goat",
      grazing,
      lively: one.scale < 0.7 ? 1.5 : one.hemmedIn ? 0.5 : one.housed ? 0.7 : 1,
    })
    const y = groundHeight(one.x, one.z) + (one.lift ?? 0) - 0.008
    motion.mesh.position.set(one.x, y, one.z)
    motion.mesh.rotation.y = one.yaw
    motion.mesh.scale.setScalar(one.scale)
    motion.mesh.traverse((part) => {
      const { geometry } = part as THREE.Mesh
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      part.frustumCulled = true
    })
    group.add(motion.mesh)
    const [fx, fz] = [Math.cos(one.yaw), -Math.sin(one.yaw)]
    const size = one.scale * (cow ? 1.7 : 1)
    if (!one.lift)
      for (const along of cow ? [-0.45, 0.1, 0.6] : [-0.22, 0.24])
        obstacles.push({
          x: one.x + fx * along * size,
          z: one.z + fz * along * size,
          r: (cow ? 0.3 : 0.24) * size + 0.12,
        })
    const plan = plans[one.pose]
    return {
      housed: one.housed,
      motion,
      record: one.record,
      center: new THREE.Vector3(
        one.x + fx * 0.06,
        y + 0.56 * size,
        one.z + fz * 0.06
      ),
      radius: (cow ? 0.66 : 0.56) * size,
      headYaw:
        "headYaw" in plan
          ? plan.headYaw
          : plan.species === "sheep"
            ? -0.5
            : -0.55,
      fine: geometry,
      coarse: geometry.userData.caster as THREE.BufferGeometry,
      attention: 0,
    }
  })

  const toEye = new THREE.Vector3()
  return {
    group,
    obstacles,
    /** `lens` is how much the view is widened; zooming in asks for detail. */
    update(time: number, dt: number, eye: THREE.Vector3, lens: number) {
      for (const one of living) {
        const { mesh, move } = one.motion
        toEye.subVectors(eye, mesh.position)
        const away = Math.hypot(toEye.x, toEye.z)
        // Some slack, so standing right on the line doesn't flip back and forth.
        const reach = mesh.geometry === one.fine ? FINE_UNTIL + 0.6 : FINE_UNTIL
        mesh.geometry = away * lens > reach ? one.coarse : one.fine
        // The back row can't be seen from out in the pasture.
        mesh.visible = one.housed !== "deep" || away < 15
        if (away > 45 || !mesh.visible) continue
        animateAnimal(one.motion, time, calm)
        // Curious animals turn their heads towards someone close by, unless
        // there is grass to eat.
        const { headUp } = one.motion
        const bearing = Math.atan2(-toEye.z, toEye.x) - mesh.rotation.y
        const turn = Math.atan2(Math.sin(bearing), Math.cos(bearing))
        const notice =
          away < 7.5 && Math.abs(turn) < 1.9 && headUp > 0.7 ? 1 : 0
        one.attention += (notice - one.attention) * Math.min(1, dt * 1.6)
        const wanted = Math.max(-1.05, Math.min(1.05, turn)) - one.headYaw
        move.y += (wanted - move.y) * one.attention * headUp * 0.85
      }
    },
    /** The animal under a ray, if any is close enough to read its tag. */
    pick(ray: THREE.Ray) {
      let best: Living | null = null
      let bestAway = 14
      const nearest = new THREE.Vector3()
      for (const one of living) {
        ray.closestPointToPoint(one.center, nearest)
        if (nearest.distanceTo(one.center) > one.radius) continue
        const away = ray.origin.distanceTo(one.center)
        if (away < bestAway) {
          best = one
          bestAway = away
        }
      }
      return (
        best && {
          record: best.record,
          away: bestAway,
          housed: best.housed !== undefined,
        }
      )
    },
  }
}
