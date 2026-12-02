"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { calendarDate } from "@/shared/lib/format";

/** Score trend: a green line over a soft green wash. Loaded with next/dynamic so Recharts only ships on this route. */
export default function TrendChart({
  data,
  passingMark,
}: {
  data: { date: string; score_pct: number }[];
  passingMark: number;
}) {
  const reduce =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const fillId = `trend-fill-${useId().replace(/:/g, "")}`;
  const tick = { fill: "var(--ink-3)", fontSize: 12, fontFamily: "var(--font-ui)" };
  return (
    <div aria-hidden className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 16, right: 12, bottom: 4, left: -18 }}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary-fill)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--primary-fill)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line)" strokeDasharray="4 6" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => calendarDate(d)}
            tick={tick}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={tick} axisLine={false} tickLine={false} />
          <ReferenceLine
            y={passingMark}
            stroke="var(--ink-3)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            label={{
              value: `Passing mark ${passingMark}%`,
              position: "insideTopRight",
              fill: "var(--ink-2)",
              fontSize: 12,
              fontWeight: 500,
              fontFamily: "var(--font-ui)",
            }}
          />
          <Tooltip
            formatter={(v) => [`${v}%`, "Score"]}
            labelFormatter={(d) => calendarDate(String(d))}
            cursor={{ stroke: "var(--line-strong)", strokeDasharray: "4 4" }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 12,
              boxShadow: "var(--elevation)",
              color: "var(--ink)",
              fontFamily: "var(--font-ui)",
              fontSize: 13,
              padding: "8px 12px",
            }}
            labelStyle={{ color: "var(--ink-3)", marginBottom: 2 }}
            itemStyle={{ color: "var(--ink)", fontWeight: 600 }}
          />
          <Area
            dataKey="score_pct"
            stroke="var(--primary)"
            strokeWidth={2.5}
            fill={`url(#${fillId})`}
            type="monotone"
            dot={{ r: 4, fill: "var(--surface)", stroke: "var(--primary)", strokeWidth: 2 }}
            activeDot={{ r: 5, fill: "var(--primary)", stroke: "var(--surface)", strokeWidth: 2 }}
            isAnimationActive={!reduce}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
