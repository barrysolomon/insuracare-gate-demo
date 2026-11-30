// Pricing. rateQuote is written as named steps so Task 4 can perturb each one:
//   [rows] [deductible] [discount] [monthly]
// Finiteness is checked AFTER the arithmetic: n*100 can overflow for large finite n.
// Above 2^52 every double is already a whole number, so rounding is a no-op there.
const cents = (n) => {
  if (!Number.isFinite(n)) return 0;
  const r = Math.abs(n) >= 2 ** 52 ? n : Math.round(n * 100) / 100;
  return Number.isFinite(r) ? r : 0;
};
const fin = (n, d = 0) => (Number.isFinite(n) ? n : d);

function band(bands, value) {
  for (const b of bands) if (value <= b.maxAge) return fin(b.factor, 1);
  return fin(bands[bands.length - 1]?.factor, 1);
}

function territoryFactor(t, zip) {
  let best = '';
  for (const p of Object.keys(t.prefixes)) if (zip.startsWith(p) && p.length > best.length) best = p;
  return fin(best ? t.prefixes[best] : t.default, 1);
}

// FNV-1a over the canonical JSON of the normalized quote: the same customer always gets the
// same IC-##### on the page and through the API.
function stableDigits(quote) {
  const canon = JSON.stringify(Object.fromEntries(Object.entries(quote).sort(([a], [b]) => (a < b ? -1 : 1))));
  let h = 0x811c9dc5;
  for (let i = 0; i < canon.length; i++) h = Math.imul(h ^ canon.charCodeAt(i), 0x01000193) >>> 0;
  return String(h % 100000).padStart(5, '0');
}

export function rateQuote(quote, settings, { today = new Date() } = {}) {
  const mistake = settings.underwritingMistake;
  const cfg = settings.coverage[quote.coverage];
  const vehicleAge = today.getUTCFullYear() - quote.vehicleYear;
  const base = fin(cfg.baseAnnual);
  const ageFactor = band(settings.ageBands, quote.age);
  const terrFactor = territoryFactor(settings.territory, quote.zip);
  const vehicleFactor = band(settings.vehicleAgeBands, vehicleAge);

  const rows = [];
  // [rows] base row = base x all factors
  const baseRow = cents(base * ageFactor * terrFactor * vehicleFactor);
  rows.push({ label: `Base rate (${quote.coverage}) × factors`, amount: baseRow });

  // [deductible]
  // deductible-ignores-coverage: every coverage gets basic's default deductible and its credit
  const dedAmount = mistake === 'deductible-ignores-coverage' ? settings.coverage.basic.defaultDeductible : quote.deductible;
  const adj = fin((mistake === 'deductible-ignores-coverage' ? settings.coverage.basic : cfg).deductibleAdjust?.[String(dedAmount)], 0);
  const deductibleCredit = cents((base * adj) / 100);
  rows.push({ label: `Deductible ($${dedAmount})`, amount: deductibleCredit });

  const addOnAmounts = {};
  let addOnsTotal = 0;
  for (const k of quote.addOns) {
    const a = settings.addOns[k];
    const amt = cents(a.annual !== undefined ? fin(a.annual) : (base * fin(a.percentOfBase)) / 100);
    addOnAmounts[k] = amt;
    addOnsTotal += amt;
    rows.push({ label: a.label || k, amount: amt });
  }
  addOnsTotal = cents(addOnsTotal);

  // [discount]
  let paperlessDiscount = 0;
  if (quote.paperless) {
    paperlessDiscount = cents(-((baseRow + deductibleCredit + addOnsTotal) * fin(settings.paperlessDiscountPct)) / 100);
    if (mistake === 'double-discount') paperlessDiscount = cents(paperlessDiscount * 2);
    rows.push({ label: 'Paperless discount', amount: paperlessDiscount });
  }

  const annualPremium = cents(rows.reduce((s, r) => s + r.amount, 0));
  if (mistake === 'rows-dont-sum') {
    // annualPremium above already counts everything; now hide one effect from the shown rows.
    // 1) leave the first of territory/age/vehicle whose factor is not 1 out of the base row;
    // 2) else drop a non-zero non-base row (deductible credit, add-on, discount);
    // 3) else shrink the base row by a fixed visible $10. Each step changes the sum.
    const factors = [terrFactor, ageFactor, vehicleFactor];
    const skip = factors.findIndex((f) => f !== 1);
    const shown = skip < 0 ? baseRow : cents(base * factors.reduce((p, f, i) => (i === skip ? p : p * f), 1));
    if (shown !== baseRow) rows[0].amount = shown;
    else {
      const i = rows.findIndex((r, j) => j > 0 && r.amount !== 0);
      if (i > 0) rows.splice(i, 1);
      else rows[0].amount = cents(baseRow - 10);
    }
  }
  // [monthly]
  const monthlyPremium = cents(annualPremium / (mistake === 'monthly-div-10' ? 10 : 12));
  const fees = cents(fin(settings.fees));
  const totalDueToday = cents(monthlyPremium + fees);

  let status = 'approved';
  let statusReason = null;
  if (quote.age < settings.decline.minAge) {
    status = 'declined';
    statusReason = `Driver under ${settings.decline.minAge} cannot be insured`;
  } else if (quote.age < settings.referral.minAge) {
    status = 'referred';
    statusReason = `Driver under ${settings.referral.minAge} needs underwriter review`;
  } else if (vehicleAge > settings.referral.maxVehicleAge) {
    status = 'referred';
    statusReason = `Vehicle older than ${settings.referral.maxVehicleAge} years needs underwriter review`;
  }

  const digits = stableDigits(quote);
  const result = {
    quoteId: `IC-${digits}`,
    status, statusReason,
    coverage: quote.coverage,
    deductible: dedAmount,
    liabilityLimit: cfg.liabilityLimit,
    basePremium: cents(base),
    ageFactor, territoryFactor: terrFactor, vehicleFactor,
    deductibleCredit, paperlessDiscount, addOnsTotal,
  };
  for (const k of quote.addOns) result[`addOn_${k}`] = addOnAmounts[k];
  Object.assign(result, {
    annualPremium, monthlyPremium, fees, totalDueToday,
    rulesVersion: settings.rulesVersion,
  });
  if (settings.exposeMistake) result.underwritingMistake = settings.underwritingMistake;
  result.rows = rows;
  return result;
}
