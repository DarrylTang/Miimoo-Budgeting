'use client';

import Link from 'next/link';
import { PlannerChart } from '@/components/PlannerChart';
import { Card, PageTitle } from '@/components/PlannerUI';
import { calculatePlan, formatMoney, projectTimeline } from '@/lib/planner';
import { useBudget } from '@/lib/store';

export default function TimelinePage() {
  const { inputs } = useBudget().planner;
  const plan = calculatePlan(inputs);
  const rows = projectTimeline(inputs, plan);

  if (inputs.age === null || inputs.salary === null) {
    return (
      <>
        <PageTitle title="Timeline">Year-by-year projection based on your Planner inputs.</PageTitle>
        <Card>
          <p className="text-sm">
            Enter your age and salary in the{' '}
            <Link href="/planner" className="font-bold underline text-[#2C5E6E]">
              Planner
            </Link>{' '}
            to see your projection.
          </p>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageTitle title="Timeline">
        A goal is funded where the lines cross. You can apply that many years from now, minus the BTO waiting time.
      </PageTitle>

      <Card title="CPF OA vs down payment">
        <PlannerChart savedLabel="CPF OA" targetLabel="down payment needed" saved={rows.map((r) => r.oa)} target={plan.yourDownPayment} />
      </Card>

      <Card title="Savings vs proposal, wedding and renovation">
        <PlannerChart savedLabel="cash savings" targetLabel="big-ticket needed" saved={rows.map((r) => r.savings)} target={plan.bigTicket} />
      </Card>

      <Card title="Year by year">
        <p className="text-[11px] text-[#718096] mb-2">
          Down payment needed: {formatMoney(plan.yourDownPayment)}. Big-ticket needed: {formatMoney(plan.bigTicket)}. Funded amounts are
          marked ✓.
        </p>
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-[#718096] text-right border-b border-gray-100">
              <th scope="col" className="text-left font-bold py-2">Year</th>
              <th scope="col" className="font-bold">Age</th>
              <th scope="col" className="font-bold">CPF OA</th>
              <th scope="col" className="font-bold">Savings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.year} className="text-right">
                <th scope="row" className="text-left font-semibold py-2">{r.year}</th>
                <td>{r.age}</td>
                <td className="font-semibold">{r.oa >= plan.yourDownPayment && '✓ '}{formatMoney(r.oa)}</td>
                <td className="font-semibold">{r.savings >= plan.bigTicket && '✓ '}{formatMoney(r.savings)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
