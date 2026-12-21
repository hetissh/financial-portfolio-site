// Demonstrates how the discount rate changes a fictional five-year cash-flow model.
'use client';

import { useState } from 'react';

const cashFlows = [92, 106, 122, 138, 155];
const rates = [11, 12, 13];
const decimal = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function HomeModel() {
  const [rate, setRate] = useState(12);
  const [calculation, setCalculation] = useState({ rate: 12, count: 0 });
  const { rate: appliedRate, count } = calculation;
  const rows = cashFlows.map((cashFlow, index) => {
    const year = index + 1;
    const factor = (1 + appliedRate / 100) ** -year;
    return { year, cashFlow, factor, value: cashFlow * factor };
  });
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return (
    <section className="public-section" aria-label="Illustrative valuation model">
      <div className="public-frame model-frame">
        <figure className="model-figure">
          <div className="art-frame model-mat">
            <div className="model-stage">
              <div className="model-contents">
                <div className="model-window">
                  <div className="model-title">
                    <span className="window-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <h2>Discounted cash flow</h2>
                  </div>
                  <div className="model-rate">
                    <label htmlFor="model-rate">Discount rate</label>
                    <select
                      id="model-rate"
                      value={rate}
                      onChange={(event) => setRate(Number(event.target.value))}
                    >
                      {rates.map((option) => (
                        <option key={option} value={option}>
                          {option}%
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="model-formula">
                    <i aria-hidden="true">ƒx</i>
                    <code>=NPV({appliedRate}%, B2:B6)</code>
                  </div>
                  <div className="model-table-wrap">
                    <table className="model-table">
                      <caption className="sr-only">
                        Example cash flows and present values in ₹ crore
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Year</th>
                          <th scope="col">Free cash flow</th>
                          <th scope="col">Discount factor</th>
                          <th scope="col">Present value</th>
                        </tr>
                      </thead>
                      <tbody key={count} className={count ? 'model-recalculated' : undefined}>
                        {rows.map(({ year, cashFlow, factor, value }) => (
                          <tr key={year}>
                            <th scope="row">{year}</th>
                            <td>{decimal.format(cashFlow)}</td>
                            <td>{factor.toFixed(3)}</td>
                            <td>{decimal.format(value)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th scope="row" colSpan={3}>
                            Total present value
                          </th>
                          <td>{decimal.format(total)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
                <div className="model-actions">
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={() => setCalculation({ rate, count: count + 1 })}
                  >
                    Recalculate
                  </button>
                  <p>Illustrative figures in ₹ crore</p>
                  <span className="sr-only" role="status">
                    {count > 0 &&
                      `Calculated at ${appliedRate}%. Present value: ₹${decimal.format(total)} crore.`}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <figcaption>
            Behind the model: Jacques-Louis David, <cite>The Death of Socrates</cite> (1787),
            dithered to one bit.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
