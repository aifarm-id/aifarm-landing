import { cn } from "@/lib/utils"

// Official Aifarm icon converted from PNG into a clean vector path.
const AIFARM_MARK_PATH =
  "M92.80 90.90 C92.40 91.22 92.07 91.66 91.80 92.10 C91.49 92.62 91.24 93.21 91.10 93.80 C90.75 95.22 90.72 96.74 90.70 98.20 C90.68 99.82 90.61 101.53 91.00 103.10 C91.25 104.12 91.63 105.20 92.30 106.00 C92.86 106.67 93.68 107.17 94.50 107.50 C95.84 108.03 97.36 108.12 98.80 108.20 C100.65 108.30 102.59 108.30 104.40 107.90 C105.51 107.65 106.73 107.34 107.60 106.60 C108.37 105.95 108.84 104.94 109.20 104.00 C109.53 103.15 109.62 102.20 109.70 101.30 C109.87 99.23 110.02 97.04 109.60 95.00 C109.34 93.74 108.92 92.39 108.10 91.40 C107.57 90.76 106.77 90.31 106.00 90.00 C104.63 89.45 103.07 89.30 101.60 89.20 C100.02 89.09 98.37 89.18 96.80 89.40 C96.09 89.50 95.37 89.65 94.70 89.90 C94.04 90.15 93.35 90.45 92.80 90.90 Z M66.10 8.60 C65.06 8.18 63.91 7.93 62.80 7.80 C61.88 7.69 60.92 7.71 60.00 7.80 C59.33 7.87 58.64 7.98 58.00 8.20 C56.53 8.70 55.04 9.37 53.80 10.30 C52.64 11.17 51.62 12.31 50.80 13.50 L11.80 94.00 C11.16 95.52 10.42 97.08 10.10 98.70 C9.96 99.41 9.92 100.18 10.00 100.90 C10.06 101.41 10.20 101.93 10.40 102.40 C10.72 103.15 11.19 103.87 11.70 104.50 C12.27 105.21 12.97 105.86 13.70 106.40 C15.47 107.71 17.49 108.80 19.50 109.70 C20.90 110.33 22.39 110.92 23.90 111.20 C24.84 111.37 25.85 111.42 26.80 111.30 C27.52 111.21 28.25 111.01 28.90 110.70 C29.67 110.33 30.37 109.77 31.00 109.20 C31.52 108.73 32.01 108.18 32.40 107.60 L41.90 88.30 L63.30 88.20 C64.48 88.06 65.73 87.90 66.80 87.40 C67.55 87.05 68.29 86.55 68.80 85.90 C69.58 84.91 69.99 83.62 70.30 82.40 C70.57 81.34 70.58 80.19 70.60 79.10 C70.64 77.18 70.75 75.16 70.30 73.30 C70.02 72.14 69.53 70.95 68.80 70.00 C68.36 69.42 67.74 68.94 67.10 68.60 C66.28 68.16 65.32 67.94 64.40 67.80 L52.00 67.60 L61.20 48.50 L80.10 86.50 C80.56 87.14 81.17 87.71 81.80 88.20 C82.31 88.60 82.89 88.96 83.50 89.20 C84.19 89.47 84.96 89.63 85.70 89.70 C86.49 89.77 87.32 89.72 88.10 89.60 C88.95 89.47 89.80 89.19 90.60 88.90 C92.17 88.33 93.73 87.59 95.20 86.80 C96.13 86.30 97.06 85.74 97.90 85.10 C98.83 84.39 99.76 83.61 100.50 82.70 C100.99 82.10 101.41 81.41 101.70 80.70 C101.97 80.04 102.14 79.31 102.20 78.60 C102.24 78.14 102.19 77.65 102.10 77.20 C101.80 75.70 101.18 74.22 100.60 72.80 L73.80 17.60 C72.83 15.75 71.96 13.76 70.70 12.10 C70.14 11.36 69.44 10.67 68.70 10.10 C67.91 9.50 67.02 8.97 66.10 8.60 Z"

export function AifarmMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={cn("size-7 shrink-0", className)}
      fill="none"
      aria-hidden="true"
    >
      <path d={AIFARM_MARK_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

export function AifarmLogo({
  className,
  markClassName,
}: {
  className?: string
  markClassName?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold tracking-[-0.03em] select-none",
        className
      )}
    >
      <AifarmMark className={cn("size-7 text-primary", markClassName)} />
      <span className="text-xl leading-none">Aifarm</span>
    </span>
  )
}

// Geometric rounded leaf mark with inner stem cutout for Aifarm Grow, sharing
// the same visual weight and bottom-right squircle dot as Aifarm & QurbanFest.
export function AifarmGrowMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-7 shrink-0", className)}
      fill="none"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M 12 53 C 8.5 53 7 50.2 7.2 46.5 C 8 24 22.5 9.5 45.5 7.5 C 49.5 7.2 52 9.8 51.6 13.8 C 49.6 33.2 35.5 48.2 15.8 52.4 C 14.3 52.8 13.1 53 12 53 Z M 19.2 42.6 C 24.5 34.4 31.8 26.8 40.4 20.6 C 41.7 19.7 42.1 17.9 41.2 16.6 C 40.3 15.3 38.5 14.9 37.2 15.8 C 27.9 22.4 20.1 30.6 14.4 39.4 C 13.5 40.8 13.9 42.6 15.2 43.4 C 16.6 44.3 18.4 43.9 19.2 42.6 Z"
      />
      <rect x="41" y="41" width="17" height="17" rx="6" fill="currentColor" />
    </svg>
  )
}

export function AifarmGrowLogo({
  className,
  markClassName,
}: {
  className?: string
  markClassName?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold tracking-[-0.03em] select-none",
        className
      )}
    >
      <AifarmGrowMark className={cn("size-7 text-primary", markClassName)} />
      <span className="text-xl leading-none">Aifarm Grow</span>
    </span>
  )
}

// Official QurbanFest symbol from C:\dev\qurbanfest\web\apps\client\public\brand\logo-symbol.svg
export function QurbanfestMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-7 shrink-0", className)}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M 30.2 43.8 A 16 16 0 1 1 43.8 30.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <rect x="41" y="41" width="17" height="17" rx="6" fill="currentColor" />
    </svg>
  )
}

export function QurbanfestLogo({
  className,
  markClassName,
}: {
  className?: string
  markClassName?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold tracking-[-0.03em] select-none",
        className
      )}
    >
      <QurbanfestMark className={cn("size-7 text-primary", markClassName)} />
      <span className="text-xl leading-none">QurbanFest</span>
    </span>
  )
}

// Official WhatsApp brand icon (speech bubble + handset)
export function WhatsAppIcon({
  className,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  )
}
