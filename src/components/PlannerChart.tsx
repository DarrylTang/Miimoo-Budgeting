'use client';

import { useState } from 'react';
import { formatMoney } from '@/lib/planner';

const W = 340;
const H = 190;
const PAD = { top: 10, right: 10, bottom: 34, left: 44 };
// Both checked for contrast on white and for colour-blind separation; the target is also dashed
const SAVED = '#2f9e8f';
const TARGET = '#e5484d';

function niceMax(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * unit >= value) ?? 10) * unit;
}

const compact = (value: number) =>
  '$' + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(value);

interface PlannerChartProps {
  savedLabel: string;
  targetLabel: string;
  /** Amount at year 0, 1, 2... */
  saved: number[];
  target: number;
}

/** A growing balance against a fixed target. Touch, hover or use the arrow keys to read a year. */
export function PlannerChart({ savedLabel, targetLabel, saved, target }: PlannerChartProps) {
  const last = saved.length - 1;
  const fundedYear = saved.findIndex((value) => value >= target);
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? (fundedYear === -1 ? last : fundedYear);

  const max = niceMax(Math.max(target, ...saved));
  const x = (i: number) => PAD.left + (i / last) * (W - PAD.left - PAD.right);
  const y = (value: number) => H - PAD.bottom - (value / max) * (H - PAD.top - PAD.bottom);

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const position = (((e.clientX - box.left) / box.width) * W - PAD.left) / (W - PAD.left - PAD.right);
    setPicked(Math.min(last, Math.max(0, Math.round(position * last))));
  };

  return (
    <div>
      <div aria-live="polite" className="text-xs text-[#718096] mb-2">
        <p className="font-bold text-[#2D3748] mb-1">
          {year === 0 ? 'Today' : `Year ${year}`}
          {year === fundedYear && ' · first year funded'}
        </p>
        <p className="flex items-center gap-2">
          <svg width="16" height="4" aria-hidden><line x1="0" x2="16" y1="2" y2="2" stroke={SAVED} strokeWidth="2" /></svg>
          <span className="font-bold text-[#2D3748] tabular-nums">{formatMoney(saved[year])}</span> {savedLabel}
        </p>
        <p className="flex items-center gap-2">
          <svg width="16" height="4" aria-hidden><line x1="0" x2="16" y1="2" y2="2" stroke={TARGET} strokeWidth="2" strokeDasharray="4 3" /></svg>
          <span className="font-bold text-[#2D3748] tabular-nums">{formatMoney(target)}</span> {targetLabel}
        </p>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${savedLabel} against ${targetLabel} by year. Full figures are in the table below.`}
        tabIndex={0}
        className="w-full touch-pan-y rounded-xl outline-hidden focus-visible:ring-2 focus-visible:ring-[#2C5E6E]"
        onPointerMove={pick}
        onPointerDown={pick}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setPicked(Math.max(0, year - 1));
          if (e.key === 'ArrowRight') setPicked(Math.min(last, year + 1));
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <g key={step}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(max * step)} y2={y(max * step)} stroke="#EDF2F7" />
            <text x={PAD.left - 6} y={y(max * step) + 3} textAnchor="end" fontSize="10" fill="#718096">
              {compact(max * step)}
            </text>
          </g>
        ))}
        {saved.map((_, i) =>
          i % 2 === 0 ? (
            <text key={i} x={x(i)} y={H - PAD.bottom + 14} textAnchor="middle" fontSize="10" fill="#718096">
              {i}
            </text>
          ) : null
        )}
        <text x={(PAD.left + W - PAD.right) / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#718096">
          Years from now
        </text>

        <line x1={x(year)} x2={x(year)} y1={PAD.top} y2={H - PAD.bottom} stroke="#CBD5E0" />
        <line x1={x(0)} x2={x(last)} y1={y(target)} y2={y(target)} stroke={TARGET} strokeWidth="2" strokeDasharray="6 4" />
        <polyline
          points={saved.map((value, i) => `${x(i)},${y(value)}`).join(' ')}
          fill="none" stroke={SAVED} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
        />
        <circle cx={x(year)} cy={y(saved[year])} r="4.5" fill={SAVED} stroke="#fff" strokeWidth="2" />
      </svg>
    </div>
  );
}
