"use client"

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

export type CategoryChartRow = { name: string; planned: number; spent: number }

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })
const full = new Intl.NumberFormat("en-US")

/** Planned vs committed+spent per category. Values are whole rupees (display only). */
export function CategoryChart({ data }: { data: CategoryChartRow[] }) {
  if (data.length === 0) return null
  return (
    <div className="h-72 w-full" role="img" aria-label="Bar chart of planned versus committed and spent amounts per category. The same figures are listed in the table below.">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} />
          <YAxis tickFormatter={(v: number) => compact.format(v)} tick={{ fontSize: 11 }} width={48} />
          <Tooltip formatter={(v) => `PKR ${full.format(Number(v))}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="planned" name="Planned" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="spent" name="Booked + spent" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
