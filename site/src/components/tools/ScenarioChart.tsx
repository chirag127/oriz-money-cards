import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { inr } from '@/lib/cards/format';

export interface ScenarioChartRow { name: string; value: number | null }
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact' });

export default function ScenarioChart({ rows, tableId }: { rows: ScenarioChartRow[]; tableId: string }) {
  const known = rows.filter((row) => row.value !== null);
  if (known.length === 0) return <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground" role="status">A chart appears when the issuer evidence supports a complete net value. Unknown values are not plotted as zero.</p>;
  return (
    <figure className="min-w-0 space-y-3" aria-label="Scenario net value in Indian rupees" aria-details={tableId}>
      <figcaption className="text-sm font-medium">Net value by scenario · Indian rupees</figcaption>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={rows} accessibilityLayer margin={{ top: 12, right: 8, bottom: 12, left: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="name" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickLine={false} />
          <YAxis width={72} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={(value) => compact.format(Number(value))} />
          <Tooltip formatter={(value) => inr(Number(value))} cursor={{ fill: 'var(--muted)' }} contentStyle={{ background: 'var(--popover)', color: 'var(--popover-foreground)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }} />
          <Bar dataKey="value" name="Net value" fill="var(--primary)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
      {known.length !== rows.length && <p className="text-xs text-muted-foreground">Only supported values are drawn. Read the table for unavailable scenarios.</p>}
    </figure>
  );
}
