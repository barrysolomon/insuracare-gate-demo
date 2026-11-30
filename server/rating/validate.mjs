// Quote input validation + defaulting. normalizeQuote never throws; it returns { quote } or { errors }.
const COVERAGES = ['basic', 'standard', 'premium'];

function parseDob(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  const s = String(v).trim();
  let y, m, d;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (mt) [, y, m, d] = mt;
  else if ((mt = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) [, m, d, y] = mt;
  else return null;
  y = +y; m = +m; d = +d;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

function ageOn(dob, today) {
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const before = today.getUTCMonth() < dob.getUTCMonth() ||
    (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate());
  return before ? age - 1 : age;
}

const missing = (v) => v === undefined || v === null || v === '';

function toBool(v) {
  if (typeof v === 'boolean') return v;
  const s = String(v).trim().toLowerCase();
  if (['true', 'yes', 'on', '1'].includes(s)) return true;
  if (['false', 'no', 'off', '0'].includes(s)) return false;
  return null;
}

// Plain decimal strings and real numbers only: no arrays, hex, or exponents.
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

function toInt(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null;
  const s = String(v).trim();
  return /^-?\d+$/.test(s) ? Number(s) : null;
}

export function normalizeQuote(input, settings, today = new Date()) {
  const inp = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  const def = settings.defaults;
  // Trimmed like apps/web/quote-engine.js put(), so the page and the API hash the same quote.
  const str = (k) => (missing(inp[k]) ? '' : String(inp[k]).trim());
  const todayY = today.getUTCFullYear();

  let age = def.age;
  if (!missing(inp.dob)) {
    const dob = parseDob(inp.dob);
    if (!dob) err('dob', 'Date of birth is not a valid date (use YYYY-MM-DD or MM/DD/YYYY)');
    else if (dob > today) err('dob', 'Date of birth is in the future');
    else age = ageOn(dob, today);
  }

  let coverage = def.coverage;
  let coverageOk = true;
  if (!missing(inp.coverage)) {
    const c = String(inp.coverage).trim().toLowerCase();
    if (!COVERAGES.includes(c) || !settings.coverage[c]) { err('coverage', `Unknown coverage "${inp.coverage}"`); coverageOk = false; }
    else coverage = c;
  }

  let vehicleYear = todayY - def.vehicleAge;
  if (!missing(inp.vehicleYear)) {
    const y = toInt(inp.vehicleYear);
    if (y === null || y < 1900) err('vehicleYear', 'Vehicle year is not a valid year');
    else if (y > todayY + 1) err('vehicleYear', 'Vehicle year is in the future');
    else vehicleYear = y;
  }

  let zip = def.zip;
  if (!missing(inp.zip)) {
    let z = typeof inp.zip === 'number' && Number.isInteger(inp.zip) && inp.zip >= 0 && inp.zip <= 99999
      ? String(inp.zip).padStart(5, '0')
      : String(inp.zip).trim();
    if (!/^\d{5}(-\d{4})?$/.test(z)) err('zip', 'ZIP must be 5 digits (or ZIP+4)');
    else zip = z.slice(0, 5);
  }

  let paperless = def.paperless;
  if (!missing(inp.paperless)) {
    const b = toBool(inp.paperless);
    if (b === null) err('paperless', 'Paperless must be true or false');
    else paperless = b;
  }

  const cfg = coverageOk ? settings.coverage[coverage] : null;
  let deductible = cfg ? cfg.defaultDeductible : undefined;
  if (!missing(inp.deductible) && coverageOk) {
    const n = toNum(inp.deductible);
    if (n === null || !cfg || !cfg.deductibleOptions.includes(n)) {
      err('deductible', `Deductible must be one of ${cfg ? cfg.deductibleOptions.join(', ') : 'the coverage options'}`);
    } else deductible = n;
  }

  let addOns = [];
  if (!missing(inp.addOns)) {
    if (!Array.isArray(inp.addOns)) err('addOns', 'addOns must be an array of add-on keys');
    else {
      for (const k of inp.addOns) {
        const a = Object.hasOwn(settings.addOns, k) ? settings.addOns[k] : null;
        if (!a) err('addOns', `Unknown add-on "${k}"`);
        else if (coverageOk && !a.coverages.includes(coverage)) err('addOns', `Add-on "${k}" is not available with ${coverage} coverage`);
        else if (!addOns.includes(k)) addOns.push(k);
      }
    }
  }

  if (errors.length) return { errors };
  return {
    quote: {
      firstName: str('firstName'), lastName: str('lastName'), email: str('email'),
      age, zip, vehicleYear, vehicleMake: str('vehicleMake'), vin: str('vin'),
      coverage, paperless, deductible, addOns,
    },
  };
}
