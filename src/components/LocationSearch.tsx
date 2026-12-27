'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { AREAS } from '@/lib/plannerData';

/** Locations matching the text: name starts with it, then name contains it, then priced as that town. */
function searchAreas(text: string) {
  const query = text.trim().toLowerCase();
  if (!query) return [];
  const rank = ([name, town]: (typeof AREAS)[number]) => {
    const at = name.toLowerCase().indexOf(query);
    return at === 0 ? 0 : at > 0 ? 1 : town.toLowerCase().includes(query) ? 2 : 3;
  };
  return AREAS.filter((area) => rank(area) < 3).sort((a, b) => rank(a) - rank(b));
}

interface LocationSearchProps {
  id: string;
  value: string;
  onChange: (location: string) => void;
  className: string;
}

/** Type-to-search picker. Only a listed location can be chosen; leaving without choosing keeps the current one. */
export function LocationSearch({ id, value, onChange, className }: LocationSearchProps) {
  const [query, setQuery] = useState<string | null>(null); // null = not searching
  const [active, setActive] = useState(0);
  const matches = searchAreas(query ?? '');
  const isOpen = !!query?.trim();
  const optionId = (index: number) => `${id}-option-${index}`;

  const choose = (location: string) => {
    onChange(location);
    setQuery(null);
  };
  const moveTo = (index: number) => {
    setActive(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <div className="relative">
      <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={isOpen && matches.length > 0 ? optionId(active) : undefined}
        autoComplete="off"
        placeholder="Type to search"
        value={query ?? value}
        onFocus={(e) => e.target.select()}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setQuery(null);
          if (!isOpen || matches.length === 0) return;
          if (e.key === 'ArrowDown') moveTo(Math.min(active + 1, matches.length - 1));
          else if (e.key === 'ArrowUp') moveTo(Math.max(active - 1, 0));
          else if (e.key === 'Enter') choose(matches[active][0]);
          else return;
          e.preventDefault();
        }}
        className={`${className} pl-10 pr-3.5`}
      />
      {isOpen && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Matching locations"
          // Keep focus in the input so tapping or scrolling the list does not close it
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 inset-x-0 top-full mt-1 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg py-1"
        >
          {matches.map(([name, town], index) => (
            <li
              key={name}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              onClick={() => choose(name)}
              className={`px-3.5 py-2.5 cursor-pointer ${index === active ? 'bg-[#FFF5F5]' : 'hover:bg-gray-50'}`}
            >
              <span className="block text-sm font-semibold text-[#2D3748]">{name}</span>
              {town !== name && <span className="block text-[11px] text-[#718096]">Priced as {town}</span>}
            </li>
          ))}
          {matches.length === 0 && <li className="px-3.5 py-2.5 text-sm text-[#718096]">No locations match.</li>}
        </ul>
      )}
    </div>
  );
}
