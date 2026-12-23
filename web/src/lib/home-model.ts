// Computes the fixed, illustrative discounted-cash-flow model shown on the home page.

/** Example free cash flows in ₹ crore for years 1 to 5. Fixed site copy, not profile data. */
export const modelCashFlows = [92, 106, 122, 138, 155] as const;
/** The slider's range on the DCF window, in percent. */
export const modelRateRange = { min: 10, max: 14, step: 0.5 } as const;
export const baseModelRate = 12;

/** "12%" or "12.5%": halves keep their decimal, whole rates drop it. */
export const formatRate = (rate: number) => `${Number.isInteger(rate) ? rate : rate.toFixed(1)}%`;

const oneDecimal = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const formatCrore = (value: number) => oneDecimal.format(value);

/**
 * Discounts each year's cash flow at `rate` percent, as Excel's NPV() does: year n is divided
 * by (1 + rate)^n. Factors are kept exact; only the display rounds them to three places.
 */
export function discountRows(rate: number) {
  return modelCashFlows.map((cashFlow, index) => {
    const year = index + 1;
    const factor = (1 + rate / 100) ** -year;
    return { year, cashFlow, factor, value: cashFlow * factor };
  });
}

export function presentValue(rate: number) {
  return discountRows(rate).reduce((sum, row) => sum + row.value, 0);
}

/** The year-on-year growth band of the example cash flows, in whole percent, e.g. "12 to 15%". */
export function growthRange() {
  const rates = modelCashFlows
    .slice(1)
    .map((cashFlow, index) => (cashFlow / modelCashFlows[index] - 1) * 100);
  const low = Math.round(Math.min(...rates));
  const high = Math.round(Math.max(...rates));
  return low === high ? `${low}%` : `${low} to ${high}%`;
}

/**
 * Formats a change from the base value with an explicit sign. The typographic minus (U+2212)
 * reads correctly to screen readers and lines up with the plus in tabular figures; a value that
 * rounds to zero shows no sign.
 */
export function formatChange(value: number, base: number) {
  const percent = Math.round(((value - base) / base) * 1000) / 10;
  if (percent === 0) return '0.0%';
  return `${percent > 0 ? '+' : '\u2212'}${Math.abs(percent).toFixed(1)}%`;
}

/** Present value one point below, at and one point above `baseRate`, with each change from it. */
export function sensitivity(baseRate: number) {
  const base = presentValue(baseRate);
  return [baseRate - 1, baseRate, baseRate + 1].map((rate) => {
    const value = presentValue(rate);
    return { rate, value, change: formatChange(value, base) };
  });
}
