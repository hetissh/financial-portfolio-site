// Shows a fictional five-year DCF workbook with DCF, Inputs and Sensitivity sheets.
'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  discountRows,
  formatCrore,
  growthRange,
  isModelRate,
  modelCashFlows,
  modelRates,
  presentValue,
  sensitivity,
  baseModelRate,
  type ModelRate,
} from '@/lib/home-model';

const sheets = [
  { id: 'dcf', label: 'DCF', rows: modelCashFlows.length + 2 },
  { id: 'inputs', label: 'Inputs', rows: 5 },
  { id: 'sensitivity', label: 'Sensitivity', rows: 3 },
] as const;
type SheetId = (typeof sheets)[number]['id'];

// The design steps one row in every 140 ms, header and total included.
const revealStep = 140;
const fileStem = 'discounted-cash-flow';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function formula(sheet: SheetId, rate: ModelRate) {
  if (sheet === 'inputs') return '=Inputs!B2';
  if (sheet === 'sensitivity') return '=NPV(Inputs!B2+1%, DCF!B2:B6)';
  return `=NPV(${rate}%, B2:B6)`;
}

export function HomeModel() {
  const [sheet, setSheet] = useState<SheetId>('dcf');
  const [rate, setRate] = useState<ModelRate>(baseModelRate);
  // Rows at or past `shown` are dimmed. Server and no-script renders show every row.
  const [shown, setShown] = useState(Number.POSITIVE_INFINITY);
  const [announcement, setAnnouncement] = useState('');
  // Holds either the reveal interval or the reduced-motion timeout; browsers share one id
  // pool for both, so clearInterval cancels either.
  const timer = useRef<number | undefined>(undefined);
  const section = useRef<HTMLElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  // Set once the visitor changes sheet, rate or presses Recalculate, so the silent
  // scroll-in reveal never replaces their request or clears its announcement.
  const touched = useRef(false);
  const rowCount = sheets.find((item) => item.id === sheet)!.rows;

  /**
   * Replays the row-by-row reveal of the visible sheet. Only an explicit request (Recalculate
   * or a new rate) is announced; the one-off reveal when the model scrolls into view is silent.
   */
  function recalculate(nextRate: ModelRate, rows: number, announce: boolean) {
    if (announce) touched.current = true;
    window.clearInterval(timer.current);
    setAnnouncement('');
    const message = `Calculated at ${nextRate}%. Present value ₹${formatCrore(presentValue(nextRate))} crore.`;
    if (reducedMotion()) {
      setShown(Number.POSITIVE_INFINITY);
      // A fresh tick lets the cleared live region announce a repeated message again.
      if (announce) timer.current = window.setTimeout(() => setAnnouncement(message), 50);
      return;
    }
    let step = 0;
    setShown(0);
    timer.current = window.setInterval(() => {
      step += 1;
      setShown(step);
      if (step >= rows) {
        window.clearInterval(timer.current);
        if (announce) setAnnouncement(message);
      }
    }, revealStep);
  }

  useEffect(() => {
    const element = section.current;
    let observer: IntersectionObserver | undefined;
    // The model sits below the fold, so the design's reveal on load plays once when it is seen.
    if (element && 'IntersectionObserver' in window && !reducedMotion()) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          if (touched.current) return;
          recalculate(baseModelRate, sheets[0].rows, false);
        },
        { threshold: 0.4 },
      );
      observer.observe(element);
    }
    return () => {
      observer?.disconnect();
      window.clearInterval(timer.current);
    };
    // Runs once on mount; recalculate only touches refs and state setters.
  }, []);

  function selectSheet(index: number) {
    const next = sheets[(index + sheets.length) % sheets.length];
    touched.current = true;
    window.clearInterval(timer.current);
    setShown(Number.POSITIVE_INFINITY);
    setSheet(next.id);
    tabs.current[sheets.indexOf(next)]?.focus();
  }

  // WAI-ARIA tabs with selection following focus: arrows cycle, Home and End jump.
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: sheets.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    selectSheet(keys[event.key]);
  }

  const pending = (row: number) => (row >= shown ? 'is-pending' : undefined);
  const busy = shown < rowCount;
  const activeTab = `model-tab-${sheet}`;

  return (
    <>
      <section
        ref={section}
        className="public-section home-model"
        aria-label="Illustrative valuation model"
      >
        <div className="public-frame model-frame">
          <div className="model-stage">
            <div className="model-art-frame">
              <div className="model-art" aria-hidden="true" />
            </div>
            <div className="model-contents">
              <div className="model-window">
                <div className="model-title">
                  <span className="window-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="model-file">
                    <span className="model-file-stem">{fileStem}</span>.xlsx
                  </span>
                </div>
                <div className="model-tabs" role="tablist" aria-label="Model sheets">
                  {sheets.map((item, index) => (
                    <button
                      key={item.id}
                      ref={(node) => {
                        tabs.current[index] = node;
                      }}
                      id={`model-tab-${item.id}`}
                      type="button"
                      role="tab"
                      data-sheet={item.id}
                      aria-selected={sheet === item.id}
                      aria-controls="model-panel"
                      tabIndex={sheet === item.id ? 0 : -1}
                      onClick={() => selectSheet(index)}
                      onKeyDown={(event) => onTabKey(event, index)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="model-formula">
                  <i aria-hidden="true">fx</i>
                  <code>{formula(sheet, rate)}</code>
                  <span className="model-status" data-state={busy ? 'busy' : 'done'}>
                    {busy ? 'Calculating…' : 'Calculated'}
                  </span>
                </div>
                {/* Focusable so keyboard users can scroll the table sideways on phones. */}
                <div
                  id="model-panel"
                  className="model-table-wrap"
                  role="tabpanel"
                  aria-labelledby={activeTab}
                  tabIndex={0}
                >
                  {sheet === 'dcf' && <DcfSheet rate={rate} pending={pending} />}
                  {sheet === 'inputs' && (
                    <InputsSheet
                      rate={rate}
                      pending={pending}
                      onRate={(next) => {
                        setRate(next);
                        recalculate(next, sheets[1].rows, true);
                      }}
                    />
                  )}
                  {sheet === 'sensitivity' && <SensitivitySheet rate={rate} pending={pending} />}
                </div>
              </div>
              <div className="model-actions">
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => recalculate(rate, rowCount, true)}
                >
                  Recalculate
                </button>
                <p>Example figures, ₹ crore.</p>
              </div>
              {/* Outside the actions bar, which phones hide, so a new rate is still announced. */}
              <span className="sr-only" role="status">
                {announcement}
              </span>
            </div>
          </div>
          <p className="model-credit-phone">
            Example figures, ₹ crore. Art: Jacques-Louis David, <cite>The Death of Socrates</cite>{' '}
            (1787), dithered to one bit.
          </p>
        </div>
      </section>
      {/* Outside the section so it hangs below the section rule as a tab, as on the board. */}
      <p className="model-credit">
        Behind the model: Jacques-Louis David, <cite>The Death of Socrates</cite> (1787), dithered
        to one bit.
      </p>
    </>
  );
}

type SheetProps = { rate: ModelRate; pending: (row: number) => string | undefined };

function DcfSheet({ rate, pending }: SheetProps) {
  const rows = discountRows(rate);
  return (
    <table className="model-table" data-sheet="dcf">
      <caption className="sr-only">
        Example cash flows and present values in ₹ crore, discounted at {rate}%
      </caption>
      <colgroup>
        <col style={{ width: '18.9%' }} />
        <col span={3} />
      </colgroup>
      <thead>
        <tr className={pending(0)}>
          <th scope="col">Year</th>
          <th scope="col">Free cash flow</th>
          <th scope="col">Discount factor</th>
          <th scope="col">Present value</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ year, cashFlow, factor, value }) => (
          <tr key={year} className={pending(year)}>
            <th scope="row">{year}</th>
            <td>{formatCrore(cashFlow)}</td>
            <td>{factor.toFixed(3)}</td>
            <td>{formatCrore(value)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className={pending(rows.length + 1)}>
          <th scope="row">Total</th>
          <td />
          <td />
          <td>{formatCrore(presentValue(rate))}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function InputsSheet({
  rate,
  pending,
  onRate,
}: SheetProps & { onRate: (rate: ModelRate) => void }) {
  const rows = [
    ['Years modelled', String(modelCashFlows.length)],
    ['Starting free cash flow', `₹${modelCashFlows[0]} Cr`],
    [`Growth, years 2 to ${modelCashFlows.length}`, growthRange()],
  ];
  return (
    <table className="model-table" data-sheet="inputs">
      <caption className="sr-only">Example model inputs; the discount rate can be changed</caption>
      <colgroup>
        <col style={{ width: '46.7%' }} />
        <col span={2} />
      </colgroup>
      <thead>
        <tr className={pending(0)}>
          <th scope="col">Input</th>
          <th scope="col">Value</th>
          <th scope="col">Note</th>
        </tr>
      </thead>
      <tbody>
        <tr className={pending(1)}>
          <th scope="row" id="model-rate-label">
            Discount rate
          </th>
          <td>
            <select
              className="model-rate"
              aria-labelledby="model-rate-label"
              value={rate}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (isModelRate(next)) onRate(next);
              }}
            >
              {modelRates.map((option) => (
                <option key={option} value={option}>
                  {option}%
                </option>
              ))}
            </select>
          </td>
          <td>Example</td>
        </tr>
        {rows.map(([label, value], index) => (
          <tr key={label} className={pending(index + 2)}>
            <th scope="row">{label}</th>
            <td>{value}</td>
            <td>Example</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SensitivitySheet({ rate, pending }: SheetProps) {
  const columns = sensitivity(rate);
  return (
    <table className="model-table" data-sheet="sensitivity">
      <caption className="sr-only">
        Present value in ₹ crore at each discount rate, compared with {rate}%
      </caption>
      <colgroup>
        <col style={{ width: '31.8%' }} />
        <col span={3} />
      </colgroup>
      <thead>
        <tr className={pending(0)}>
          <th scope="col">Discount rate</th>
          {columns.map((column) => (
            <th key={column.rate} scope="col">
              {column.rate}%
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className={pending(1)}>
          <th scope="row">Present value, ₹ Cr</th>
          {columns.map((column) => (
            <td key={column.rate}>{formatCrore(column.value)}</td>
          ))}
        </tr>
        <tr className={pending(2)}>
          <th scope="row">Change from base</th>
          {columns.map((column) => (
            <td
              key={column.rate}
              className={
                column.change.startsWith('+')
                  ? 'is-gain'
                  : column.change.startsWith('\u2212')
                    ? 'is-loss'
                    : undefined
              }
            >
              {column.change}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
