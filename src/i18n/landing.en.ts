export const en = {
  meta: {
    title: "Aifarm: apps for goat farms, crops, and Qurban sales",
    description:
      "Simple apps for Indonesian farmers. Keep goat and milk records in Aifarm, plan crops offline in Aifarm Grow, and sell Qurban animals on QurbanFest. Free for up to 50 goats.",
  },
  header: {
    home: "Aifarm home",
    primary: "Primary",
    mobile: "Mobile",
    openMenu: "Open navigation menu",
    about: "Apps for goat farms, crops, and Qurban sales.",
    links: {
      press: "Press",
      products: "Apps",
      operations: "Features",
      pricing: "Pricing",
      contact: "Contact",
    },
  },
  hero: {
    title: "Run your goat farm, grow your feed, sell your livestock.",
    text: "Aifarm makes simple apps for Indonesian farmers. Start free with up to 50 goats.",
    start: "Start free",
    message:
      "Hello Aifarm, I would like a walkthrough of Aifarm, Aifarm Grow, and QurbanFest.",
    aifarm: "Goat farm app",
    grow: "Crop app",
    qurbanfest: "Qurban market",
    explore: "Walk around the farm in 3D",
  },
  partners: {
    label: "Recognition & Ecosystem",
    title: "Backed by Indonesian incubators, institutions, and media",
  },
  press: {
    label: "Press & Milestones",
    title: "Best of The Best Startup at Telkomsel NextDev 2024",
    alt: "The Aifarm team on stage at the 9th NextDev Summit",
    text: "Awarded in the Digital Food Ecosystem track. Our team then joined a technology study trip to Rotterdam, Delft, Amsterdam, and Paris.",
    telkomsel: "Read on Telkomsel",
    nextdev: "Read on NextDev",
    europe: "Europe trip",
    articles: {
      kumparan: {
        title: "Best startup at Telkomsel NextDev Summit 2024",
        alt: "Aifarm booth with chilled goat milk products",
      },
      radar: {
        title: "Keeping livestock records in one app",
        alt: "Co-founder M. Rizky Pratama holding a phone with the Aifarm app",
      },
      ugm: {
        title: "Raising national meat and milk production",
        alt: "Cattle feeding in an Indonesian barn",
      },
      rbtv: {
        title: "Using AI for sustainable dairy goats",
        alt: "CTO and co-founder Ariefan Dipokusumo Wibowo on RBTV Startup Klinik",
      },
    },
  },
  products: {
    label: "Our apps",
    title: "One app for each part of the farm",
    openWeb: "Open web app",
    aifarm: {
      alt: "Goats with yellow ear tags in front of the barn",
      text: "Keep a record for every goat, from feed to milk.",
      points: [
        "Scan an ear tag to open a goat's record",
        "Track feed, stock, and expiry dates",
        "Get paid by milk grade",
      ],
    },
    grow: {
      alt: "A corn field with a small weather station",
      text: "Plan and track your crops, even with no signal.",
      points: [
        "Know what to do each day after planting",
        "See weather, air, and soil readings",
        "Save receipts and watch your budget",
      ],
    },
    qurbanfest: {
      alt: "Cattle, goats, and sheep in a pen under a QurbanFest banner",
      text: "Qurban animals, straight from the farm.",
      points: [
        "Checked animals that meet Qurban rules",
        "Buy a whole animal or 1/7 of a cow",
        "Pay online and follow the delivery",
      ],
    },
  },
  features: {
    label: "Inside the apps",
    title: "What you see every day",
    herd: {
      tab: "Goats",
      title: "Every goat has its own record",
      text: "Scan the ear tag with your phone. No more paper sheets in the barn.",
      points: [
        "Weight and health history",
        "Family tree and certificate",
        "Separate access for owners, vets, and staff",
      ],
    },
    feed: {
      tab: "Feed",
      title: "Know what each cage eats",
      text: "Log what you give and what is left over, so less feed is wasted.",
      points: [
        "A feed recipe for each cage",
        "Feed and medicine stock",
        "Alerts for low or expiring stock",
      ],
    },
    milking: {
      tab: "Milk",
      title: "See which goats give the most milk",
      text: "Type it in at milking time, or let a milking sensor measure it.",
      points: [
        "Milk per goat, every milking",
        "Ranking for the whole herd",
        "Reports you can download",
      ],
    },
    supply: {
      tab: "Quality",
      title: "Kept cold, tested, and paid by grade",
      text: "Follow each batch from pick-up to payment.",
      points: [
        "Picked up within 24 hours",
        "Grade A, B, or C from lab tests",
        "Cheese ageing, batch by batch",
      ],
    },
    grow: {
      tab: "Crops",
      title: "Your planting plan, even offline",
      text: "Aifarm Grow shows what to do each day and what you have spent.",
      points: [
        "Planting guide with doses per hectare",
        "Shopping list for seed and fertiliser",
        "Invite your team on WhatsApp",
      ],
    },
  },
  /** The small pictures beside the features. Their figures are made up. */
  examples: {
    badge: "Example",
    goat: {
      title: "Goat AF-0142",
      note: "Etawa doe, 3 yr 2 mo",
      alt: "Brown and white goat with a yellow tag in each ear",
      scan: "Scan to open",
      facts: [
        ["Weight", "61 kg"],
        ["Last milking", "1.8 L"],
        ["Vaccines", "Up to date"],
      ],
      mother: "Mother",
      father: "Father",
      self: "This goat",
      kid: "Kid",
    },
    feed: {
      title: "Feed today",
      note: "48 kg given, 7.5 kg left over",
      eaten: "Eaten",
      leftOver: "Left over",
      cage: "Cage",
      left: (kilos: number) => `${kilos} kg left`,
      corn: ["Corn feed", "12 days left"],
      salt: ["Mineral salt", "Running low"],
      vaccine: ["Vaccine", "Expires in 9 days"],
    },
    milk: {
      title: "This morning's milk",
      note: "11.4 L from 6 goats",
      litres: (litres: number) => `${litres.toFixed(1)} L`,
    },
    batch: {
      title: "Milk batch",
      note: "Picked up 6 hours ago",
      temperature: "Milk temperature",
      now: "4.8 °C",
      range: "4 to 7 °C",
      alert: "10 °C alert",
      tests: [
        ["pH", "6.7", "6.6 to 6.8"],
        ["Fat", "3.8%", "3.5% or more"],
        ["Bacteria", "60,000", "100,000 or less"],
      ],
      grade: "Grade A",
      paid: "Payment approved",
    },
    crop: {
      title: "Corn, north field",
      day: (today: number, season: number) => `Day ${today} of ${season}`,
      stages: ["Plant", "Grow", "Flower", "Harvest"],
      toDo: "To do today",
      done: "Second fertiliser",
      tasks: ["Check for pests", "Water the east side"],
      budget: "Budget used",
      costs: ["Seed", "Labour", "Fertiliser"],
      almostSpent: "Almost used up",
      offline: "No signal. Saved on your phone, sent later.",
    },
  },
  supply: {
    label: "How it connects",
    title: "From feed to sale",
    partner: "Partner with us",
    message:
      "Hello Aifarm, I want to discuss Aifarm, Aifarm Grow, QR ear tags, and milk supply partnerships.",
    see: "See in 3D",
    field: {
      title: "Grow the feed",
      text: "Corn and forage, planned in Aifarm Grow.",
      alt: "Rows of corn grown for feed",
    },
    inside: {
      title: "Feed and milk",
      text: "Every goat logged by its ear tag.",
      alt: "Goats in numbered cages along the barn aisle",
    },
    milk: {
      title: "Chill and test",
      text: "Kept at 4 to 7\u00a0°C and graded within 24 hours.",
      alt: "A steel milk tank showing 4.2 °C",
    },
    qurban: {
      title: "Sell",
      text: "Milk to dairy factories, animals on QurbanFest.",
      alt: "Animals for sale under a QurbanFest banner",
    },
  },
  pricing: {
    label: "Pricing",
    title: "Start free. Pay as your herd grows.",
    cycle: "Billing cycle",
    monthly: "Monthly",
    annual: "Yearly (save 20%)",
    free: "Free",
    perMonth: "/ month",
    perYear: "/ year",
    billedYearly: (price: string) => `${price} a month, billed yearly`,
    recommended: "Recommended",
    starter: {
      limits: "Up to 50 goats, 3 users",
      features: [
        "Records for goats and cages",
        "Daily milk and weight",
        "Feed and medicine stock",
      ],
      action: "Start free",
    },
    pro: {
      limits: "Up to 500 goats, 10 users",
      features: [
        "Everything in Starter",
        "Milk grading",
        "Milk and weight charts",
        "Advice from livestock specialists",
      ],
      action: "Choose Pro",
    },
    enterprise: {
      limits: "Unlimited goats and users",
      features: [
        "Everything in Pro",
        "More than one farm",
        "Automatic milking sensors",
        "Priority support and help setting up",
      ],
      action: "Talk to us",
      message:
        "Hello Aifarm, I would like to discuss the Enterprise plan for our farm.",
    },
    addOns: "Add-ons",
    tag: {
      name: "QR ear tag",
      price: "Rp 15.000 each",
      detail: "Scan it to open that goat's record.",
      action: "Order tags",
      message: "Hello Aifarm, I want to order Unique QR Ear Tags.",
    },
    sensor: {
      name: "Milking sensor",
      price: "Ask for a price",
      detail: "Measures milk amount and quality for you.",
      action: "Ask for a price",
      message: "Hello Aifarm, I would like details on the IoT Milking System.",
    },
    milk: {
      name: "Sell your goat milk",
      price: "By agreement",
      detail: "We collect it chilled for partner factories.",
      action: "Become a supplier",
      message: "Hello Aifarm, I want to apply for goat milk market access.",
    },
  },
  contact: {
    label: "Contact",
    title: "Talk to our team in Yogyakarta",
    text: "See a demo, order ear tags, or sell your goat milk through us.",
    android: "Android app",
    web: "Web app",
  },
}

export type LandingText = typeof en
