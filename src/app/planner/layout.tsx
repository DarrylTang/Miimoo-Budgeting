'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookText, ChevronLeft, LineChart, MapPin, StickyNote, Tags, Wallet, X, Calculator } from 'lucide-react';
import { Header } from '@/components/Header';
import { PinAuthModal } from '@/components/PinAuthModal';
import { useBudget } from '@/lib/store';

const TITLE = 'Big Ticket Future Planner';

const PAGES = [
  { href: '/planner', label: 'Planner', icon: Calculator, tone: 'bg-[#FFF0F0] text-[#F46C6C]' },
  { href: '/planner/prices', label: 'Prices', icon: Tags, tone: 'bg-[#FFF7ED] text-[#F97316]' },
  { href: '/planner/areas', label: 'Areas', icon: MapPin, tone: 'bg-[#E0F4F1] text-[#58B5A7]' },
  { href: '/planner/reference', label: 'Reference', icon: BookText, tone: 'bg-[#EDE9FE] text-[#8B5CF6]' },
  { href: '/planner/timeline', label: 'Timeline', icon: LineChart, tone: 'bg-[#E0F2FE] text-[#0284C7]' },
  { href: '/planner/notes', label: 'Notes', icon: StickyNote, tone: 'bg-[#FEF3C7] text-[#D97706]' },
];

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  const { isUnlocked } = useBudget();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const pathname = usePathname();
  const closeDrawer = () => setIsDrawerOpen(false);

  if (!isUnlocked) return <PinAuthModal isOpen />;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#2D3748]">
      <div className="w-full max-w-md mx-auto min-h-screen flex flex-col bg-[#F7F8FA] relative shadow-xs">
        <Header
          onOpenDrawer={() => setIsDrawerOpen(true)}
          title={TITLE}
          action={
            <Link
              href="/"
              aria-label="Back to Budgeting"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 active:scale-95 transition-all"
            >
              <Wallet className="w-5 h-5 text-[#2D3748]" strokeWidth={2.2} />
            </Link>
          }
        />
        <main className="flex-1 w-full px-4 pt-2 pb-safe space-y-4">{children}</main>
      </div>

      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex select-none">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={closeDrawer} />
          <nav
            aria-label="Planner pages"
            className="relative w-4/5 max-w-xs bg-white h-full shadow-2xl z-10 flex flex-col overflow-y-auto animate-in slide-in-from-left duration-200"
          >
            <div className="p-5 pb-3 pt-[calc(env(safe-area-inset-top)+1.25rem)] flex items-center justify-between border-b border-gray-100">
              <span className="text-xs font-bold uppercase tracking-wider text-[#718096]">{TITLE}</span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close menu"
                className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 active:scale-95 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1 flex-1">
              {PAGES.map(({ href, label, icon: Icon, tone }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={closeDrawer}
                  aria-current={pathname === href ? 'page' : undefined}
                  className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 aria-[current=page]:bg-[#FFF5F5] transition-colors"
                >
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center ${tone}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="font-semibold text-sm text-[#2D3748]">{label}</span>
                </Link>
              ))}
            </div>
            <div className="p-3 border-t border-gray-100 pb-safe">
              <Link
                href="/"
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <span className="w-9 h-9 rounded-full bg-[#F1F5F9] text-[#64748B] flex items-center justify-center">
                  <ChevronLeft className="w-4 h-4" />
                </span>
                <span className="font-semibold text-sm text-[#2D3748]">Back to Budgeting</span>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
