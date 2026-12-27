'use client';

import { useState } from 'react';
import { Card, CategoryBadge, PageTitle, Row, SearchInput } from '@/components/PlannerUI';
import { formatMoney } from '@/lib/planner';
import { FLAT_TYPES, PRICES, RENOVATION_RANGES } from '@/lib/plannerData';

export default function PricesPage() {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const towns = PRICES.filter((p) => `${p.town} ${p.category}`.toLowerCase().includes(query));

  return (
    <>
      <PageTitle title="Prices">
        Rough mid-range estimates before grants, based on 2026 launch ranges reported in the press. HDB sets actual prices at launch,
        and they vary by project, level and facing.
      </PageTitle>
      <SearchInput value={search} onChange={setSearch} label="Search town or category" />

      {towns.map((p) => (
        <Card key={p.town}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-bold text-sm">{p.town}</h2>
            <CategoryBadge category={p.category} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {FLAT_TYPES.map((type) => (
              <div key={type} className="bg-gray-50 rounded-xl py-2">
                <dt className="text-[11px] text-[#718096]">{type}</dt>
                <dd className="text-sm font-extrabold tabular-nums">{formatMoney(p.prices[type])}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[11px] text-[#718096] mt-2">{p.remarks}</p>
        </Card>
      ))}
      {towns.length === 0 && <p className="text-sm text-center text-[#718096] py-6">No towns match your search.</p>}

      <Card title="Typical renovation cost">
        <dl className="divide-y divide-gray-100">
          {FLAT_TYPES.map((type) => (
            <Row key={type} label={type} value={RENOVATION_RANGES[type]} />
          ))}
        </dl>
        <p className="text-[11px] text-[#718096] mt-2">General market ranges. Treat as a rough guide and enter your own in the Planner.</p>
      </Card>
    </>
  );
}
