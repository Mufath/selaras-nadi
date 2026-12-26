import { useLayoutEffect, useRef, useState } from 'react'

export interface TabItem<T extends string> {
  id: T
  label: string
  badge?: number
}

interface SlidingTabsProps<T extends string> {
  items: TabItem<T>[]
  activeId: T
  onChange: (id: T) => void
  ariaLabel: string
  fullWidth?: boolean
}

export function SlidingTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  fullWidth = false,
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const updatePill = () => {
      const container = containerRef.current
      const activeEl = buttonRefs.current[activeId]
      if (!container || !activeEl) return
      const cRect = container.getBoundingClientRect()
      const aRect = activeEl.getBoundingClientRect()
      setPillStyle({
        left: aRect.left - cRect.left,
        width: aRect.width,
      })
    }

    updatePill()
    window.addEventListener('resize', updatePill)
    return () => window.removeEventListener('resize', updatePill)
  }, [activeId, items])

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`sn-no-scrollbar relative inline-flex items-center rounded-lg border border-sn-border bg-sn-subtle p-1 ${
        fullWidth ? 'w-full' : 'max-w-full overflow-x-auto md:overflow-visible'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 rounded-md bg-sn-surface shadow-xs transition-transform duration-200 ease-out"
        style={{
          width: pillStyle.width,
          transform: `translateX(${pillStyle.left}px)`,
        }}
      />
      {items.map((item) => {
        const isActive = item.id === activeId
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[item.id] = el
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`relative z-10 inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              fullWidth ? 'flex-1' : ''
            } ${isActive ? 'text-sn-pine' : 'text-sn-ink-secondary hover:text-sn-ink'}`}
          >
            <span>{item.label}</span>
            {typeof item.badge === 'number' ? (
              <span
                className={`font-mono-num rounded-full px-1.5 py-0.5 text-xs ${
                  isActive
                    ? 'bg-sn-ok-bg text-sn-pine'
                    : 'bg-sn-parchment text-sn-ink-muted'
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
