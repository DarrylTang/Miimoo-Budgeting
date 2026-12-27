import { Card, PageTitle, Row } from '@/components/PlannerUI';
import { formatMoney } from '@/lib/planner';
import { BSD_TIERS, CPF_OA_TIERS, REFERENCE_NOTES } from '@/lib/plannerData';

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

export default function ReferencePage() {
  return (
    <>
      <PageTitle title="Reference">CPF and stamp duty tables used by the Planner.</PageTitle>

      <Card title="CPF OA allocation (% of wages)">
        <dl className="divide-y divide-gray-100">
          {CPF_OA_TIERS.map((tier, i) => {
            const next = CPF_OA_TIERS[i + 1];
            const label = !next ? `Age ${tier.ageFrom} and above` : i === 0 ? `Age ${next.ageFrom - 1} and below` : `Age ${tier.ageFrom}-${next.ageFrom - 1}`;
            return <Row key={tier.ageFrom} label={label} value={percent(tier.rate)} />;
          })}
        </dl>
        <p className="text-[11px] text-[#718096] mt-2">{REFERENCE_NOTES[0]}</p>
      </Card>

      <Card title="Buyer Stamp Duty tiers (residential)">
        <dl className="divide-y divide-gray-100">
          {BSD_TIERS.map((tier, i) => (
            <Row
              key={tier.above}
              label={`On the amount above ${formatMoney(tier.above)}`}
              value={percent(BSD_TIERS.slice(0, i + 1).reduce((sum, t) => sum + t.extraRate, 0))}
            />
          ))}
        </dl>
        <p className="text-[11px] text-[#718096] mt-2">{REFERENCE_NOTES[1]}</p>
      </Card>
    </>
  );
}
