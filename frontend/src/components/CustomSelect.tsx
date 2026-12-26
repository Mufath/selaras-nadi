import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
  description?: string
}

interface CustomSelectProps {
  value: string
  onValueChange: (val: string) => void
  options: SelectOption[]
  ariaLabel: string
  prefixIcon?: React.ReactNode
  minWidthClass?: string
}

export function CustomSelect({
  value,
  onValueChange,
  options,
  ariaLabel,
  prefixIcon,
  minWidthClass = 'min-w-44',
}: CustomSelectProps) {
  const activeOption = options.find((opt) => opt.value === value)

  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger
        aria-label={ariaLabel}
        className={`inline-flex h-11 items-center justify-between gap-1.5 rounded-md border border-sn-border-strong bg-sn-surface px-2.5 text-xs font-medium text-sn-ink shadow-xs transition-colors hover:bg-sn-subtle focus:outline-none focus:ring-2 focus:ring-sn-ring sm:gap-2 sm:px-3 sm:text-sm ${minWidthClass}`}
      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          {prefixIcon ? <span className="shrink-0 text-sn-pine">{prefixIcon}</span> : null}
          <Select.Value>{activeOption?.label ?? value}</Select.Value>
        </span>
        <Select.Icon className="shrink-0 text-sn-ink-muted">
          <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          align="start"
          className="sn-popover-surface z-50 w-[var(--radix-select-trigger-width)] min-w-60 overflow-hidden p-1.5"
        >
          <Select.Viewport className="space-y-0.5">
            {options.map((opt) => (
              <Select.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-start gap-2.5 rounded-md py-2 pl-8 pr-3 text-sm text-sn-ink outline-none transition-colors data-[highlighted]:bg-sn-subtle data-[state=checked]:bg-sn-ok-bg/60"
              >
                <Select.ItemIndicator className="absolute left-2.5 top-2.5 text-sn-pine">
                  <Check className="h-4 w-4" strokeWidth={2} />
                </Select.ItemIndicator>
                <div className="min-w-0 flex-1">
                  <Select.ItemText>{opt.label}</Select.ItemText>
                  {opt.description ? (
                    <p className="mt-0.5 text-xs leading-snug text-sn-ink-muted">{opt.description}</p>
                  ) : null}
                </div>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
