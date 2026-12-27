'use client';

import { useState } from 'react';
import { Card, CategoryBadge, PageTitle, SearchInput } from '@/components/PlannerUI';
import { townOf } from '@/lib/planner';
import { AREAS } from '@/lib/plannerData';

export default function AreasPage() {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const areas = AREAS.filter((area) => area.join(' ').toLowerCase().includes(query));

  return (
    <>
      <PageTitle title="Areas">
        Each location is priced as its nearest HDB town. This is a best fit for pricing, not official HDB boundaries.
      </PageTitle>
      <SearchInput value={search} onChange={setSearch} label="Search location, town or type" />

      <Card title={`${areas.length} location${areas.length === 1 ? '' : 's'}`}>
        <ul className="divide-y divide-gray-100">
          {areas.map(([name, town, type]) => (
            <li key={name} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{name}</p>
                <p className="text-[11px] text-[#718096]">
                  Priced as {town} · {type}
                </p>
              </div>
              <CategoryBadge category={townOf(name)?.category ?? 'Town not found'} />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
