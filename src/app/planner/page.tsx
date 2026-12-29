'use client';

import { Fragment, useId, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info } from 'lucide-react';
import { LocationSearch } from '@/components/LocationSearch';
import { Card, PageTitle, Row } from '@/components/PlannerUI';
import { useBudget } from '@/lib/store';
import { BSD_METHODS, calculatePlan, formatMoney, formatYears, NEVER, SPLITS, townOf, type Plan } from '@/lib/planner';
import { FLAT_TYPES, RENOVATION_RANGES } from '@/lib/plannerData';

const FIELD =
  'w-full py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base font-semibold text-[#2D3748] outline-hidden focus:border-[#F46C6C] disabled:opacity-50';
const percent = (rate: number) => `${Number((rate * 100).toFixed(4))}%`;
const oneDecimal = (n: number) => n.toFixed(1);

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-xs font-bold text-[#718096] block mb-1">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-[11px] text-[#718096] mt-1 leading-relaxed">{hint}</p>}
    </div>
  );
}

function NumberField({
  label, hint, value, onChange, unit, placeholder, disabled,
}: {
  label: string;
  hint?: ReactNode;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: '$' | '%';
  placeholder?: string;
  disabled?: boolean;
}) {
  const scale = unit === '%' ? 100 : 1;
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          {unit === '$' && <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#718096]">$</span>}
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            max={unit === '%' ? 100 : undefined}
            step="any"
            placeholder={placeholder}
            disabled={disabled}
            value={value === null ? '' : Number((value * scale).toFixed(4))}
            onChange={(e) => {
              const typed = e.target.valueAsNumber;
              onChange(Number.isNaN(typed) ? null : Math.min(Math.max(typed / scale, 0), unit === '%' ? 1 : 1e9));
            }}
            className={`${FIELD} ${unit === '$' ? 'pl-8 pr-3.5' : 'px-3.5'}`}
          />
          {unit === '%' && <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#718096]">%</span>}
        </div>
      )}
    </Field>
  );
}

function SelectField<T extends string>({
  label, hint, value, onChange, options,
}: {
  label: string;
  hint?: ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: readonly T[];
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={`${FIELD} appearance-none pl-3.5 pr-9`}>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      )}
    </Field>
  );
}

function Collapsible({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group bg-white rounded-3xl card-shadow border border-gray-100/80">
      <summary className="flex items-center justify-between p-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096]">{title}</h2>
        <ChevronDown className="w-4 h-4 text-gray-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

/** One share of take-home pay, editable as a percentage or as dollars per month. */
function ShareFields({
  name, share, takeHome, onChange,
}: {
  name: string;
  share: number | null;
  takeHome: number;
  onChange: (share: number | null) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <NumberField label={`${name} (%)`} unit="%" value={share} onChange={onChange} />
      <NumberField
        label={`${name} per month`}
        unit="$"
        disabled={takeHome <= 0}
        value={share === null || takeHome <= 0 ? null : Number((share * takeHome).toFixed(2))}
        onChange={(dollars) => onChange(dollars === null ? null : Math.min(dollars / takeHome, 1))}
      />
    </div>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 p-3 mt-2 rounded-2xl text-xs leading-relaxed bg-amber-50 text-amber-900">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Why the planner says to wait, and what applying today would cost in cash. */
function CpfShortfallWarning({ plan }: { plan: Plan }) {
  if (plan.cpfShortfallToday <= 0.5) return null;
  return (
    <Warning>
      <strong>CPF shortfall of {formatMoney(plan.cpfShortfallToday)} if you apply today.</strong> Your OA would reach{' '}
      {formatMoney(plan.oaByKeysToday)} by key collection, but your down payment is {formatMoney(plan.yourDownPayment)}. That is why
      the planner suggests waiting {formatYears(plan.yearsToApply)}. To apply today, you would need to top up{' '}
      {formatMoney(plan.cashTopUpToday)} in cash
      {plan.cashAtApplicationToday > 0.5 && `, including ${formatMoney(plan.cashAtApplicationToday)} when you apply`}. That is on top of
      the {formatMoney(plan.bigTicket)} for your proposal, wedding and renovation, against projected cash savings of{' '}
      {formatMoney(plan.savingsByKeysToday)} by key collection.
    </Warning>
  );
}

export default function PlannerPage() {
  const { planner, updatePlanner: set } = useBudget();
  const { inputs } = planner;
  const plan = calculatePlan(inputs);
  const town = townOf(inputs.location);
  const isReady = inputs.age !== null && inputs.salary !== null;
  const isFundable = plan.yearsOfOa < NEVER && plan.yearsOfSavings < NEVER;
  const applyIn = plan.yearsToApply === 0 ? 'now' : `in ${formatYears(plan.yearsToApply)}`;
  const allocated = (inputs.savingsShare ?? 0) + (inputs.spendingShare ?? 0) + (inputs.investmentShare ?? 0);
  const unallocated = plan.takeHome * (1 - allocated);
  const isFullyAllocated = Math.abs(1 - allocated) < 0.0001;
  const usesCustomShare = [inputs.downPaymentSplit, inputs.weddingSplit, inputs.renovationSplit].includes('Custom %');

  return (
    <>
      <PageTitle title="BTO Affordability Planner">
        Prices are indicative estimates only. See the Prices and Notes pages.
      </PageTitle>

      <Card title="Results">
        {!isReady ? (
          <p className="flex gap-2 text-sm text-[#2D3748]">
            <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#2C5E6E]" />
            Enter your age and salary below to see when you can apply.
          </p>
        ) : !isFundable ? (
          <p className="flex gap-2 text-sm text-[#2D3748]">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]" />
            {plan.yearsOfOa >= NEVER
              ? 'Your CPF OA contributions cannot fund this down payment.'
              : 'Your monthly savings cannot fund the proposal, wedding and renovation.'}{' '}
            Check your salary, CPF rates and savings share.
          </p>
        ) : (
          <>
            <p className="text-xs text-[#718096]">Earliest you can apply</p>
            <p className="text-2xl font-extrabold tracking-tight text-[#F46C6C]">
              {plan.yearsToApply === 0 ? 'Now' : formatYears(plan.yearsToApply)}
            </p>
            <p className="text-xs text-[#718096] mb-3">
              at age {oneDecimal(plan.ageAtApplication)}, with the down payment funded from CPF OA by key collection
            </p>

            <p
              className={`flex gap-2 p-3 rounded-2xl text-xs leading-relaxed ${
                plan.fullyCovered ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'
              }`}
            >
              {plan.fullyCovered ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {plan.fullyCovered
                  ? `You can apply ${applyIn} and should have enough saved for the proposal, wedding and renovation by key collection.`
                  : `The down payment works if you apply ${applyIn}, but you will be short by ${formatMoney(plan.shortfall)} for the proposal, wedding and renovation by key collection. Delay applying by about ${oneDecimal(plan.extraDelay)} years, or trim those costs.`}
              </span>
            </p>

            <CpfShortfallWarning plan={plan} />

            {plan.applicationShortfall > 0.5 && (
              <Warning>
                <strong>
                  Top up {formatMoney(plan.applicationShortfall)} in cash if you apply {applyIn}.
                </strong>{' '}
                {formatMoney(plan.yourApplicationPayment)} is your share of the payment due when you apply, but your OA would hold only{' '}
                {formatMoney(plan.oaAtApplication)} by then.
              </Warning>
            )}

            <dl className="divide-y divide-gray-100 mt-3">
              <Row label="Estimated BTO price" value={formatMoney(plan.price)} />
              <Row label="Your total down payment" value={formatMoney(plan.yourDownPayment)} />
              <Row label="CPF shortfall if you apply today" value={formatMoney(plan.cpfShortfallToday)} />
              <Row label="Proposal, wedding and renovation covered?" value={plan.fullyCovered ? 'Yes' : 'No'} />
              <Row label="Cash shortfall at key collection" value={formatMoney(plan.shortfall)} />
              <Row label="Extra delay to be fully ready" value={formatYears(plan.extraDelay)} />
              <Row strong label="Recommended age to apply" value={oneDecimal(plan.recommendedAge)} />
            </dl>
          </>
        )}
      </Card>

      <Card title="You">
        <div className="space-y-4">
          <NumberField label="Age" value={inputs.age} onChange={(age) => set({ age })} />
          <NumberField label="Gross salary per month" unit="$" value={inputs.salary} onChange={(salary) => set({ salary })}
            hint={`Salary above ${formatMoney(inputs.cpfCeiling ?? 0)} is not subject to CPF.`} />
          <NumberField label="CPF Ordinary Account balance" unit="$" placeholder="0" value={inputs.cpfBalance} onChange={(cpfBalance) => set({ cpfBalance })}
            hint="Optional. Reduces the down payment still to be funded." />
          <NumberField label="Cash savings" unit="$" placeholder="0" value={inputs.cashSavings} onChange={(cashSavings) => set({ cashSavings })}
            hint="Optional. Counts toward the proposal, wedding and renovation." />
        </div>
      </Card>

      <Card title="Take-home pay split">
        <div className="space-y-4">
          <p className="text-xs text-[#718096] leading-relaxed">
            {inputs.salary === null
              ? 'Enter your salary to split it in dollars.'
              : `Your take-home pay is ${formatMoney(plan.takeHome)} per month.`}{' '}
            The one-third rule is the starting point. Only savings pays for the proposal, wedding and renovation.
          </p>
          <ShareFields name="Savings" share={inputs.savingsShare} takeHome={plan.takeHome} onChange={(savingsShare) => set({ savingsShare })} />
          <ShareFields name="Spending" share={inputs.spendingShare} takeHome={plan.takeHome} onChange={(spendingShare) => set({ spendingShare })} />
          <ShareFields name="Investments" share={inputs.investmentShare} takeHome={plan.takeHome} onChange={(investmentShare) => set({ investmentShare })} />
          {!isFullyAllocated && (
            <Warning>
              These add up to {percent(allocated)}, not 100%.
              {plan.takeHome > 0 &&
                (unallocated > 0
                  ? ` ${formatMoney(unallocated)} per month is not allocated.`
                  : ` That is ${formatMoney(-unallocated)} per month more than your take-home pay.`)}
            </Warning>
          )}
        </div>
      </Card>

      <Card title="Flat">
        <div className="space-y-4">
          <Field label="Town, neighbourhood or MRT" hint={town && `Priced as ${town.town} (${town.category}).`}>
            {(id) => <LocationSearch id={id} value={inputs.location} onChange={(location) => set({ location })} className={FIELD} />}
          </Field>
          <SelectField label="Flat type" value={inputs.flatType} options={FLAT_TYPES} onChange={(flatType) => set({ flatType })} />
          <NumberField label="BTO waiting time (years)" value={inputs.waitYears} onChange={(waitYears) => set({ waitYears })}
            hint="Application to key collection. Typically 3-4 years." />
          <NumberField label="Price override" unit="$" value={inputs.priceOverride} onChange={(priceOverride) => set({ priceOverride })}
            hint="Optional. Leave blank to use the Prices page estimate." />
          <SelectField label="Who pays the down payment?" value={inputs.downPaymentSplit} options={SPLITS} onChange={(downPaymentSplit) => set({ downPaymentSplit })} />
        </div>
      </Card>

      <Card title="Proposal, wedding and renovation">
        <div className="space-y-4">
          <NumberField label="Proposal cost, paid by you" unit="$" value={inputs.proposalCost} onChange={(proposalCost) => set({ proposalCost })}
            hint="Not split. Rough guide: Asia $10-15k, EU $20k, USA $30k." />
          <NumberField label="Wedding cost, before split" unit="$" value={inputs.weddingCost} onChange={(weddingCost) => set({ weddingCost })}
            hint={
              <>
                Hotel (~25 tables) $60-85k, 5-star $110-180k, Malay $30-60k, Indian $40-90k. Refer:
                {[
                  ['SB banquets', 'https://singaporebrides.com/wedding-banquet-price-list/'],
                  ['SB unique venues', 'https://singaporebrides.com/alternative-unique-wedding-venues-price-list/'],
                  ['Vows.sg', 'https://www.vows.sg/guides/wedding-banquet-price-list-singapore-2026'],
                  ['Bridely', 'https://www.bridely.sg/venues'],
                  ['Budget calculator', 'https://themoneybees.co/calculators/wedding-budget'],
                ].map(([label, url], i) => (
                  <Fragment key={url}>
                    {i ? ' · ' : ' '}
                    <a href={url} target="_blank" rel="noopener noreferrer" className="underline font-semibold text-[#2C5E6E]">{label}</a>
                  </Fragment>
                ))}
              </>
            } />
          <NumberField label="Wedding angbao received" unit="$" value={inputs.weddingAngbao} onChange={(weddingAngbao) => set({ weddingAngbao })}
            hint="Total angbao, taken off the wedding cost before the split. $0 is conservative." />
          <SelectField label="Wedding cost split" value={inputs.weddingSplit} options={SPLITS} onChange={(weddingSplit) => set({ weddingSplit })} />
          <NumberField label="Renovation cost, before split" unit="$" value={inputs.renovationCost} onChange={(renovationCost) => set({ renovationCost })}
            hint={`Typical for a ${inputs.flatType}: ${RENOVATION_RANGES[inputs.flatType]}.`} />
          <SelectField label="Renovation cost split" value={inputs.renovationSplit} options={SPLITS} onChange={(renovationSplit) => set({ renovationSplit })} />
          {usesCustomShare && (
            <NumberField label="Your custom share" unit="%" value={inputs.customShare} onChange={(customShare) => set({ customShare })}
              hint='Used wherever "Custom %" is chosen, including the down payment.' />
          )}
        </div>
      </Card>

      <Collapsible title="Assumptions">
        <div className="space-y-4">
          <NumberField label="Payment at application (of price)" unit="%" value={inputs.applicationRate} onChange={(applicationRate) => set({ applicationRate })} />
          <NumberField label="Payment at key collection (of price)" unit="%" value={inputs.keyCollectionRate} onChange={(keyCollectionRate) => set({ keyCollectionRate })} />
          <SelectField label="Buyer Stamp Duty method" value={inputs.bsdMethod} options={BSD_METHODS} onChange={(bsdMethod) => set({ bsdMethod })}
            hint='"Tiered (IRAS)" is the actual schedule and is lower on HDB-priced flats.' />
          {inputs.bsdMethod === 'Flat rate' && (
            <NumberField label="Buyer Stamp Duty flat rate" unit="%" value={inputs.bsdFlatRate} onChange={(bsdFlatRate) => set({ bsdFlatRate })} />
          )}
          <NumberField label="Employee CPF contribution rate" unit="%" value={inputs.employeeCpfRate} onChange={(employeeCpfRate) => set({ employeeCpfRate })}
            hint="Employee share for age 55 and below." />
          <NumberField label="CPF monthly salary ceiling" unit="$" value={inputs.cpfCeiling} onChange={(cpfCeiling) => set({ cpfCeiling })}
            hint="Ordinary Wage ceiling from 1 Jan 2026. Verify at cpf.gov.sg." />
          <dl>
            <Row label="OA allocation of salary (set by your age)" value={percent(plan.oaRate)} />
          </dl>
        </div>
      </Collapsible>

      <Collapsible title="Step 1: Down payment and CPF OA">
        <dl className="divide-y divide-gray-100">
          <Row label="BTO price (estimate)" value={formatMoney(plan.price)} />
          <Row label="Payment at application" value={formatMoney(plan.atApplication)} />
          <Row label="Payment at key collection" value={formatMoney(plan.atKeyCollection)} />
          <Row label="Buyer Stamp Duty" value={formatMoney(plan.bsd)} />
          <Row label="Total down payment, before split" value={formatMoney(plan.totalDownPayment)} />
          <Row label="Your share" value={percent(plan.yourShare)} />
          <Row strong label="Your down payment" value={formatMoney(plan.yourDownPayment)} />
          <Row label="Still to fund, after current OA" value={formatMoney(plan.downPaymentToFund)} />
          <Row label="Salary subject to CPF, per month" value={formatMoney(plan.cpfSalary)} />
          <Row label="OA contribution per month" value={formatMoney(plan.monthlyOa)} />
          <Row label="Years of OA contributions needed" value={plan.yearsOfOa.toFixed(2)} />
          <Row strong label="Years before applying, less waiting time" value={plan.yearsToApply.toFixed(2)} />
        </dl>
      </Collapsible>

      <Collapsible title="Step 2: Take-home split and big-ticket items">
        <dl className="divide-y divide-gray-100">
          <Row label="Employee CPF per month" value={formatMoney(plan.employeeCpf)} />
          <Row label="Take-home pay per month" value={formatMoney(plan.takeHome)} />
          <Row label="Savings per month" value={formatMoney(plan.monthlySavings)} />
          <Row label="Spending per month" value={formatMoney(plan.monthlySpending)} />
          <Row label="Investments and insurance per month" value={formatMoney(plan.monthlyInvestment)} />
          <Row label="Proposal" value={formatMoney(plan.proposal)} />
          <Row label="Wedding, your share after angbao" value={formatMoney(plan.wedding)} />
          <Row label="Renovation, your share" value={formatMoney(plan.renovation)} />
          <Row strong label="Total big-ticket needed" value={formatMoney(plan.bigTicket)} />
          <Row label="Still to save, after current savings" value={formatMoney(plan.bigTicketToSave)} />
          <Row label="Years of savings needed" value={plan.yearsOfSavings.toFixed(2)} />
          <Row strong label="Years before applying, less waiting time" value={plan.yearsForBigTicket.toFixed(2)} />
        </dl>
      </Collapsible>

      <Collapsible title="Step 3: Can you do both?">
        <h3 className="text-xs font-bold text-[#2D3748]">CPF OA, if you apply today</h3>
        <dl className="divide-y divide-gray-100">
          <Row label="CPF OA by key collection" value={formatMoney(plan.oaByKeysToday)} />
          <Row label="Your down payment" value={formatMoney(plan.yourDownPayment)} />
          <Row strong label="CPF shortfall" value={formatMoney(plan.cpfShortfallToday)} />
          <Row label="Cash top-up needed when you apply" value={formatMoney(plan.cashAtApplicationToday)} />
          <Row label="Total cash top-up needed" value={formatMoney(plan.cashTopUpToday)} />
          <Row label="Wait for CPF to cover it instead" value={formatYears(plan.yearsToApply)} />
        </dl>
        {isReady && isFundable && <CpfShortfallWarning plan={plan} />}

        <h3 className="text-xs font-bold text-[#2D3748] mt-5">Cash, if you wait for CPF</h3>
        <dl className="divide-y divide-gray-100">
          <Row label="Years until key collection, if you apply at the earliest" value={plan.yearsToKeys.toFixed(2)} />
          <Row label="Cash savings by then" value={formatMoney(plan.savingsByKeys)} />
          <Row label="Shortfall against big-ticket needs" value={formatMoney(plan.shortfall)} />
          <Row label="Fully covered?" value={plan.fullyCovered ? 'Yes' : 'No'} />
          <Row label="Extra years to delay" value={plan.extraDelay.toFixed(2)} />
          <Row label="Years until fully ready to apply" value={plan.yearsToFullyReady.toFixed(2)} />
          <Row strong label="Recommended age to apply" value={oneDecimal(plan.recommendedAge)} />
        </dl>
      </Collapsible>
    </>
  );
}
