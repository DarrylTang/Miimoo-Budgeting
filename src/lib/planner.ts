import { AREAS, BSD_TIERS, CPF_OA_TIERS, FLAT_TYPES, PRICES, type FlatType } from './plannerData.ts';

export const SPLITS = ['50/50 with spouse', 'I pay 100%', 'Custom %'] as const;
export const BSD_METHODS = ['Flat rate', 'Tiered (IRAS)'] as const;

/** Planner sheet inputs. A cleared number is null and counts as 0, like a blank Excel cell. */
export interface PlannerInputs {
  age: number | null;
  salary: number | null;
  cpfBalance: number | null;
  cashSavings: number | null;
  location: string;
  flatType: FlatType;
  waitYears: number | null;
  priceOverride: number | null;
  downPaymentSplit: (typeof SPLITS)[number];
  proposalCost: number | null;
  weddingCost: number | null;
  /** Dollars received, before the split (the workbook used a percentage) */
  weddingAngbao: number | null;
  weddingSplit: (typeof SPLITS)[number];
  renovationCost: number | null;
  renovationSplit: (typeof SPLITS)[number];
  customShare: number | null;
  applicationRate: number | null;
  keyCollectionRate: number | null;
  bsdMethod: (typeof BSD_METHODS)[number];
  bsdFlatRate: number | null;
  employeeCpfRate: number | null;
  cpfCeiling: number | null;
  /** Shares of take-home pay. Only savings affects the results. */
  savingsShare: number | null;
  spendingShare: number | null;
  investmentShare: number | null;
}

export interface PlannerState {
  inputs: PlannerInputs;
  updatedAt: number;
}

/** Workbook defaults, except the personal figures: this file is public, so those start blank. */
export const DEFAULT_INPUTS: PlannerInputs = {
  age: null,
  salary: null,
  cpfBalance: null,
  cashSavings: null,
  location: 'Yishun',
  flatType: '5-room',
  waitYears: 3,
  priceOverride: null,
  downPaymentSplit: '50/50 with spouse',
  proposalCost: 20000,
  weddingCost: 0,
  weddingAngbao: 0,
  weddingSplit: '50/50 with spouse',
  renovationCost: 120000,
  renovationSplit: '50/50 with spouse',
  customShare: 0.6,
  applicationRate: 0.05,
  keyCollectionRate: 0.2,
  bsdMethod: 'Flat rate',
  bsdFlatRate: 0.03,
  employeeCpfRate: 0.2,
  cpfCeiling: 8000,
  savingsShare: 1 / 3,
  spendingShare: 1 / 3,
  investmentShare: 1 / 3,
};

export const EMPTY_PLANNER: PlannerState = { inputs: DEFAULT_INPUTS, updatedAt: 0 };

const CHOICES: Partial<Record<keyof PlannerInputs, readonly string[]>> = {
  location: AREAS.map(([name]) => name),
  flatType: FLAT_TYPES,
  downPaymentSplit: SPLITS,
  weddingSplit: SPLITS,
  renovationSplit: SPLITS,
  bsdMethod: BSD_METHODS,
};
const FRACTIONS = new Set<string>([
  'customShare', 'applicationRate', 'keyCollectionRate', 'bsdFlatRate', 'employeeCpfRate',
  'savingsShare', 'spendingShare', 'investmentShare',
]);

/** Accept only known fields with sane values; anything else (cloud, backup file, old version) falls back to the default. */
export function sanitizeInputs(raw: unknown): PlannerInputs {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const entries = Object.entries(DEFAULT_INPUTS).map(([key, fallback]) => {
    const value = source[key];
    const choices = CHOICES[key as keyof PlannerInputs];
    if (choices) return [key, choices.includes(value as string) ? value : fallback];
    if (value === null) return [key, null];
    if (typeof value !== 'number' || !Number.isFinite(value)) return [key, fallback];
    return [key, Math.min(Math.max(value, 0), FRACTIONS.has(key) ? 1 : 1e9)];
  });
  return Object.fromEntries(entries) as PlannerInputs;
}

export function sanitizePlanner(raw: unknown): PlannerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const { inputs, updatedAt } = raw as Partial<PlannerState>;
  return { inputs: sanitizeInputs(inputs), updatedAt: Number(updatedAt) || 0 };
}

export function townOf(location: string) {
  const town = AREAS.find(([name]) => name === location)?.[1];
  return PRICES.find((p) => p.town === town);
}

/** Years shown when a goal can never be funded because nothing is being set aside. */
export const NEVER = 99;

/** The Planner sheet, step by step. Comments give the matching cells. */
export function calculatePlan(inputs: PlannerInputs) {
  const n = (value: number | null) => value ?? 0;
  const share = (split: PlannerInputs['weddingSplit']) =>
    split === '50/50 with spouse' ? 0.5 : split === 'I pay 100%' ? 1 : n(inputs.customShare);
  const age = n(inputs.age);
  const wait = n(inputs.waitYears);

  // Step 1: down payment and CPF OA (B41, B44:B55)
  const oaRate = CPF_OA_TIERS.filter((t) => t.ageFrom <= age).at(-1)!.rate;
  const price = n(inputs.priceOverride) || (townOf(inputs.location)?.prices[inputs.flatType] ?? 0);
  const atApplication = price * n(inputs.applicationRate);
  const atKeyCollection = price * n(inputs.keyCollectionRate);
  const bsd =
    inputs.bsdMethod === 'Tiered (IRAS)'
      ? BSD_TIERS.reduce((sum, t) => sum + Math.max(0, price - t.above) * t.extraRate, 0)
      : price * n(inputs.bsdFlatRate);
  const totalDownPayment = atApplication + atKeyCollection + bsd;
  const yourShare = share(inputs.downPaymentSplit);
  const yourDownPayment = totalDownPayment * yourShare;
  const downPaymentToFund = Math.max(0, yourDownPayment - n(inputs.cpfBalance));
  const cpfSalary = Math.min(n(inputs.salary), n(inputs.cpfCeiling));
  const monthlyOa = cpfSalary * oaRate;
  const yearsOfOa = monthlyOa > 0 ? downPaymentToFund / (monthlyOa * 12) : NEVER;
  const yearsToApply = Math.max(0, yearsOfOa - wait);

  // Step 2: one-third rule and big-ticket items (B58:B69)
  const employeeCpf = cpfSalary * n(inputs.employeeCpfRate);
  const takeHome = n(inputs.salary) - employeeCpf;
  const monthlySavings = takeHome * n(inputs.savingsShare);
  const monthlySpending = takeHome * n(inputs.spendingShare);
  const monthlyInvestment = takeHome * n(inputs.investmentShare);
  const proposal = n(inputs.proposalCost);
  const wedding = Math.max(0, n(inputs.weddingCost) - n(inputs.weddingAngbao)) * share(inputs.weddingSplit);
  const renovation = n(inputs.renovationCost) * share(inputs.renovationSplit);
  const bigTicket = proposal + wedding + renovation;
  const bigTicketToSave = Math.max(0, bigTicket - n(inputs.cashSavings));
  const yearsOfSavings = monthlySavings > 0 ? bigTicketToSave / (monthlySavings * 12) : NEVER;
  const yearsForBigTicket = Math.max(0, yearsOfSavings - wait);

  // Step 3: both together (B72:B79)
  const yearsToKeys = yearsToApply + wait;
  const savingsByKeys = n(inputs.cashSavings) + monthlySavings * 12 * yearsToKeys;
  const shortfall = Math.max(0, bigTicket - savingsByKeys);
  const fullyCovered = shortfall <= 0.5;
  const extraDelay = Math.max(0, yearsForBigTicket - yearsToApply);
  const yearsToFullyReady = Math.max(yearsToApply, yearsForBigTicket);

  // Not in the workbook: applying today instead of waiting. The CPF shortfall is what yearsToApply waits out.
  const oaByKeysToday = n(inputs.cpfBalance) + monthlyOa * 12 * wait;
  const cpfShortfallToday = Math.max(0, yourDownPayment - oaByKeysToday);
  const savingsByKeysToday = n(inputs.cashSavings) + monthlySavings * 12 * wait;

  // Not in the workbook: it only checks the OA covers everything by key collection,
  // but the first payment is due when you apply.
  const yourApplicationPayment = atApplication * yourShare;
  const oaAtApplication = n(inputs.cpfBalance) + monthlyOa * 12 * yearsToApply;
  const applicationShortfall = Math.max(0, yourApplicationPayment - oaAtApplication);
  // Cash paid at application also reduces what the OA must cover later, so the two gaps overlap
  const cashAtApplicationToday = Math.max(0, yourApplicationPayment - n(inputs.cpfBalance));
  const cashTopUpToday = Math.max(cpfShortfallToday, cashAtApplicationToday);

  return {
    oaRate, price, atApplication, atKeyCollection, bsd, totalDownPayment, yourShare, yourDownPayment,
    downPaymentToFund, cpfSalary, monthlyOa, yearsOfOa, yearsToApply,
    employeeCpf, takeHome, monthlySavings, monthlySpending, monthlyInvestment, proposal, wedding, renovation, bigTicket,
    bigTicketToSave, yearsOfSavings, yearsForBigTicket,
    yearsToKeys, savingsByKeys, shortfall, fullyCovered, extraDelay, yearsToFullyReady,
    ageAtApplication: age + yearsToApply,
    recommendedAge: age + yearsToFullyReady,
    oaByKeysToday, cpfShortfallToday, savingsByKeysToday, cashAtApplicationToday, cashTopUpToday,
    yourApplicationPayment, oaAtApplication, applicationShortfall,
  };
}

export type Plan = ReturnType<typeof calculatePlan>;

/** Timeline sheet: years 0 to 12. */
export function projectTimeline(inputs: PlannerInputs, plan: Plan) {
  return Array.from({ length: 13 }, (_, year) => ({
    year,
    age: (inputs.age ?? 0) + year,
    oa: (inputs.cpfBalance ?? 0) + plan.monthlyOa * 12 * year,
    savings: (inputs.cashSavings ?? 0) + plan.monthlySavings * 12 * year,
  }));
}

export const formatMoney = (value: number) => '$' + Math.round(value).toLocaleString('en-SG');

/** "2 yrs 4 mths", rounded up to the next month like the workbook. */
export function formatYears(years: number): string {
  const months = Math.ceil(Number((years * 12).toFixed(6)));
  return `${Math.floor(months / 12)} yrs ${months % 12} mths`;
}
