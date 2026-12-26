import { Anchor, ArrowRight } from 'lucide-react'

interface LandingTopBarProps {
  onStartDemo: () => void
  onStartExtended: () => void
}

export function TopBar({ onStartDemo, onStartExtended }: LandingTopBarProps) {
  return (
    <header className="sticky top-0 z-40">
      <div className="sn-topbar">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a href="#" className="flex items-center gap-2.5 no-underline">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sn-pine text-sn-pine-fg">
              <Anchor className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="font-display-editorial text-xl font-medium tracking-tight text-sn-ink">
              SelarasNADI
            </span>
          </a>

          <nav aria-label="Navigasi beranda" className="hidden items-center gap-7 md:flex">
            <a
              href="#pratinjau"
              className="text-sm font-medium text-sn-ink-secondary transition-colors hover:text-sn-pine"
            >
              Pratinjau Produk
            </a>
            <a
              href="#manfaat"
              className="text-sm font-medium text-sn-ink-secondary transition-colors hover:text-sn-pine"
            >
              Manfaat Utama
            </a>
            <a
              href="#alur-kerja"
              className="text-sm font-medium text-sn-ink-secondary transition-colors hover:text-sn-pine"
            >
              Alur Kerja
            </a>
            <a
              href="#tanya-jawab"
              className="text-sm font-medium text-sn-ink-secondary transition-colors hover:text-sn-pine"
            >
              Tanya Jawab
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onStartExtended}
              className="hidden cursor-pointer text-sm font-medium text-sn-ink-secondary transition-colors hover:text-sn-pine sm:inline-block"
            >
              Dataset 36 PO
            </button>
            <button
              type="button"
              onClick={onStartDemo}
              className="sn-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-sm font-medium"
            >
              <span>Buka Aplikasi</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
