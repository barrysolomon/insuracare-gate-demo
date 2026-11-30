import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings } from '../settings.mjs';
import { normalizeQuote } from './validate.mjs';
import { rateQuote } from './rate.mjs';

const today = new Date('2026-10-27T12:00:00Z');
const rng = () => 0.41487;
const CUSTOMER = { coverage: 'premium', deductible: 500, paperless: true, zip: '10001', dob: '1990-05-05', vehicleYear: 2020 };
const run = (mistake, extra = {}) => {
  const s = { ...defaultSettings(), underwritingMistake: mistake, ...extra };
  const n = normalizeQuote(CUSTOMER, s, today);
  assert.ok(n.quote, JSON.stringify(n.errors));
  return rateQuote(n.quote, s, { rng, today });
};
const sum = (r) => Math.round(r.rows.reduce((a, x) => a + Math.round(x.amount * 100), 0)) / 100;

test('control: rows sum to annual', () => {
  const c = run('none');
  assert.equal(sum(c), c.annualPremium);
});

test('rows-dont-sum: annual unchanged, rows do not add up', () => {
  const c = run('none');
  const r = run('rows-dont-sum');
  assert.equal(r.annualPremium, c.annualPremium);
  assert.equal(r.monthlyPremium, c.monthlyPremium);
  assert.notEqual(sum(r), r.annualPremium);
});

test('deductible-ignores-coverage: premium gets basic default deductible', () => {
  const s = defaultSettings();
  const r = run('deductible-ignores-coverage');
  assert.equal(r.deductible, s.coverage.basic.defaultDeductible);
  const c = run('none');
  assert.notEqual(c.deductible, r.deductible);
  assert.notEqual(r.deductibleCredit, c.deductibleCredit);
  assert.notEqual(r.annualPremium, c.annualPremium);
});

test('double-discount: paperless discount doubled, rows still sum', () => {
  const c = run('none');
  const r = run('double-discount');
  assert.ok(c.paperlessDiscount < 0);
  assert.equal(r.paperlessDiscount, Math.round(2 * c.paperlessDiscount * 100) / 100);
  assert.equal(sum(r), r.annualPremium);
  assert.ok(r.annualPremium < c.annualPremium);
});

test('monthly-div-10: monthly = annual / 10', () => {
  const r = run('monthly-div-10');
  assert.equal(r.monthlyPremium, Math.round(r.annualPremium * 10) / 100);
  assert.equal(r.annualPremium, run('none').annualPremium);
  assert.equal(r.totalDueToday, Math.round((r.monthlyPremium + r.fees) * 100) / 100);
});

test('mistake is reported, absent when exposeMistake is false', () => {
  assert.equal(run('monthly-div-10').underwritingMistake, 'monthly-div-10');
  assert.equal('underwritingMistake' in run('monthly-div-10', { exposeMistake: false }), false);
});

const unit = (s) => {
  s.territory = { default: 1, prefixes: {} };
  return s;
};
const flat = (s) => {
  unit(s);
  s.ageBands = s.ageBands.map((b) => ({ ...b, factor: 1 }));
  s.vehicleAgeBands = s.vehicleAgeBands.map((b) => ({ ...b, factor: 1 }));
  return s;
};
const runWith = (mistake, mutate, customer = CUSTOMER) => {
  const s = mutate({ ...defaultSettings(), underwritingMistake: mistake });
  const n = normalizeQuote(customer, s, today);
  assert.ok(n.quote, JSON.stringify(n.errors));
  return rateQuote(n.quote, s, { rng, today });
};

test('rows-dont-sum survives territory factor 1', () => {
  const c = runWith('none', unit);
  const r = runWith('rows-dont-sum', unit);
  assert.equal(r.annualPremium, c.annualPremium);
  assert.notEqual(sum(r), r.annualPremium);
});

test('rows-dont-sum survives all factors 1', () => {
  const c = runWith('none', flat);
  const r = runWith('rows-dont-sum', flat);
  assert.equal(r.annualPremium, c.annualPremium);
  assert.notEqual(sum(r), r.annualPremium);
});

test('rows-dont-sum survives all factors 1 and every other row zero', () => {
  const cust = { ...CUSTOMER, deductible: 250, paperless: false };
  const c = runWith('none', flat, cust);
  const r = runWith('rows-dont-sum', flat, cust);
  assert.equal(r.annualPremium, c.annualPremium);
  assert.notEqual(sum(r), r.annualPremium);
});
