import { BARN, barnToWorld } from "@/scene/layout"

/** Places worth stopping at. What each one says is in `i18n/explore`. */

export type StopId =
  "herd" | "field" | "milk" | "barn" | "inside" | "qurban" | "lane"

export type Stop = {
  id: StopId
  /** What its button opens. Without one, that is a WhatsApp chat. */
  href?: string
  /** Another stop this one leads to. */
  next?: StopId
  /** Where the visitor stands, and what they face (x, height off the floor, z). */
  stand: [number, number]
  look: [number, number, number]
  /** Where the floating marker sits (x, height, z). */
  marker: [number, number, number]
  /** The card opens within this many metres of `stand`. */
  radius: number
}

export type AnimalAge = { years?: number; months?: number; weeks?: number }

/** The last line of a record: whatever matters most for that animal. */
export type AnimalNote =
  | { kind: "milk"; litres: number }
  | { kind: "dam"; tag: string }
  | { kind: "vaccinated" }
  | { kind: "cage"; number: number }
  | { kind: "pasture"; name: string }
  | { kind: "gain"; kilos: number }
  | { kind: "verified" }

export type AnimalRecord = {
  tag: string
  species: "goat" | "sheep" | "cattle"
  breed:
    | "etawa"
    | "etawaCross"
    | "saanen"
    | "thinTailed"
    | "ongole"
    | "limousinCross"
  sex: "doe" | "buck" | "kid" | "ewe" | "ram" | "bull"
  age: AnimalAge
  kilos: number
  note: AnimalNote
}

const AIFARM = "https://app.aifarm.id"

const doorX = -BARN.length / 2
const [aisleX, aisleZ] = barnToWorld(doorX + 1.5, 0.1)
const [facingX, facingZ] = barnToWorld(0.3, -0.36)
const [rampX, rampZ] = barnToWorld(doorX - 1.2, 0)

export const STOPS: Stop[] = [
  {
    id: "herd",
    href: AIFARM,
    stand: [0.55, -4.3],
    look: [2.3, 0.8, -7.6],
    marker: [2.3, 1.75, -7.4],
    radius: 3.6,
  },
  {
    id: "field",
    href: "https://grow.aifarm.id",
    stand: [2.75, -9.7],
    look: [-0.1, 1.55, -13.4],
    marker: [0.78, 3.1, -12.5],
    radius: 3,
  },
  {
    id: "milk",
    href: AIFARM,
    stand: [7.3, -18.05],
    look: [8.15, 1.1, -20.4],
    marker: [8.5, 2.35, -20.4],
    radius: 2.2,
  },
  {
    id: "barn",
    href: AIFARM,
    next: "inside",
    stand: [11.3, -19.6],
    look: [11.45, 0.55, -23.3],
    marker: [13.6, 3.3, -22.6],
    radius: 2.9,
  },
  {
    id: "inside",
    href: AIFARM,
    stand: [aisleX, aisleZ],
    look: [facingX, 1.2, facingZ],
    marker: [rampX, 2.9, rampZ],
    // The engine keeps this one open anywhere between the barn's walls.
    radius: 0,
  },
  {
    id: "qurban",
    href: "https://qurbanfest.aifarm.id",
    stand: [6.1, -5.1],
    look: [12, 1.9, -6.8],
    marker: [10.4, 3.85, -6.6],
    radius: 3,
  },
  {
    id: "lane",
    stand: [1.6, 15.7],
    look: [-9, -0.4, 40],
    marker: [0.75, 3.7, 13.4],
    radius: 2.6,
  },
]
