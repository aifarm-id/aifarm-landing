import type {
  AnimalAge,
  AnimalNote,
  AnimalRecord,
  StopId,
} from "@/explore/stops"
import type { StallWords } from "@/scene/stalls"

type StopText = {
  label: string
  title: string
  text: string
  points: string[]
  action: string
  /** Names the way to the next stop, where there is one. */
  next?: string
}

type Row = [name: string, value: string]

export type ExploreText = {
  meta: { title: string; description: string }
  heading: string
  back: string
  backButton: string
  showControls: string
  fullScreen: string
  leaveFullScreen: string
  places: string
  loading: string
  unsupported: { title: string; text: string }
  /** What the WhatsApp button at the village lane sends. */
  message: string
  stops: Record<StopId, StopText>
  record: {
    badge: string
    breed: string
    sex: string
    age: string
    weight: string
    species: Record<AnimalRecord["species"], string>
    breeds: Record<AnimalRecord["breed"], string>
    sexes: Record<AnimalRecord["sex"], string>
    ageOf: (age: AnimalAge) => string
    note: (note: AnimalNote) => Row
  }
  cat: { title: string; facts: Row[]; call: string }
  controls: { mouse: Row[]; touch: Row[]; fullScreen: string }
  /** Painted on the signs inside the barn. */
  signs: StallWords
}

export const en: ExploreText = {
  meta: {
    title: "Walk around the farm | Aifarm",
    description:
      "Explore a 3D dairy farm in Yogyakarta: scan goat ear tags, visit the milk tank and corn field, and see how Aifarm, Aifarm Grow and QurbanFest work together.",
  },
  heading: "Walk around the Aifarm farm",
  back: "Back to the website: ",
  backButton: "Back to the website",
  showControls: "Show controls",
  fullScreen: "Full screen",
  leaveFullScreen: "Leave full screen",
  places: "Places on the farm",
  loading: "Getting the farm ready",
  unsupported: {
    title: "This browser can't open the 3D farm",
    text: "Try a recent version of Chrome, Edge, Safari or Firefox with hardware acceleration turned on.",
  },
  message:
    "Hello Aifarm, I walked around the 3D farm and would like to know more.",
  stops: {
    herd: {
      label: "Herd",
      title: "Every goat has a tag",
      text: "Each yellow ear tag carries a QR code that opens the animal's record in Aifarm. Pick any animal here to see an example.",
      points: [
        "Weights, treatments and vaccinations logged from the pen",
        "Family tree and certificate for each animal",
      ],
      action: "Open Aifarm",
    },
    field: {
      label: "Corn field",
      title: "Plan the feed crop",
      text: "Aifarm Grow runs corn and forage plantings from your phone, even with no signal. The mast sends air and soil readings.",
      points: [
        "What to do each day after planting",
        "Growth tracking from the weather",
        "Cash book with receipt photos",
      ],
      action: "Open Aifarm Grow",
    },
    milk: {
      label: "Milk tank",
      title: "Keep milk between 4 and 7 °C",
      text: "Raw milk is chilled here before pick-up. Aifarm follows each batch through chilled transport, lab tests and payment.",
      points: [
        "24-hour pick-up window",
        "Lab tests for pH, fat and bacteria",
        "Farmers paid by milk grade",
      ],
      action: "Open Aifarm",
    },
    barn: {
      label: "Barn",
      title: "Feed by the numbers",
      text: "Staff record what each cage was fed and what was left over. Go up the ramp at the left end to see the cages from inside.",
      points: [
        "A feed recipe for each cage",
        "Alerts for low or expiring stock",
      ],
      action: "Open Aifarm",
      next: "Step inside",
    },
    inside: {
      label: "Inside barn",
      title: "Milk, logged goat by goat",
      text: "Every cage has a number and every goat has a tag. Staff log each milking by ear tag, or with milking sensors. Pick a goat to see an example.",
      points: [
        "Milk rankings across the herd",
        "Feed given and left over, cage by cage",
      ],
      action: "Open Aifarm",
    },
    qurban: {
      label: "QurbanFest",
      title: "Sell straight to the buyer",
      text: "Goats, sheep and cattle ready for qurban are verified, then listed on QurbanFest, so buyers deal with the farm directly.",
      points: ["Verified animals only", "Direct farm-to-buyer sales"],
      action: "Open QurbanFest",
    },
    lane: {
      label: "Village lane",
      title: "Made in Yogyakarta",
      text: "Merapi to the north, rice paddies to the south. Aifarm is built here, alongside the farms that use it.",
      points: [],
      action: "Talk on WhatsApp",
    },
  },
  record: {
    badge: "Example record",
    breed: "Breed",
    sex: "Sex",
    age: "Age",
    weight: "Weight",
    species: { goat: "Goat", sheep: "Sheep", cattle: "Cattle" },
    breeds: {
      etawa: "Etawa",
      etawaCross: "Etawa cross",
      saanen: "Saanen",
      thinTailed: "Thin-tailed",
      ongole: "Ongole",
      limousinCross: "Limousin cross",
    },
    sexes: {
      doe: "Doe",
      buck: "Buck",
      kid: "Kid",
      ewe: "Ewe",
      ram: "Ram",
      bull: "Bull",
    },
    ageOf: ({ years, months, weeks }) =>
      [years && `${years} yr`, months && `${months} mo`, weeks && `${weeks} wk`]
        .filter(Boolean)
        .join(" "),
    note: (note) => {
      switch (note.kind) {
        case "milk":
          return ["Last milking", `${note.litres.toFixed(1)} L`]
        case "dam":
          return ["Dam", note.tag]
        case "vaccinated":
          return ["Last vaccination", "Logged"]
        case "cage":
          return ["Cage", `Cage ${note.number}`]
        case "pasture":
          return ["Cage", `Pasture ${note.name}`]
        case "gain":
          return ["Weight gain", `+${note.kilos} kg a day`]
        case "verified":
          return ["Status", "Verified for sale"]
      }
    },
  },
  cat: {
    title: "Oyen, the farm cat",
    facts: [
      ["Breed", "Kampung cat"],
      ["Weight", "9.4 kg, mostly fluff"],
      ["Job", "Mice in the feed store"],
      ["Ear tag", "Refused"],
      ["For sale", "Never"],
    ],
    call: "Call Oyen over",
  },
  controls: {
    mouse: [
      ["Look", "Drag"],
      ["Walk", "Click the ground, or W A S D"],
      ["Run", "Hold Shift"],
      ["Zoom", "Scroll"],
      ["Read a tag", "Click an animal"],
    ],
    touch: [
      ["Look", "Drag anywhere"],
      ["Walk", "Tap the ground, or use the stick"],
      ["Read a tag", "Tap an animal"],
    ],
    fullScreen: "Full screen",
  },
  signs: {
    cage: "Cage",
    milking: "Morning milking",
    example: "Example figures",
    total: "Total",
    litres: (litres) => `${litres.toFixed(1)} L`,
  },
}
