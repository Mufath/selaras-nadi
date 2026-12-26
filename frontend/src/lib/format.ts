const idrFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

const usdFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

const mtFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
})

export function formatIDR(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount))
  const formatted = idrFormatter.format(abs)
  if (amount < 0) return `-Rp${formatted}`
  if (showSign && amount > 0) return `+Rp${formatted}`
  return `Rp${formatted}`
}

export function formatIDRCompact(amount: number): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`
  }
  return formatIDR(amount)
}

export function formatUSD(amount: number): string {
  return `USD ${usdFormatter.format(Math.round(amount))}`
}

export function formatMT(qty: number): string {
  return `${mtFormatter.format(qty)} MT`
}

export function formatPercent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits).replace('.', ',')}%`
}

export function formatWibTimestamp(iso: string): string {
  try {
    const dt = new Date(iso)
    if (Number.isNaN(dt.getTime())) return iso
    const parts = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
      hour12: false,
    }).formatToParts(dt)

    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
    return `${get('day')} ${get('month')} ${get('year')} pukul ${get('hour')}.${get('minute')} WIB`
  } catch {
    return iso
  }
}

export function shortHash(hash: string): string {
  if (!hash) return '-'
  if (hash.length <= 14) return hash
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`
}

export function roleLabel(role: string): string {
  if (role === 'COMMERCIAL_MANAGER') return 'Manajer Komersial (Gate 1)'
  if (role === 'FINANCE_CONTROLLER') return 'Tim Keuangan (Gate 2)'
  if (role === 'AI_AGENT') return 'Agen AI'
  if (role === 'SYSTEM') return 'Sistem'
  return role
}
