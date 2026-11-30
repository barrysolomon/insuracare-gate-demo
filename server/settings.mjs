import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULTS = JSON.parse(fs.readFileSync(path.join(here, 'rating', 'defaults.json'), 'utf8'));
export const MISTAKES = ['none', 'rows-dont-sum', 'deductible-ignores-coverage', 'double-discount', 'monthly-div-10'];
const LEVELS = ['basic', 'standard', 'premium'];

const clone = (x) => JSON.parse(JSON.stringify(x));
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
// User-keyed maps: when the file has them, they replace the defaults wholesale.
const ATOMIC = [/^territory\.prefixes$/, /^coverage\.[^.]+\.deductibleAdjust$/, /^addOns$/];

function merge(base, over, p = '') {
  if (!isObj(base) || !isObj(over)) return over === undefined ? clone(base) : over;
  if (ATOMIC.some((re) => re.test(p))) return stripUnsafe(over);
  const out = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(over)])) {
    if (UNSAFE.has(k)) continue;
    const q = p ? `${p}.${k}` : k;
    out[k] = k in over ? (isObj(base[k]) ? merge(base[k], over[k], q) : over[k]) : clone(base[k]);
  }
  return out;
}

function stripUnsafe(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) if (!UNSAFE.has(k)) out[k] = v;
  return out;
}

export function defaultSettings() { return clone(DEFAULTS); }

export function loadSettings(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!isObj(raw)) return defaultSettings();
    const merged = merge(DEFAULTS, raw);
    if (validateSettings(merged).errors.length) {
      console.warn('settings file invalid, using defaults');
      return defaultSettings();
    }
    return merged;
  } catch {
    return defaultSettings();
  }
}

export function validateSettings(s) {
  const errors = [];
  const warnings = [];
  const err = (field, message) => errors.push({ field, message });
  const warn = (field, message) => warnings.push({ field, message });
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const money = (field, v, what = 'Negative amount') => {
    if (!num(v)) return err(field, 'Must be a number');
    if (v < 0) warn(field, what);
  };
  const pct = (field, v) => {
    if (!num(v)) return err(field, 'Must be a number');
    if (v > 100) warn(field, 'Percent is over 100');
    if (v < -100) warn(field, 'Percent is below -100');
  };
  const factor = (field, v) => {
    if (!num(v)) return err(field, 'Must be a number');
    if (v < 0.2 || v > 5) warn(field, 'Factor outside 0.2 to 5');
  };

  if (!isObj(s)) return { errors: [{ field: 'settings', message: 'Must be an object' }], warnings };
  if (!isObj(s.coverage)) err('coverage', 'Missing');
  else for (const lv of LEVELS) {
    const c = s.coverage[lv];
    const p = `coverage.${lv}`;
    if (!isObj(c)) { err(p, 'Missing coverage level'); continue; }
    money(`${p}.baseAnnual`, c.baseAnnual);
    money(`${p}.liabilityLimit`, c.liabilityLimit);
    if (!Array.isArray(c.deductibleOptions)) err(`${p}.deductibleOptions`, 'Must be a list');
    else c.deductibleOptions.forEach((d, i) => money(`${p}.deductibleOptions[${i}]`, d));
    money(`${p}.defaultDeductible`, c.defaultDeductible);
    if (Array.isArray(c.deductibleOptions) && num(c.defaultDeductible) && !c.deductibleOptions.includes(c.defaultDeductible)) {
      warn(`${p}.defaultDeductible`, 'Default deductible is not one of the options');
    }
    if (!isObj(c.deductibleAdjust)) err(`${p}.deductibleAdjust`, 'Must be an object');
    else for (const [k, v] of Object.entries(c.deductibleAdjust)) {
      if (!/^\d{1,7}$/.test(k)) { err(`${p}.deductibleAdjust`, `Bad deductible key ${JSON.stringify(k.slice(0, 20))}: digits only`); continue; }
      pct(`${p}.deductibleAdjust.${k}`, v);
    }
  }
  for (const key of ['ageBands', 'vehicleAgeBands']) {
    if (!Array.isArray(s[key])) { err(key, 'Must be a list'); continue; }
    s[key].forEach((b, i) => {
      if (!isObj(b)) return err(`${key}[${i}]`, 'Must be an object');
      if (!num(b.maxAge)) err(`${key}[${i}].maxAge`, 'Must be a number');
      else if (b.maxAge < 0) warn(`${key}[${i}].maxAge`, 'Negative age');
      factor(`${key}[${i}].factor`, b.factor);
    });
  }
  if (!isObj(s.territory)) err('territory', 'Missing');
  else {
    factor('territory.default', s.territory.default);
    if (!isObj(s.territory.prefixes)) err('territory.prefixes', 'Must be an object');
    else for (const [k, v] of Object.entries(s.territory.prefixes)) {
      if (!/^\d{1,5}$/.test(k)) { err('territory.prefixes', `Bad ZIP prefix ${JSON.stringify(k.slice(0, 20))}: 1 to 5 digits`); continue; }
      factor(`territory.prefixes.${k}`, v);
    }
  }
  if (!isObj(s.addOns)) err('addOns', 'Missing');
  else for (const [k, a] of Object.entries(s.addOns)) {
    if (UNSAFE.has(k) || !/^[A-Za-z0-9_-]{1,32}$/.test(k)) { err('addOns', `Bad add-on key ${JSON.stringify(k.slice(0, 20))}: letters, digits, - and _ only`); continue; }
    const p = `addOns.${k}`;
    if (!isObj(a)) { err(p, 'Must be an object'); continue; }
    if (a.annual === undefined && a.percentOfBase === undefined) err(p, 'Needs annual or percentOfBase');
    if (a.annual !== undefined) money(`${p}.annual`, a.annual);
    if (a.percentOfBase !== undefined) pct(`${p}.percentOfBase`, a.percentOfBase);
    if (!Array.isArray(a.coverages)) err(`${p}.coverages`, 'Must be a list');
  }
  pct('paperlessDiscountPct', s.paperlessDiscountPct);
  money('fees', s.fees);
  if (!isObj(s.referral)) err('referral', 'Missing');
  else { money('referral.minAge', s.referral.minAge, 'Negative age'); money('referral.maxVehicleAge', s.referral.maxVehicleAge, 'Negative vehicle age'); }
  if (!isObj(s.decline)) err('decline', 'Missing');
  else money('decline.minAge', s.decline.minAge, 'Negative age');
  if (!isObj(s.defaults)) err('defaults', 'Missing');
  else {
    if (!LEVELS.includes(s.defaults.coverage)) err('defaults.coverage', 'Unknown coverage level');
    money('defaults.age', s.defaults.age, 'Negative age');
    money('defaults.vehicleAge', s.defaults.vehicleAge, 'Negative vehicle age');
    if (typeof s.defaults.zip !== 'string') err('defaults.zip', 'Must be text');
    if (typeof s.defaults.paperless !== 'boolean') err('defaults.paperless', 'Must be true or false');
  }
  if (!MISTAKES.includes(s.underwritingMistake)) err('underwritingMistake', `Must be one of ${MISTAKES.join(', ')}`);
  if (typeof s.exposeMistake !== 'boolean') err('exposeMistake', 'Must be true or false');
  if (!num(s.rulesVersion) && s.rulesVersion !== undefined) err('rulesVersion', 'Must be a number');
  return { errors, warnings };
}

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function saveSettings(file, next) {
  const { errors, warnings } = validateSettings(next);
  if (errors.length) throw { status: 400, errors };
  const current = loadSettings(file);
  const settings = { ...stripUnsafe(clone(next)), rulesVersion: (current.rulesVersion || 0) + 1 };
  write(file, settings);
  return { settings, warnings };
}

export function resetSettings(file) {
  const current = loadSettings(file);
  const saved = { ...defaultSettings(), rulesVersion: (current.rulesVersion || 0) + 1 };
  write(file, saved);
  return saved;
}
