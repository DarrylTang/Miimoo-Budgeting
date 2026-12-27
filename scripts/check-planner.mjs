// Run: node --experimental-strip-types scripts/check-planner.mjs
import assert from 'node:assert/strict';
import { calculatePlan, DEFAULT_INPUTS, formatYears, projectTimeline, sanitizeInputs, sanitizePlanner } from '../src/lib/planner.ts';
import { AREAS, PRICES } from '../src/lib/plannerData.ts';
import { mergeSnapshots } from '../convex/syncMerge.ts';

// [inputs changed from the defaults, results]. Results came from evaluating the workbook's own formulas, not planner.ts.
const CASES = [
  [{"age": 30, "salary": 6000, "cpfBalance": 10000, "cashSavings": 5000}, {"oaRate": 0.23, "price": 520000, "bsd": 15600.0, "totalDownPayment": 145600.0, "yourDownPayment": 72800.0, "downPaymentToFund": 62800.0, "monthlyOa": 1380.0, "yearsOfOa": 3.792270531400966, "yearsToApply": 0.7922705314009661, "takeHome": 4800.0, "monthlySavings": 1600.0, "monthlySpending": 1600.0000000000002, "wedding": 0.0, "renovation": 60000.0, "bigTicket": 80000.0, "yearsOfSavings": 3.90625, "yearsForBigTicket": 0.90625, "yearsToKeys": 3.792270531400966, "savingsByKeys": 77811.59420289854, "shortfall": 2188.4057971014554, "fullyCovered": false, "extraDelay": 0.11397946859903385, "yearsToFullyReady": 0.90625, "ageAtApplication": 30.792270531400966, "recommendedAge": 30.90625, "label": "0 yrs 10 mths"}],
  [{"age": 36, "salary": 9500, "cpfBalance": 0, "cashSavings": 0, "location": "Khatib", "flatType": "4-room", "downPaymentSplit": "I pay 100%", "bsdMethod": "Tiered (IRAS)", "weddingCost": 70000, "weddingAngbao": 28000, "weddingSplit": "Custom %"}, {"oaRate": 0.21, "price": 400000, "bsd": 6600.0, "totalDownPayment": 106600.0, "yourDownPayment": 106600.0, "downPaymentToFund": 106600.0, "monthlyOa": 1680.0, "yearsOfOa": 5.287698412698413, "yearsToApply": 2.287698412698413, "takeHome": 7900.0, "monthlySavings": 2633.333333333333, "monthlySpending": 2633.3333333333335, "wedding": 25200.0, "renovation": 60000.0, "bigTicket": 105200.0, "yearsOfSavings": 3.3291139240506333, "yearsForBigTicket": 0.32911392405063333, "yearsToKeys": 5.287698412698413, "savingsByKeys": 167091.26984126982, "shortfall": 0, "fullyCovered": true, "extraDelay": 0, "yearsToFullyReady": 2.287698412698413, "ageAtApplication": 38.28769841269841, "recommendedAge": 38.28769841269841, "label": "2 yrs 4 mths"}],
  [{"age": 28, "salary": 4200, "cpfBalance": 2000, "cashSavings": 1000, "location": "Bidadari", "flatType": "4-room", "waitYears": 4, "weddingCost": 50000, "renovationSplit": "I pay 100%"}, {"oaRate": 0.23, "price": 540000, "bsd": 16200.0, "totalDownPayment": 151200.0, "yourDownPayment": 75600.0, "downPaymentToFund": 73600.0, "monthlyOa": 966.0, "yearsOfOa": 6.349206349206349, "yearsToApply": 2.349206349206349, "takeHome": 3360.0, "monthlySavings": 1120.0, "monthlySpending": 1120.0000000000002, "wedding": 25000.0, "renovation": 120000.0, "bigTicket": 165000.0, "yearsOfSavings": 12.202380952380953, "yearsForBigTicket": 8.202380952380953, "yearsToKeys": 6.349206349206349, "savingsByKeys": 86333.33333333333, "shortfall": 78666.66666666667, "fullyCovered": false, "extraDelay": 5.853174603174604, "yearsToFullyReady": 8.202380952380953, "ageAtApplication": 30.349206349206348, "recommendedAge": 36.20238095238095, "label": "2 yrs 5 mths"}],
  [{"age": 52, "salary": 12000, "cpfBalance": 90000, "cashSavings": 40000, "location": "one-north", "priceOverride": 1200000, "downPaymentSplit": "Custom %", "customShare": 0.7, "bsdMethod": "Tiered (IRAS)"}, {"oaRate": 0.15, "price": 1200000, "bsd": 32600.0, "totalDownPayment": 332600.0, "yourDownPayment": 232819.99999999997, "downPaymentToFund": 142819.99999999997, "monthlyOa": 1200.0, "yearsOfOa": 9.918055555555554, "yearsToApply": 6.918055555555554, "takeHome": 10400.0, "monthlySavings": 3466.6666666666665, "monthlySpending": 3466.666666666667, "wedding": 0.0, "renovation": 60000.0, "bigTicket": 80000.0, "yearsOfSavings": 0.9615384615384616, "yearsForBigTicket": 0, "yearsToKeys": 9.918055555555554, "savingsByKeys": 452591.11111111107, "shortfall": 0, "fullyCovered": true, "extraDelay": 0, "yearsToFullyReady": 6.918055555555554, "ageAtApplication": 58.918055555555554, "recommendedAge": 58.918055555555554, "label": "7 yrs 0 mths"}],
  [{"age": 27, "salary": 7000, "cpfBalance": 0, "cashSavings": 0, "location": "Woodlands", "flatType": "3-room"}, {"oaRate": 0.23, "price": 290000, "bsd": 8700.0, "totalDownPayment": 81200.0, "yourDownPayment": 40600.0, "downPaymentToFund": 40600.0, "monthlyOa": 1610.0, "yearsOfOa": 2.101449275362319, "yearsToApply": 0, "takeHome": 5600.0, "monthlySavings": 1866.6666666666665, "monthlySpending": 1866.666666666667, "wedding": 0.0, "renovation": 60000.0, "bigTicket": 80000.0, "yearsOfSavings": 3.5714285714285716, "yearsForBigTicket": 0.5714285714285716, "yearsToKeys": 3.0, "savingsByKeys": 67200.0, "shortfall": 12800.0, "fullyCovered": false, "extraDelay": 0.5714285714285716, "yearsToFullyReady": 0.5714285714285716, "ageAtApplication": 27.0, "recommendedAge": 27.571428571428573, "label": "0 yrs 0 mths"}],
  [{"age": 30, "salary": 0, "cpfBalance": 0, "cashSavings": 0}, {"oaRate": 0.23, "price": 520000, "bsd": 15600.0, "totalDownPayment": 145600.0, "yourDownPayment": 72800.0, "downPaymentToFund": 72800.0, "monthlyOa": 0.0, "yearsOfOa": 99, "yearsToApply": 96.0, "takeHome": 0.0, "monthlySavings": 0.0, "monthlySpending": 0.0, "wedding": 0.0, "renovation": 60000.0, "bigTicket": 80000.0, "yearsOfSavings": 99, "yearsForBigTicket": 96.0, "yearsToKeys": 99.0, "savingsByKeys": 0.0, "shortfall": 80000.0, "fullyCovered": false, "extraDelay": 0, "yearsToFullyReady": 96.0, "ageAtApplication": 126.0, "recommendedAge": 126.0, "label": "96 yrs 0 mths"}]
];
for (const [changes, { label, ...expected }] of CASES) {
  const plan = calculatePlan({ ...DEFAULT_INPUTS, ...changes });
  for (const [key, value] of Object.entries(expected)) {
    if (typeof value === 'number') assert.ok(Math.abs(plan[key] - value) < 1e-6, `${key}: ${plan[key]} should be ${value}`);
    else assert.equal(plan[key], value, key);
  }
  assert.equal(formatYears(plan.yearsToApply), label);
}

// Applying today: the CPF shortfall is exactly what the recommended wait accumulates
const today = calculatePlan({ ...DEFAULT_INPUTS, age: 30, salary: 6000, cpfBalance: 10000 });
assert.equal(today.oaByKeysToday, 10000 + 6000 * 0.23 * 36);
assert.ok(Math.abs(today.cpfShortfallToday - 13120) < 1e-6);
assert.ok(Math.abs(today.cpfShortfallToday / (today.monthlyOa * 12) - today.yearsToApply) < 1e-9);
assert.equal(today.cashAtApplicationToday, 3000); // half of 5% of $520k, less $10k OA
assert.equal(today.cashTopUpToday, today.cpfShortfallToday); // includes the $3,000, not on top of it

// Angbao beyond the wedding cost does not pay for anything else; savings share drives the plan
assert.equal(calculatePlan({ ...DEFAULT_INPUTS, weddingCost: 1000, weddingAngbao: 5000 }).wedding, 0);
const split = calculatePlan({ ...DEFAULT_INPUTS, age: 30, salary: 6000, savingsShare: 0.5, spendingShare: 0.3, investmentShare: 0.2 });
assert.deepEqual([split.monthlySavings, split.monthlySpending, split.monthlyInvestment], [2400, 1440, 960]);

// The extra check: Woodlands 3-room says "apply now" while the OA cannot yet pay the 5%
const now = calculatePlan({ ...DEFAULT_INPUTS, age: 27, salary: 7000, location: 'Woodlands', flatType: '3-room' });
assert.equal(now.yearsToApply, 0);
assert.equal(now.applicationShortfall, 7250);

const inputs = { ...DEFAULT_INPUTS, age: 30, salary: 6000, cpfBalance: 100 };
const timeline = projectTimeline(inputs, calculatePlan(inputs));
assert.equal(timeline.length, 13);
assert.deepEqual([timeline[12].age, timeline[12].oa], [42, 100 + 6000 * 0.23 * 144]);

// Every location is priced
assert.deepEqual(AREAS.filter(([, town]) => !PRICES.some((p) => p.town === town)), []);

// Untrusted data is contained
const bad = sanitizeInputs({ age: 'x', salary: -5, savingsShare: 7, location: '<script>', cpfBalance: null, extra: 1 });
assert.deepEqual([bad.age, bad.salary, bad.savingsShare, bad.location, bad.cpfBalance, 'extra' in bad], [null, 0, 1, 'Yishun', null, false]);
assert.equal(sanitizePlanner('nope'), null);

// Sync: the newer plan wins, and a device without the planner cannot erase it
const older = { inputs, updatedAt: 1 }, newer = { inputs, updatedAt: 2 };
assert.equal(mergeSnapshots({ planner: newer }, { planner: older }).planner, newer);
assert.equal(mergeSnapshots({ planner: older }, { planner: newer }).planner, newer);
assert.equal(mergeSnapshots({ planner: older }, {}).planner, older);
console.log('planner checks ok');
