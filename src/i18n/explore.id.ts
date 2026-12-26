import type { ExploreText } from "./explore.en"

const comma = (value: number, digits?: number) =>
  value.toLocaleString("id-ID", { minimumFractionDigits: digits })

export const id: ExploreText = {
  meta: {
    title: "Jelajahi peternakan | Aifarm",
    description:
      "Jelajahi peternakan kambing perah 3D di Yogyakarta: scan ear tag, lihat tangki susu dan kebun jagung, dan cari tahu bagaimana Aifarm, Aifarm Grow, dan QurbanFest saling terhubung.",
  },
  heading: "Jelajahi peternakan Aifarm",
  back: "Kembali ke situs: ",
  backButton: "Kembali ke situs",
  showControls: "Tampilkan petunjuk",
  fullScreen: "Layar penuh",
  leaveFullScreen: "Keluar dari layar penuh",
  places: "Tempat di peternakan",
  loading: "Menyiapkan peternakan",
  unsupported: {
    title: "Browser ini tidak bisa membuka peternakan 3D",
    text: "Coba Chrome, Edge, Safari, atau Firefox versi terbaru dengan akselerasi perangkat keras yang aktif.",
  },
  message:
    "Halo Aifarm, saya sudah menjelajahi peternakan 3D dan ingin tahu lebih banyak.",
  stops: {
    herd: {
      label: "Kambing",
      title: "Setiap kambing punya ear tag",
      text: "Setiap ear tag kuning punya kode QR yang membuka data ternak di Aifarm. Pilih hewan mana saja di sini untuk melihat contohnya.",
      points: [
        "Berat, pengobatan, dan vaksin dicatat langsung dari kandang",
        "Silsilah dan sertifikat untuk tiap ternak",
      ],
      action: "Buka Aifarm",
    },
    field: {
      label: "Kebun jagung",
      title: "Rencanakan tanaman pakan",
      text: "Atur tanam jagung dan hijauan dari HP dengan Aifarm Grow, walau tanpa sinyal. Tiang ini mengirim data udara dan tanah.",
      points: [
        "Tugas tiap hari setelah tanam",
        "Pertumbuhan dipantau dari cuaca",
        "Buku kas dengan foto nota",
      ],
      action: "Buka Aifarm Grow",
    },
    milk: {
      label: "Tangki susu",
      title: "Jaga suhu susu 4 sampai 7 °C",
      text: "Susu segar didinginkan di sini sebelum dijemput. Aifarm mencatat setiap batch, dari angkutan dingin dan uji lab sampai pembayaran.",
      points: [
        "Dijemput dalam 24 jam",
        "Uji lab untuk pH, lemak, dan bakteri",
        "Peternak dibayar sesuai mutu susu",
      ],
      action: "Buka Aifarm",
    },
    barn: {
      label: "Kandang",
      title: "Pakan tercatat, tidak dikira-kira",
      text: "Petugas mencatat pakan tiap kandang dan sisanya. Naiki jalur landai di ujung kiri untuk melihat bagian dalamnya.",
      points: [
        "Racikan pakan untuk tiap kandang",
        "Peringatan stok menipis atau hampir kedaluwarsa",
      ],
      action: "Buka Aifarm",
      next: "Masuk ke dalam",
    },
    inside: {
      label: "Dalam kandang",
      title: "Susu dicatat per kambing",
      text: "Setiap kandang punya nomor dan setiap kambing punya ear tag. Petugas mencatat hasil perah lewat ear tag atau sensor perah. Pilih seekor kambing untuk melihat contohnya.",
      points: [
        "Peringkat susu semua kambing",
        "Pakan yang diberikan dan sisanya, per kandang",
      ],
      action: "Buka Aifarm",
    },
    qurban: {
      label: "QurbanFest",
      title: "Jual langsung ke pembeli",
      text: "Kambing, domba, dan sapi yang siap qurban diperiksa dulu, lalu dipasang di QurbanFest. Pembeli berurusan langsung dengan peternak.",
      points: [
        "Hanya hewan yang sudah diperiksa",
        "Langsung dari peternak ke pembeli",
      ],
      action: "Buka QurbanFest",
    },
    lane: {
      label: "Jalan desa",
      title: "Dibuat di Yogyakarta",
      text: "Merapi di utara, sawah di selatan. Aifarm dibuat di sini, bersama para peternak yang memakainya.",
      points: [],
      action: "Chat di WhatsApp",
    },
  },
  record: {
    badge: "Contoh data",
    breed: "Ras",
    sex: "Kelamin",
    age: "Umur",
    weight: "Berat",
    species: { goat: "Kambing", sheep: "Domba", cattle: "Sapi" },
    breeds: {
      etawa: "Etawa",
      etawaCross: "Peranakan Etawa",
      saanen: "Saanen",
      thinTailed: "Ekor tipis",
      ongole: "Ongole",
      limousinCross: "Silangan Limousin",
    },
    sexes: {
      doe: "Betina",
      buck: "Jantan",
      kid: "Cempe",
      ewe: "Betina",
      ram: "Jantan",
      bull: "Jantan",
    },
    ageOf: ({ years, months, weeks }) =>
      [
        years && `${years} tahun`,
        months && `${months} bulan`,
        weeks && `${weeks} minggu`,
      ]
        .filter(Boolean)
        .join(" "),
    note: (note) => {
      switch (note.kind) {
        case "milk":
          return ["Perah terakhir", `${comma(note.litres, 1)} L`]
        case "dam":
          return ["Induk", note.tag]
        case "vaccinated":
          return ["Vaksin terakhir", "Tercatat"]
        case "cage":
          return ["Kandang", `Kandang ${note.number}`]
        case "pasture":
          return ["Kandang", `Padang rumput ${note.name}`]
        case "gain":
          return ["Kenaikan berat", `+${comma(note.kilos)} kg per hari`]
        case "verified":
          return ["Status", "Sudah diperiksa, siap dijual"]
      }
    },
  },
  cat: {
    title: "Oyen, kucing peternakan",
    facts: [
      ["Ras", "Kucing kampung"],
      ["Berat", "9,4 kg, kebanyakan bulu"],
      ["Tugas", "Menjaga gudang pakan dari tikus"],
      ["Ear tag", "Tidak mau"],
      ["Dijual", "Tidak akan pernah"],
    ],
    call: "Panggil Oyen",
  },
  controls: {
    mouse: [
      ["Melihat", "Tahan dan geser"],
      ["Berjalan", "Klik tanah, atau W A S D"],
      ["Berlari", "Tahan Shift"],
      ["Zoom", "Gulir"],
      ["Baca ear tag", "Klik hewan"],
    ],
    touch: [
      ["Melihat", "Geser layar"],
      ["Berjalan", "Ketuk tanah, atau pakai tuas"],
      ["Baca ear tag", "Ketuk hewan"],
    ],
    fullScreen: "Layar penuh",
  },
  signs: {
    cage: "Kandang",
    milking: "Perah pagi ini",
    example: "Angka contoh",
    total: "Total",
    litres: (litres) => `${comma(litres, 1)} L`,
  },
}
