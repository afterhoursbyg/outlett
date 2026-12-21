"use client";

import { useState } from "react";

import { formatCompactINR, formatINR } from "@core/lib/format";
import { cn } from "@ui/utils";

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });

export function niceMax(value: number) {
  if (value <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= value / 1) ?? 10;
  return step * pow;
}

/**
 * Single-series daily bar chart. One hue (brand), 4px rounded data ends
 * anchored to the baseline, recessive grid, hover tooltip per bar.
 */
export function DailyBarChart({ data, tone = "primary", emptyLabel = "No activity in this period" }: { data: { day: string; value: string }[]; tone?: "primary" | "warning"; emptyLabel?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => Number(d.value));
  const total = values.reduce((a, b) => a + b, 0);
  const max = niceMax(Math.max(...values, 0));
  const ticks = [max, max / 2, 0];
  const bar = tone === "warning" ? "bg-amber-500" : "bg-primary";
  const barHover = tone === "warning" ? "bg-amber-600" : "bg-brand-600";

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="flex h-44 w-12 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-muted-foreground">
          {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{formatCompactINR(t)}</span>)}
        </div>
        <div className="relative h-44 flex-1">
          {ticks.map((t, i) => <div key={t} className={cn("absolute inset-x-0 border-t", i === ticks.length - 1 ? "border-border" : "border-dashed border-border/70")} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />)}
          {total === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{emptyLabel}</p>}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => {
              const v = values[i];
              const h = (v / max) * 100;
              return (
                <button
                  key={d.day}
                  type="button"
                  className="group relative flex h-full flex-1 items-end justify-center outline-none"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${dayLabel.format(new Date(`${d.day}T00:00:00+05:30`))}: ${formatINR(d.value)}`}
                >
                  {hover === i && <span className="absolute inset-y-0 inset-x-0 rounded-md bg-muted/70" />}
                  <span className={cn("relative w-full max-w-7 rounded-t-[4px] transition-colors", hover === i ? barHover : bar, v > 0 ? "min-h-[2px]" : "")} style={{ height: `${h}%` }} />
                </button>
              );
            })}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
            >
              <p className="font-medium">{weekday.format(new Date(`${data[hover].day}T00:00:00+05:30`))}, {dayLabel.format(new Date(`${data[hover].day}T00:00:00+05:30`))}</p>
              <p className="mt-0.5 tabular-nums text-muted-foreground">{formatINR(data[hover].value)}</p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-14 mt-2 flex gap-[2px] text-[11px] text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.day} className="flex-1 text-center">{i % 2 === (data.length - 1) % 2 ? dayLabel.format(new Date(`${d.day}T00:00:00+05:30`)).replace(/ \w+$/, "") : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars with direct value labels; good for categories and reasons. */
export function RankedBars({ rows, tone = "primary", empty }: { rows: { label: string; value: string; hint?: string }[]; tone?: "primary" | "warning"; empty: string }) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(...rows.map((r) => Number(r.value)), 1);
  const total = rows.reduce((a, r) => a + Number(r.value), 0);
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const v = Number(r.value);
        return (
          <li key={r.label} title={`${r.label}: ${formatINR(r.value)} (${((v / total) * 100).toFixed(0)}%)`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{r.label}{r.hint && <span className="ml-1.5 text-xs text-muted-foreground">{r.hint}</span>}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatINR(r.value)}</span>
            </div>
            <div className="h-2 rounded-full bg-muted">
              <div className={cn("h-2 rounded-full", tone === "warning" ? "bg-amber-500" : "bg-primary")} style={{ width: `${Math.max((v / max) * 100, 2)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const fullDay = (day: string) => `${weekday.format(new Date(`${day}T00:00:00+05:30`))}, ${dayLabel.format(new Date(`${day}T00:00:00+05:30`))}`;

function niceRange(min: number, max: number) {
  if (max <= min) return { lo: Math.max(0, min - 100), hi: max + 100 };
  const pad = (max - min) * 0.15;
  const lo = Math.max(0, min - pad);
  const step = 10 ** Math.floor(Math.log10(max - lo || 1));
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil((max + pad) / step) * step };
}

/**
 * Single-series trend: 2px line over a faint area, recessive grid, and a
 * crosshair with tooltip on hover. The y-axis is zoomed to the data range.
 */
export function TrendAreaChart({ data }: { data: { day: string; value: string }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => Number(d.value));
  const { lo, hi } = niceRange(Math.min(...values), Math.max(...values));
  const ticks = [hi, (hi + lo) / 2, lo];
  const W = 1000;
  const H = 200;
  const x = (i: number) => (data.length === 1 ? W / 2 : (i / (data.length - 1)) * W);
  const y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const first = values[0] ?? 0;

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - rect.left) / rect.width) * (data.length - 1));
    setHover(Math.min(Math.max(i, 0), data.length - 1));
  }

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-muted-foreground">
          {ticks.map((t, i) => <span key={i} className={cn(i === 1 && "-translate-y-0")}>{formatCompactINR(t)}</span>)}
        </div>
        <div className="relative h-48 flex-1 touch-none" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`Stock value from ${formatINR(first)} to ${formatINR(values.at(-1) ?? 0)} over ${data.length} days`}>
          {ticks.map((t, i) => <div key={i} className={cn("absolute inset-x-0 border-t", i === ticks.length - 1 ? "border-border" : "border-dashed border-border/70")} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />)}
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path d={area} className="fill-primary/10" />
            <path d={line} className="fill-none stroke-primary" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          {hover !== null && (
            <>
              <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground/25" style={{ left: `${(x(hover) / W) * 100}%` }} />
              <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(values[hover]) / H) * 100}%` }} />
              <div className={cn("pointer-events-none absolute top-1 z-10 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg", hover > data.length / 2 ? "-translate-x-[calc(100%+10px)]" : "translate-x-[10px]")} style={{ left: `${(x(hover) / W) * 100}%` }}>
                <p className="font-medium">{fullDay(data[hover].day)}</p>
                <p className="mt-0.5 tabular-nums text-muted-foreground">{formatINR(data[hover].value)}</p>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="ml-14 mt-2 flex justify-between text-[11px] text-muted-foreground">
        {[0, Math.floor((data.length - 1) / 2), data.length - 1].map((i) => <span key={i}>{dayLabel.format(new Date(`${data[i].day}T00:00:00+05:30`))}</span>)}
      </div>
    </div>
  );
}

/**
 * Value in (up, brand) and out (down, orange) per day around one zero
 * baseline, with a legend and a per-day tooltip.
 */
export function FlowChart({ data }: { data: { day: string; inflow: string; outflow: string }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.flatMap((d) => [Number(d.inflow), Number(d.outflow)]), 0));
  const totalIn = data.reduce((a, d) => a + Number(d.inflow), 0);
  const totalOut = data.reduce((a, d) => a + Number(d.outflow), 0);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" />In · <span className="font-medium tabular-nums text-foreground">{formatINR(totalIn)}</span></span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-chart-4" />Out · <span className="font-medium tabular-nums text-foreground">{formatINR(totalOut)}</span></span>
      </div>
      <div className="flex gap-2">
        <div className="flex h-52 w-12 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-muted-foreground">
          <span>{formatCompactINR(max)}</span><span>0</span><span>{formatCompactINR(max)}</span>
        </div>
        <div className="relative h-52 flex-1">
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-border/70" />
          <div className="absolute inset-x-0 top-1/2 border-t border-border" />
          <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-border/70" />
          <div className="absolute inset-0 flex gap-[2px]" onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => {
              const inH = (Number(d.inflow) / max) * 50;
              const outH = (Number(d.outflow) / max) * 50;
              return (
                <button key={d.day} type="button" className="relative h-full flex-1 outline-none" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${fullDay(d.day)}: in ${formatINR(d.inflow)}, out ${formatINR(d.outflow)}`}>
                  {hover === i && <span className="absolute inset-0 rounded-md bg-muted/70" />}
                  <span className="absolute left-1/2 w-[70%] max-w-6 -translate-x-1/2 rounded-t-[4px] bg-primary" style={{ bottom: "calc(50% + 1px)", height: `${inH}%` }} />
                  <span className="absolute left-1/2 w-[70%] max-w-6 -translate-x-1/2 rounded-b-[4px] bg-chart-4" style={{ top: "calc(50% + 1px)", height: `${outH}%` }} />
                </button>
              );
            })}
          </div>
          {hover !== null && (
            <div className={cn("pointer-events-none absolute top-1 z-10 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg", hover > data.length / 2 ? "-translate-x-[calc(100%+8px)]" : "translate-x-2")} style={{ left: `${((hover + (hover > data.length / 2 ? 0 : 1)) / data.length) * 100}%` }}>
              <p className="font-medium">{fullDay(data[hover].day)}</p>
              <p className="mt-1 flex items-center gap-1.5 tabular-nums"><span className="size-2 rounded-sm bg-primary" />In {formatINR(data[hover].inflow)}</p>
              <p className="flex items-center gap-1.5 tabular-nums"><span className="size-2 rounded-sm bg-chart-4" />Out {formatINR(data[hover].outflow)}</p>
            </div>
          )}
        </div>
      </div>
      <div className="ml-14 mt-2 flex gap-[2px] text-[11px] text-muted-foreground">
        {data.map((d, i) => <span key={d.day} className="flex-1 text-center">{i % 3 === (data.length - 1) % 3 ? dayLabel.format(new Date(`${d.day}T00:00:00+05:30`)).replace(/ \w+$/, "") : ""}</span>)}
      </div>
    </div>
  );
}

/** A distinct colour per slice, spread around the wheel so neighbours never match. */
const sliceColor = (i: number) => `hsl(${Math.round((i * 137.508) % 360)} 55% ${i % 2 ? 52 : 60}%)`;

/** Donut chart with a legend that lists every row; hovering either highlights the other. */
export function PieChart({ rows, empty, unit = "value" }: { rows: { label: string; value: string; hint?: string }[]; empty: string; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = rows.map((r) => ({ ...r, n: Number(r.value) })).filter((r) => r.n > 0);
  const total = data.reduce((s, r) => s + r.n, 0);
  if (total === 0) return <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>;

  const R = 80;
  const r0 = 50;
  const cx = 100;
  // Round away tiny differences in trigonometry results between JS runtimes.
  const point = (angle: number, radius: number) => [
    (cx + radius * Math.sin(angle)).toFixed(4),
    (cx - radius * Math.cos(angle)).toFixed(4),
  ];
  const before = data.map((_, i) => data.slice(0, i).reduce((sum, d) => sum + d.n, 0));
  const slices = data.map((d, i) => {
    const start = (before[i] / total) * Math.PI * 2;
    const end = ((before[i] + d.n) / total) * Math.PI * 2;
    const large = end - start > Math.PI ? 1 : 0;
    const [x1, y1] = point(start, R);
    const [x2, y2] = point(end - 0.0001, R);
    const [x3, y3] = point(end - 0.0001, r0);
    const [x4, y4] = point(start, r0);
    const path = data.length === 1 ? null : `M${x1} ${y1} A${R} ${R} 0 ${large} 1 ${x2} ${y2} L${x3} ${y3} A${r0} ${r0} 0 ${large} 0 ${x4} ${y4}Z`;
    return { ...d, i, path, color: sliceColor(i), pct: (d.n / total) * 100 };
  });
  const active = hover !== null ? slices[hover] : null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <div className="relative size-52 shrink-0">
        <svg viewBox="0 0 200 200" className="size-full -rotate-0" role="img" aria-label={`Share of ${unit} by item`} onMouseLeave={() => setHover(null)}>
          {slices.map((s) => s.path
            ? <path key={s.label} d={s.path} fill={s.color} stroke="var(--card)" strokeWidth={1.5} opacity={hover === null || hover === s.i ? 1 : 0.35} onMouseEnter={() => setHover(s.i)} className="cursor-pointer transition-opacity" />
            : <circle key={s.label} cx={cx} cy={cx} r={(R + r0) / 2} fill="none" stroke={s.color} strokeWidth={R - r0} />)}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
          <p className="line-clamp-2 text-xs text-muted-foreground">{active ? active.label : "Total"}</p>
          <p className="text-base font-semibold tabular-nums">{formatINR(active ? active.n : total)}</p>
          {active && <p className="text-xs tabular-nums text-muted-foreground">{active.pct.toFixed(1)}%</p>}
        </div>
      </div>
      <ul className="max-h-52 w-full min-w-0 flex-1 space-y-0.5 overflow-y-auto pr-1 text-sm" onMouseLeave={() => setHover(null)}>
        {slices.map((s) => (
          <li key={s.label} onMouseEnter={() => setHover(s.i)} className={cn("flex items-center gap-2 rounded-md px-2 py-1 transition-colors", hover === s.i && "bg-muted")}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.label}{s.hint && <span className="ml-1.5 text-xs text-muted-foreground">{s.hint}</span>}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{s.pct.toFixed(1)}%</span>
            <span className="w-20 shrink-0 text-right tabular-nums">{formatINR(s.n)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
