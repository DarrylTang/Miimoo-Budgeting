import type { ReactNode } from 'react';
import { Search } from 'lucide-react';

export function PageTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-1">
      <h1 className="text-lg font-extrabold text-[#2D3748] tracking-tight">{title}</h1>
      <p className="text-xs text-[#718096] mt-0.5 leading-relaxed">{children}</p>
    </div>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-3xl p-5 card-shadow border border-gray-100/80">
      {title && <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export function Row({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-[#2D3748]">
      <dt className={`text-xs ${strong ? 'font-bold' : 'text-[#718096]'}`}>{label}</dt>
      <dd className={`text-sm text-right tabular-nums shrink-0 ${strong ? 'font-extrabold' : 'font-semibold'}`}>{value}</dd>
    </div>
  );
}

export function CategoryBadge({ category }: { category: string }) {
  const tone = category.startsWith('Prime')
    ? 'bg-[#EDE9FE] text-[#6D28D9]'
    : category.startsWith('Plus')
      ? 'bg-[#FEF3C7] text-[#92400E]'
      : 'bg-[#E0F4F1] text-[#2C5E6E]';
  return <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${tone}`}>{category}</span>;
}

export function SearchInput({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative">
      <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={label}
        className="w-full pl-10 pr-3.5 py-3 bg-white border border-gray-200 rounded-2xl text-base font-medium text-[#2D3748] outline-hidden focus:border-[#F46C6C]"
      />
    </div>
  );
}
