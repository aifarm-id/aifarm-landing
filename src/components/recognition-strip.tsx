import { useLanding } from "@/i18n/landing"

const PARTNERS = [
  { name: "Kominfo", file: "kominfo" },
  { name: "Kemenparekraf / Baparekraf", file: "kemenparekraf" },
  { name: "Kementerian Pertanian Republik Indonesia", file: "kpri" },
  { name: "Gerakan Nasional 1000 Startup Digital", file: "1000startup" },
  { name: "Indigo", file: "indigo" },
  { name: "Amikom Business Park", file: "amikom" },
  { name: "Baparekraf Scale-Up Champions", file: "bsc" },
  { name: "RBTV", file: "rbtv" },
  { name: "Radar Jogja", file: "radarjogja" },
]

export function RecognitionStrip() {
  const t = useLanding().partners

  return (
    <section
      id="partners"
      className="scroll-mt-16 border-b border-border bg-muted/35"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
          <p className="text-sm font-medium text-primary">{t.label}</p>
          <h2 className="text-base font-medium text-balance">{t.title}</h2>
        </div>

        {/* The logos are made for paper, so they keep a white card at night. */}
        <ul className="mt-5 grid grid-cols-3 gap-2 lg:grid-cols-9">
          {PARTNERS.map((partner) => (
            <li
              key={partner.file}
              className="flex h-20 items-center justify-center rounded-lg border border-border bg-white p-3"
            >
              <img
                src={`/partners/${partner.file}.webp`}
                alt={partner.name}
                loading="lazy"
                className="max-h-12 w-auto max-w-[min(100%,8rem)] object-contain"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
