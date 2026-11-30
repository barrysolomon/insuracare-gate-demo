import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings } from '../settings.mjs';
import { normalizeQuote } from './validate.mjs';
import { rateQuote } from './rate.mjs';

const today = new Date('2026-10-27T12:00:00Z');
const S = () => defaultSettings();
const rng = () => 0.41487;
const price = (input, opts = {}, s = S()) => {
  const n = normalizeQuote(input, s, today);
  assert.ok(n.quote, JSON.stringify(n.errors));
  return rateQuote(n.quote, s, { rng, today, ...opts });
};
const sum = (r) => Math.round(r.rows.reduce((a, x) => a + Math.round(x.amount * 100), 0)) / 100;

test('empty payload prices on defaults', () => {
  const r = price({});
  assert.equal(r.status, 'approved');
  assert.equal(r.coverage, 'standard');
  assert.equal(r.deductible, 500);
  for (const [k, v] of Object.entries(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
  assert.equal(r.annualPremium, 1320);
  assert.equal(r.monthlyPremium, 110);
});

test('accepts ISO and MM/DD/YYYY dob', () => {
  assert.equal(price({ dob: '1987-03-14' }).ageFactor, price({ dob: '03/14/1987' }).ageFactor);
});

test('coerces numeric and boolean strings', () => {
  const a = price({ vehicleYear: '2019', paperless: 'true' });
  const b = price({ vehicleYear: 2019, paperless: true });
  assert.equal(a.annualPremium, b.annualPremium);
  assert.ok(a.paperlessDiscount < 0);
});

test('validation errors', () => {
  const cases = [
    [{ dob: '2030-01-01' }, 'dob'], [{ dob: 'not a date' }, 'dob'], [{ coverage: 'gold' }, 'coverage'],
    [{ vehicleYear: 2031 }, 'vehicleYear'], [{ zip: 'ABCDE' }, 'zip'], [{ deductible: 777 }, 'deductible'],
    [{ addOns: ['nope'] }, 'addOns'], [{ addOns: ['gap'], coverage: 'standard' }, 'addOns'],
  ];
  for (const [input, field] of cases) {
    const n = normalizeQuote(input, S(), today);
    assert.ok(n.errors, JSON.stringify(input));
    assert.ok(n.errors.some((e) => e.field === field), JSON.stringify(input));
  }
});

test('invalid coverage yields one error, no dependent noise', () => {
  const n = normalizeQuote({ coverage: 'gold', addOns: ['gap'], deductible: 500 }, S(), today);
  assert.equal(n.errors.length, 1);
  assert.equal(n.errors[0].field, 'coverage');
});

test('zip accepts ZIP+4 and numeric zip', () => {
  assert.equal(normalizeQuote({ zip: '02134-5678' }, S(), today).quote.zip, '02134');
  assert.equal(normalizeQuote({ zip: 2134 }, S(), today).quote.zip, '02134');
  assert.ok(normalizeQuote({ zip: 123456 }, S(), today).errors);
  assert.ok(normalizeQuote({ zip: 21.5 }, S(), today).errors);
});

test('numeric coercion is strict', () => {
  assert.equal(normalizeQuote({ deductible: '500' }, S(), today).quote.deductible, 500);
  assert.equal(normalizeQuote({ deductible: '500.0' }, S(), today).quote.deductible, 500);
  for (const d of [[500], '5e2', '0x1f4', '', {}, true]) {
    if (d === '') continue; // empty means "use default"
    const n = normalizeQuote({ deductible: d }, S(), today);
    assert.ok(n.errors?.some((e) => e.field === 'deductible'), JSON.stringify(d));
  }
});

test('collects all errors at once', () => {
  const n = normalizeQuote({ zip: 'ABCDE', coverage: 'gold' }, S(), today);
  assert.equal(n.errors.length, 2);
});

test('rows sum to annualPremium', () => {
  const r = price({ dob: '1990-05-05', paperless: true, coverage: 'premium', addOns: ['gap', 'rental'], zip: '10001' }, {});
  assert.equal(sum(r), r.annualPremium);
});

test('monthly is annual / 12 and totalDueToday = monthly + fees', () => {
  const r = price({ dob: '1990-05-05', zip: '90210' });
  assert.equal(r.monthlyPremium, Math.round((r.annualPremium / 12) * 100) / 100);
  assert.equal(r.totalDueToday, Math.round((r.monthlyPremium + r.fees) * 100) / 100);
});

test('higher deductible is cheaper', () => {
  const p = (d) => price({ deductible: d }).annualPremium;
  assert.ok(p(1000) < p(500) && p(500) < p(250));
});

test('add-ons price and flatten', () => {
  const r = price({ addOns: ['rental', 'roadside'] });
  assert.equal(r.addOn_rental, 60);
  assert.equal(r.addOn_roadside, 36);
  assert.equal(r.addOnsTotal, 96);
  assert.ok(!('addOn_gap' in r));
});

test('paperless discount applies once', () => {
  const r = price({ paperless: true });
  assert.equal(r.rows.filter((x) => /Paperless/.test(x.label)).length, 1);
  assert.equal(r.paperlessDiscount, -66);
});

test('young driver is referred, very young declined, old vehicle referred', () => {
  const young = price({ dob: '2007-01-01' });
  assert.equal(young.status, 'referred');
  const tiny = price({ dob: '2010-01-01' });
  assert.equal(tiny.status, 'declined');
  const old = price({ vehicleYear: 1990 });
  assert.equal(old.status, 'referred');
  for (const r of [young, tiny, old]) {
    assert.ok(r.statusReason);
    assert.ok(r.rows.length > 0 && r.annualPremium > 0);
  }
});

test('top-level values are scalars', () => {
  const r = price({ addOns: ['rental'], paperless: true });
  for (const [k, v] of Object.entries(r)) {
    if (k === 'rows') continue;
    assert.ok(v === null || ['string', 'number', 'boolean'].includes(typeof v), k);
  }
});

test('extreme settings still produce finite numbers', () => {
  const s = structuredClone(S());
  s.coverage.standard.baseAnnual = 1e9;
  s.ageBands = [{ maxAge: 120, factor: 1000 }];
  s.paperlessDiscountPct = 500;
  s.fees = 1e7;
  s.territory.default = 0;
  const r = price({ paperless: true, addOns: ['rideshare'] }, {}, s);
  for (const [k, v] of Object.entries(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
  for (const row of r.rows) assert.ok(Number.isFinite(row.amount));
});

const allFinite = (r) => {
  for (const [k, v] of Object.entries(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
  for (const row of r.rows) assert.ok(Number.isFinite(row.amount), row.label);
};

test('1e308 settings stay finite', () => {
  const s = structuredClone(S());
  s.coverage.standard.baseAnnual = 1e308;
  s.ageBands = [{ maxAge: 120, factor: 5 }];
  s.paperlessDiscountPct = 100;
  s.fees = 1e308;
  allFinite(price({ paperless: true, addOns: ['rideshare', 'rental'] }, {}, s));
  allFinite(price({}, {}, s));
});

test('implausible Task 2 settings stay finite', () => {
  const s = structuredClone(S());
  s.coverage.standard.deductibleOptions = [-500, 500];
  s.paperlessDiscountPct = 150;
  s.ageBands = [{ maxAge: 120, factor: 9 }];
  allFinite(price({ paperless: true, addOns: ['rental'] }, {}, s));
});

test('quoteId format', () => {
  assert.match(price({}).quoteId, /^IC-\d{5}$/);
});

test('same input gives the same quoteId, whatever rng says', () => {
  const a = price({ firstName: 'Dana', zip: '30301' }, { rng: () => 0.1 });
  const b = price({ firstName: 'Dana', zip: '30301' }, { rng: () => 0.9 });
  assert.match(a.quoteId, /^IC-\d{5}$/);
  assert.equal(a.quoteId, b.quoteId);
});

test('different inputs give different quoteIds', () => {
  const a = price({ firstName: 'Dana', zip: '30301' });
  const b = price({ firstName: 'Dana', zip: '80301' });
  assert.notEqual(a.quoteId, b.quoteId);
});

test('no market adjustment row, ever', () => {
  const r = price({}, { site: true });
  assert.ok(!r.rows.some((x) => x.label === 'Market adjustment'));
  assert.equal(sum(r), r.annualPremium);
});

// The page's apps/web/quote-engine.js trims every field before POSTing; the API must too, or
// "Ana " on the page and through the API hash to different quoteIds.
test('text fields are trimmed, so padded input gives the same quoteId', () => {
  const clean = { firstName: 'Ana', lastName: 'Lopez', email: 'ana@example.com', vehicleMake: 'Toyota', vin: '1HGCM82633A004352' };
  const padded = { firstName: 'Ana ', lastName: ' Lopez', email: ' ana@example.com ', vehicleMake: 'Toyota\t', vin: ' 1HGCM82633A004352' };
  const n = normalizeQuote(padded, S(), today);
  assert.equal(n.quote.firstName, 'Ana');
  assert.equal(n.quote.lastName, 'Lopez');
  assert.equal(n.quote.email, 'ana@example.com');
  assert.equal(n.quote.vehicleMake, 'Toyota');
  assert.equal(n.quote.vin, '1HGCM82633A004352');
  assert.equal(price(padded).quoteId, price(clean).quoteId);
});
