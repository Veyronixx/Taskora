import { memo } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, Tooltip, CartesianGrid } from "recharts";
import type { TimePreset, TotalAssetPoint } from "@/lib/finance/timeRange";

const chartTooltip = {
  contentStyle: {
    backgroundColor: "#0d1113",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "12px",
    fontSize: "12px",
    color: "#e4e4e7",
  },
  labelStyle: { color: "#a1a1aa" },
};

export const FinanceAssetChart = memo(function FinanceAssetChart({
  gid,
  assetSeries,
  timePreset,
}: {
  gid: string;
  assetSeries: TotalAssetPoint[];
  timePreset: TimePreset;
}) {
  if (assetSeries.length === 0) {
    return (
      <p className="flex h-full min-h-[200px] items-center justify-center text-sm text-zinc-500">Tidak ada data di rentang ini</p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={assetSeries} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
        <defs>
          <linearGradient id={`assetFill-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e8e4d8" stopOpacity={0.12} />
            <stop offset="100%" stopColor="#e8e4d8" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: "#868a84", fontSize: 11 }}
          axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
          tickLine={false}
          interval={timePreset >= 90 ? Math.floor(assetSeries.length / 8) : "preserveStartEnd"}
          minTickGap={8}
        />
        <Tooltip
          {...chartTooltip}
          formatter={(value: number | string) => {
            const n = typeof value === "number" ? value : Number(value);
            const v = Number.isFinite(n) ? Math.round(n) : 0;
            const s = `Rp ${new Intl.NumberFormat("id-ID").format(v)}`;
            return [s, "Total aset"];
          }}
          labelFormatter={(_, payload) => {
            const row = payload?.[0]?.payload as { date?: string } | undefined;
            return row?.date ?? "";
          }}
        />
        <Area
          type="monotone"
          dataKey="total"
          stroke="#e8e4d8"
          strokeWidth={2}
          fill={`url(#assetFill-${gid})`}
          fillOpacity={1}
          dot={false}
          activeDot={{ r: 4, fill: "#e8e4d8", stroke: "#0d1113", strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
});
