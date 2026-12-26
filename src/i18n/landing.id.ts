import type { LandingText } from "./landing.en"

const comma = (value: number, digits?: number) =>
  value.toLocaleString("id-ID", { minimumFractionDigits: digits })

export const id: LandingText = {
  meta: {
    title: "Aifarm: aplikasi ternak kambing, tanaman, dan hewan qurban",
    description:
      "Aplikasi yang mudah dipakai peternak dan petani Indonesia. Catat data kambing dan susu di Aifarm, rencanakan tanam tanpa sinyal di Aifarm Grow, dan jual hewan qurban di QurbanFest. Gratis sampai 50 ekor kambing.",
  },
  header: {
    home: "Beranda Aifarm",
    primary: "Menu utama",
    mobile: "Menu",
    openMenu: "Buka menu",
    about:
      "Aplikasi untuk ternak kambing, tanaman, dan jual beli hewan qurban.",
    links: {
      press: "Liputan",
      products: "Aplikasi",
      operations: "Fitur",
      pricing: "Harga",
      contact: "Kontak",
    },
  },
  hero: {
    title: "Rawat kambing, tanam pakan, jual ternak.",
    text: "Aifarm membuat aplikasi yang mudah dipakai peternak dan petani Indonesia. Mulai gratis sampai 50 ekor kambing.",
    start: "Mulai gratis",
    message:
      "Halo Aifarm, saya ingin tahu lebih banyak tentang Aifarm, Aifarm Grow, dan QurbanFest.",
    aifarm: "Aplikasi ternak",
    grow: "Aplikasi tanam",
    qurbanfest: "Pasar qurban",
    explore: "Jelajahi peternakan 3D",
  },
  partners: {
    label: "Pengakuan & Ekosistem",
    title: "Didukung inkubator, lembaga, dan media di Indonesia",
  },
  press: {
    label: "Liputan & Pencapaian",
    title: "Best of The Best Startup di Telkomsel NextDev 2024",
    alt: "Tim Aifarm di atas panggung 9th NextDev Summit",
    text: "Diraih di kategori Digital Food Ecosystem. Setelah itu, tim kami ikut kunjungan belajar teknologi ke Rotterdam, Delft, Amsterdam, dan Paris.",
    telkomsel: "Baca di Telkomsel",
    nextdev: "Baca di NextDev",
    europe: "Kunjungan ke Eropa",
    articles: {
      kumparan: {
        title: "Startup terbaik di Telkomsel NextDev Summit 2024",
        alt: "Stan Aifarm dengan produk susu kambing dingin",
      },
      radar: {
        title: "Mencatat data ternak dalam satu aplikasi",
        alt: "Co-founder M. Rizky Pratama memegang HP dengan aplikasi Aifarm",
      },
      ugm: {
        title: "Meningkatkan produksi daging dan susu nasional",
        alt: "Sapi sedang makan di kandang di Indonesia",
      },
      rbtv: {
        title: "Memakai AI untuk ternak kambing perah berkelanjutan",
        alt: "CTO dan co-founder Ariefan Dipokusumo Wibowo di RBTV Startup Klinik",
      },
    },
  },
  products: {
    label: "Aplikasi kami",
    title: "Satu aplikasi untuk tiap urusan ternak dan kebun",
    openWeb: "Buka di web",
    aifarm: {
      alt: "Kambing dengan ear tag kuning di depan kandang",
      text: "Catat setiap kambing, dari pakan sampai susu.",
      points: [
        "Scan ear tag untuk membuka data kambing",
        "Pantau pakan, stok, dan tanggal kedaluwarsa",
        "Dibayar sesuai mutu susu",
      ],
    },
    grow: {
      alt: "Kebun jagung dengan stasiun cuaca kecil",
      text: "Rencanakan dan pantau tanaman, walau tanpa sinyal.",
      points: [
        "Tahu apa yang harus dikerjakan tiap hari setelah tanam",
        "Lihat data cuaca, udara, dan tanah",
        "Simpan nota dan pantau anggaran",
      ],
    },
    qurbanfest: {
      alt: "Sapi, kambing, dan domba di kandang dengan spanduk QurbanFest",
      text: "Hewan qurban, langsung dari peternak.",
      points: [
        "Hewan sudah diperiksa dan memenuhi syarat qurban",
        "Beli satu ekor utuh atau patungan 1/7 sapi",
        "Bayar online dan pantau pengirimannya",
      ],
    },
  },
  features: {
    label: "Isi aplikasi",
    title: "Yang Anda lihat setiap hari",
    herd: {
      tab: "Kambing",
      title: "Setiap kambing punya data sendiri",
      text: "Scan ear tag pakai HP. Tidak perlu lagi catatan kertas di kandang.",
      points: [
        "Riwayat berat dan kesehatan",
        "Silsilah dan sertifikat",
        "Akses terpisah untuk pemilik, dokter hewan, dan petugas",
      ],
    },
    feed: {
      tab: "Pakan",
      title: "Tahu apa yang dimakan tiap kandang",
      text: "Catat pakan yang diberikan dan sisanya, supaya tidak banyak yang terbuang.",
      points: [
        "Racikan pakan untuk tiap kandang",
        "Stok pakan dan obat",
        "Peringatan stok menipis atau hampir kedaluwarsa",
      ],
    },
    milking: {
      tab: "Susu",
      title: "Lihat kambing yang susunya paling banyak",
      text: "Ketik hasilnya saat memerah, atau biarkan sensor perah yang mengukur.",
      points: [
        "Hasil susu per kambing, setiap kali perah",
        "Peringkat semua kambing",
        "Laporan yang bisa diunduh",
      ],
    },
    supply: {
      tab: "Mutu",
      title: "Tetap dingin, diuji, dan dibayar sesuai mutu",
      text: "Pantau setiap batch dari penjemputan sampai pembayaran.",
      points: [
        "Dijemput dalam 24 jam",
        "Grade A, B, atau C dari uji lab",
        "Pematangan keju, per batch",
      ],
    },
    grow: {
      tab: "Tanaman",
      title: "Rencana tanam Anda, walau tanpa sinyal",
      text: "Aifarm Grow menunjukkan tugas tiap hari dan biaya yang sudah keluar.",
      points: [
        "Panduan tanam dengan dosis per hektare",
        "Daftar belanja benih dan pupuk",
        "Undang tim lewat WhatsApp",
      ],
    },
  },
  examples: {
    badge: "Contoh",
    goat: {
      title: "Kambing AF-0142",
      note: "Etawa betina, 3 tahun 2 bulan",
      alt: "Kambing cokelat putih dengan ear tag kuning di kedua telinga",
      scan: "Scan untuk membuka",
      facts: [
        ["Berat", "61 kg"],
        ["Perah terakhir", "1,8 L"],
        ["Vaksin", "Lengkap"],
      ],
      mother: "Induk",
      father: "Pejantan",
      self: "Kambing ini",
      kid: "Anak",
    },
    feed: {
      title: "Pakan hari ini",
      note: "48 kg diberikan, sisa 7,5 kg",
      eaten: "Dimakan",
      leftOver: "Sisa",
      cage: "Kandang",
      left: (kilos) => `sisa ${comma(kilos)} kg`,
      corn: ["Pakan jagung", "Cukup untuk 12 hari"],
      salt: ["Garam mineral", "Hampir habis"],
      vaccine: ["Vaksin", "Kedaluwarsa 9 hari lagi"],
    },
    milk: {
      title: "Susu pagi ini",
      note: "11,4 L dari 6 kambing",
      litres: (litres) => `${comma(litres, 1)} L`,
    },
    batch: {
      title: "Batch susu",
      note: "Dijemput 6 jam lalu",
      temperature: "Suhu susu",
      now: "4,8 °C",
      range: "4 sampai 7 °C",
      alert: "Batas 10 °C",
      tests: [
        ["pH", "6,7", "6,6 sampai 6,8"],
        ["Lemak", "3,8%", "minimal 3,5%"],
        ["Bakteri", "60.000", "maksimal 100.000"],
      ],
      grade: "Grade A",
      paid: "Pembayaran disetujui",
    },
    crop: {
      title: "Jagung, lahan utara",
      day: (today, season) => `Hari ke-${today} dari ${season}`,
      stages: ["Tanam", "Tumbuh", "Bunga", "Panen"],
      toDo: "Tugas hari ini",
      done: "Pemupukan kedua",
      tasks: ["Cek hama", "Siram sisi timur"],
      budget: "Anggaran terpakai",
      costs: ["Benih", "Tenaga", "Pupuk"],
      almostSpent: "Hampir habis",
      offline: "Tidak ada sinyal. Tersimpan di HP, dikirim nanti.",
    },
  },
  supply: {
    label: "Semua terhubung",
    title: "Dari pakan sampai terjual",
    partner: "Jadi mitra kami",
    message:
      "Halo Aifarm, saya ingin membahas Aifarm, Aifarm Grow, ear tag QR, dan kerja sama pasokan susu.",
    see: "Lihat 3D",
    field: {
      title: "Tanam pakan",
      text: "Jagung dan hijauan, direncanakan di Aifarm Grow.",
      alt: "Barisan jagung untuk pakan",
    },
    inside: {
      title: "Beri pakan, lalu perah",
      text: "Setiap kambing dicatat lewat ear tag.",
      alt: "Kambing di kandang bernomor sepanjang lorong",
    },
    milk: {
      title: "Dinginkan dan uji",
      text: "Dijaga 4 sampai 7\u00a0°C dan dinilai mutunya dalam 24 jam.",
      alt: "Tangki susu baja yang menunjukkan suhu 4,2 °C",
    },
    qurban: {
      title: "Jual",
      text: "Susu ke pabrik, ternak di QurbanFest.",
      alt: "Hewan yang dijual di bawah spanduk QurbanFest",
    },
  },
  pricing: {
    label: "Harga",
    title: "Mulai gratis. Bayar saat ternak bertambah.",
    cycle: "Periode pembayaran",
    monthly: "Bulanan",
    annual: "Tahunan (hemat 20%)",
    free: "Gratis",
    perMonth: "/ bulan",
    perYear: "/ tahun",
    billedYearly: (price) => `${price} per bulan, dibayar setahun sekali`,
    recommended: "Disarankan",
    starter: {
      limits: "Sampai 50 kambing, 3 pengguna",
      features: [
        "Data kambing dan kandang",
        "Susu dan berat harian",
        "Stok pakan dan obat",
      ],
      action: "Mulai gratis",
    },
    pro: {
      limits: "Sampai 500 kambing, 10 pengguna",
      features: [
        "Semua yang ada di Starter",
        "Penilaian mutu susu",
        "Grafik susu dan berat",
        "Saran dari ahli peternakan",
      ],
      action: "Pilih Pro",
    },
    enterprise: {
      limits: "Kambing dan pengguna tanpa batas",
      features: [
        "Semua yang ada di Pro",
        "Lebih dari satu peternakan",
        "Sensor perah otomatis",
        "Bantuan prioritas dan pendampingan awal",
      ],
      action: "Hubungi kami",
      message:
        "Halo Aifarm, saya ingin membahas paket Enterprise untuk peternakan kami.",
    },
    addOns: "Tambahan",
    tag: {
      name: "Ear tag QR",
      price: "Rp 15.000 per buah",
      detail: "Scan untuk membuka data kambingnya.",
      action: "Pesan ear tag",
      message: "Halo Aifarm, saya ingin memesan ear tag QR.",
    },
    sensor: {
      name: "Sensor perah",
      price: "Tanya harga",
      detail: "Mengukur jumlah dan mutu susu untuk Anda.",
      action: "Tanya harga",
      message: "Halo Aifarm, saya ingin info lengkap tentang sensor perah IoT.",
    },
    milk: {
      name: "Jual susu kambing Anda",
      price: "Sesuai kesepakatan",
      detail: "Kami jemput dalam keadaan dingin untuk pabrik mitra.",
      action: "Jadi pemasok",
      message: "Halo Aifarm, saya ingin menjual susu kambing lewat Aifarm.",
    },
  },
  contact: {
    label: "Kontak",
    title: "Hubungi tim kami di Yogyakarta",
    text: "Lihat demo, pesan ear tag, atau jual susu kambing Anda lewat kami.",
    android: "Aplikasi Android",
    web: "Aplikasi web",
  },
}
