import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { denomHue } from "@/lib/finance/hues";

const idr = (v: number) => `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(v))}`;
const compact = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(0)} jt` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(0)} rb` : String(v));

/** Stacked end-of-day balance per account; one series per account id, keyed by account index for colour. */
export function AccountBalanceChart({ rows, accounts }: { rows: Record<string, number | string>[]; accounts: { id: string; name: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: "#868a84", fontSize: 11 }} axisLine={{ stroke: "rgba(255,255,255,0.08)" }} tickLine={false} minTickGap={24} />
        <YAxis tick={{ fill: "#868a84", fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={compact} />
        <Tooltip
          contentStyle={{ backgroundColor: "#0d1113", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "12px", fontSize: "12px", color: "#e4e4e7" }}
          labelStyle={{ color: "#a1a1aa" }}
          formatter={(value, name) => [idr(Number(value) || 0), accounts.find((a) => a.id === name)?.name ?? String(name)]}
        />
        {accounts.map((a, i) => (
          <Area key={a.id} type="monotone" dataKey={a.id} stackId="1" stroke={denomHue(i)} strokeWidth={1.5} fill={denomHue(i)} fillOpacity={0.35} dot={false} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
