import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ExportBatchOut } from '../types/api'
import { formatIDR } from '../lib/format'

interface CostComparisonChartProps {
  batches: ExportBatchOut[]
}

interface ChartDatum {
  label: string
  batchId: string
  dsiTerpisahJuta: number
  dsiGabunganJuta: number
  bebanDheJuta: number
  netSavingIdr: number
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: ChartDatum }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0].payload
  return (
    <div className="sn-popover-surface p-3 text-xs text-sn-ink">
      <p className="font-mono-num font-semibold text-sn-pine">{item.batchId}</p>
      <div className="mt-1.5 space-y-1">
        <p className="flex items-center justify-between gap-4">
          <span className="text-sn-ink-secondary">DSI Terpisah:</span>
          <span className="font-mono-num font-medium">
            {formatIDR(item.dsiTerpisahJuta * 1_000_000)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="text-sn-ink-secondary">DSI Gabungan:</span>
          <span className="font-mono-num font-medium">
            {formatIDR(item.dsiGabunganJuta * 1_000_000)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="text-sn-ink-secondary">Beban DHE Cliff:</span>
          <span className="font-mono-num font-medium text-sn-warn-fg">
            {formatIDR(item.bebanDheJuta * 1_000_000)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4 border-t border-sn-border pt-1">
          <span className="font-medium text-sn-ink">Hemat Bersih:</span>
          <span
            className={`font-mono-num font-semibold ${
              item.netSavingIdr >= 0 ? 'text-sn-ok-fg' : 'text-sn-danger-fg'
            }`}
          >
            {formatIDR(item.netSavingIdr, true)}
          </span>
        </p>
      </div>
    </div>
  )
}

export function CostComparisonChart({ batches }: CostComparisonChartProps) {
  const activeBatches = batches.filter((b) => b.status !== 'SPLIT_EXECUTED')
  if (activeBatches.length === 0) return null

  const data: ChartDatum[] = activeBatches.map((b) => {
    const shortId = b.batch_id.replace('BATCH-', '').slice(0, 14)
    return {
      label: shortId,
      batchId: b.batch_id,
      dsiTerpisahJuta: Number((b.separate_dsi_fee_idr / 1_000_000).toFixed(2)),
      dsiGabunganJuta: Number((b.batched_dsi_fee_idr / 1_000_000).toFixed(2)),
      bebanDheJuta: Number((b.dhe_liquidity_cost_idr / 1_000_000).toFixed(2)),
      netSavingIdr: b.net_saving_idr,
    }
  })

  return (
    <div className="sn-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display-editorial text-lg font-medium text-sn-ink">
            Perbandingan Biaya DSI Terpisah, Batch Gabungan, dan Beban DHE Cliff
          </h3>
          <p className="mt-0.5 text-xs text-sn-ink-muted">
            Dalam jutaan Rupiah (Rp jt). Memperlihatkan alasan batch berisiko DHE USD 250.000 wajib
            dipecah terlebih dahulu.
          </p>
        </div>
        <span className="font-mono-num text-xs text-sn-ink-muted">
          {activeBatches.length} batch aktif
        </span>
      </div>

      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--color-foreground-secondary)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--color-border-strong)' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: 'var(--color-foreground-muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${v} jt`}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--color-surface-subtle)' }} />
            <Legend
              wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              iconType="square"
            />
            <Bar
              dataKey="dsiTerpisahJuta"
              name="DSI Terpisah (Rp jt)"
              fill="var(--color-foreground-muted)"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="dsiGabunganJuta"
              name="DSI Gabungan (Rp jt)"
              fill="var(--color-primary)"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="bebanDheJuta"
              name="Beban DHE Cliff (Rp jt)"
              fill="var(--color-status-warn-fg)"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
