// Shows a fictional five-year DCF workbook over the painting, driven by a discount-rate slider.
'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  baseModelRate,
  discountRows,
  formatCrore,
  formatRate,
  growthRange,
  modelCashFlows,
  modelRateRange,
  presentValue,
  sensitivity,
} from '@/lib/home-model';
import { reducedMotion } from '@/lib/motion';

const sheets = [
  { id: 'dcf', label: 'DCF', rows: modelCashFlows.length + 2 },
  { id: 'inputs', label: 'Inputs', rows: 5 },
  { id: 'sensitivity', label: 'Sensitivity', rows: 3 },
] as const;
type SheetId = (typeof sheets)[number]['id'];

// The design steps one row in every 110 ms, header and total included.
const revealStep = 110;
// Dragging the slider passes many rates; only the one it rests on is read out.
const announceDelay = 400;
const fileStem = 'discounted-cash-flow';

function formula(sheet: SheetId, rate: number) {
  if (sheet === 'inputs') return '=Inputs!B2';
  if (sheet === 'sensitivity') return '=NPV(Inputs!B2±1%, DCF!B2:B6)';
  return `=NPV(${formatRate(rate)}, B2:B6)`;
}

// Longer texts than this are set smaller, so they stay above the workbook.
const longText = 90;

/** `heading` and `text` are the owner's optional words over the painting. */
export function HomeModel({ heading, text }: { heading?: string; text?: string }) {
  const [sheet, setSheet] = useState<SheetId>('dcf');
  const [rate, setRate] = useState<number>(baseModelRate);
  // Rows at or past `shown` are dimmed. Server and no-script renders show every row.
  const [shown, setShown] = useState(Number.POSITIVE_INFINITY);
  const [announcement, setAnnouncement] = useState('');
  const reveal = useRef<number | undefined>(undefined);
  const announce = useRef<number | undefined>(undefined);
  const windowRef = useRef<HTMLDivElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  // Set once the visitor uses the window, so the silent scroll-in reveal never interrupts them.
  const touched = useRef(false);
  const rowCount = sheets.find((item) => item.id === sheet)!.rows;
  const total = `₹${formatCrore(presentValue(rate))} Cr`;

  /** Reads out the result shortly after the last change; clearing first lets a repeat be heard. */
  function say(nextRate: number, delay: number) {
    window.clearTimeout(announce.current);
    setAnnouncement('');
    announce.current = window.setTimeout(
      () =>
        setAnnouncement(
          `Calculated at ${formatRate(nextRate)}. Present value ₹${formatCrore(presentValue(nextRate))} crore.`,
        ),
      delay,
    );
  }

  /** Replays the row-by-row reveal of a sheet. */
  function replay(rows: number) {
    window.clearInterval(reveal.current);
    if (reducedMotion()) {
      setShown(Number.POSITIVE_INFINITY);
      return;
    }
    let step = 0;
    setShown(0);
    reveal.current = window.setInterval(() => {
      step += 1;
      setShown(step);
      if (step >= rows) window.clearInterval(reveal.current);
    }, revealStep);
  }

  useEffect(() => {
    const element = windowRef.current;
    let observer: IntersectionObserver | undefined;
    // The model sits below the fold, so the design's reveal on load plays once when it is seen.
    if (element && 'IntersectionObserver' in window && !reducedMotion()) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          if (!touched.current) replay(sheets[0].rows);
        },
        { threshold: 0.4 },
      );
      observer.observe(element);
    }
    return () => {
      observer?.disconnect();
      window.clearInterval(reveal.current);
      window.clearTimeout(announce.current);
    };
    // Runs once on mount; replay only touches refs and state setters.
  }, []);

  function selectSheet(id: SheetId) {
    touched.current = true;
    window.clearInterval(reveal.current);
    setShown(Number.POSITIVE_INFINITY);
    setSheet(id);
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
    const next = (keys[event.key] + sheets.length) % sheets.length;
    selectSheet(sheets[next].id);
    tabs.current[next]?.focus();
  }

  const pending = (row: number) => (row >= shown ? 'is-pending' : undefined);
  const busy = shown < rowCount;

  return (
    <section className="home-model" aria-label="Example valuation model">
      {(heading || text) && (
        <div className="public-wide model-words">
          {heading && <h2 data-reveal="text">{heading}</h2>}
          {text && (
            <p data-reveal="text" className={text.length > longText ? 'is-long' : undefined}>
              {text}
            </p>
          )}
        </div>
      )}
      {/* The painting resolves out of 8 px blocks as the panel scrolls in, like the rest of the site. */}
      <div className="model-scene" data-reveal="pixels">
        <div
          className="model-art"
          role="img"
          aria-label="One-bit dithered detail after Jacques-Louis David, The Death of Socrates (1787): Socrates reaches for the cup while his friends grieve."
        />
      </div>
      <div className="public-wide model-layout">
        <div className="model-stack">
          <div className="model-ghost" aria-hidden="true">
            Sensitivity
          </div>
          <div className="model-ghost" aria-hidden="true">
            Inputs
          </div>
          <div ref={windowRef} className="model-window">
            {/* A second, pointer-friendly way to pick a sheet; the tabs carry the semantics. */}
            <div className="model-files" aria-hidden="true">
              <p className="data-label">Workbook</p>
              {sheets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  data-current={sheet === item.id ? '' : undefined}
                  onClick={() => selectSheet(item.id)}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12">
                    <rect
                      x="1"
                      y="1"
                      width="10"
                      height="10"
                      rx="1.5"
                      fill="none"
                      stroke="currentColor"
                    />
                    <path d="M1 4.5H11M4.5 4.5V11" stroke="currentColor" />
                  </svg>
                  {item.id}.sheet
                </button>
              ))}
            </div>
            <div className="model-main">
              <div className="model-title">
                <span className="window-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="data-label model-file">{fileStem}.xlsx</span>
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
                    onClick={() => selectSheet(item.id)}
                    onKeyDown={(event) => onTabKey(event, index)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="model-formula">
                <i aria-hidden="true">fx</i>
                <code>{formula(sheet, rate)}</code>
                <span className="data-label model-status" data-state={busy ? 'busy' : 'done'}>
                  {busy ? 'Calculating…' : 'Calculated'}
                </span>
              </div>
              {/* Focusable so keyboard users can scroll the table sideways on phones. */}
              <div
                id="model-panel"
                className="model-table-wrap"
                role="tabpanel"
                aria-labelledby={`model-tab-${sheet}`}
                tabIndex={0}
              >
                {sheet === 'dcf' && <DcfSheet rate={rate} pending={pending} />}
                {sheet === 'inputs' && <InputsSheet rate={rate} pending={pending} />}
                {sheet === 'sensitivity' && <SensitivitySheet rate={rate} pending={pending} />}
              </div>
              <div className="model-actions">
                <label>
                  <span className="data-label">Discount rate</span>
                  <input
                    type="range"
                    min={modelRateRange.min}
                    max={modelRateRange.max}
                    step={modelRateRange.step}
                    value={rate}
                    aria-valuetext={formatRate(rate)}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      touched.current = true;
                      window.clearInterval(reveal.current);
                      setShown(Number.POSITIVE_INFINITY);
                      setRate(next);
                      say(next, announceDelay);
                    }}
                  />
                  <span className="model-rate" aria-hidden="true">
                    {formatRate(rate)}
                  </span>
                </label>
                <button
                  type="button"
                  className="mono-button"
                  onClick={() => {
                    touched.current = true;
                    replay(rowCount);
                    say(rate, reducedMotion() ? 50 : rowCount * revealStep);
                  }}
                >
                  Recalculate
                </button>
              </div>
              {/* Repeats the formula bar and total as a console line; the status below reads it. */}
              <p className="model-terminal" aria-hidden="true">
                › {`=NPV(${formatRate(rate)}, B2:B6)`} <span>→</span> <strong>{total}</strong>{' '}
                <em>✓ {busy ? 'calculating' : 'calculated'}</em>
              </p>
              <span className="sr-only" role="status">
                {announcement}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type SheetProps = { rate: number; pending: (row: number) => string | undefined };

/** A figure that flashes blue when a new rate changes it, as a spreadsheet highlights edits. */
function Figure({ children, className }: { children: string; className?: string }) {
  const cell = useRef<HTMLTableCellElement>(null);
  const previous = useRef(children);
  useEffect(() => {
    if (previous.current === children) return;
    previous.current = children;
    if (reducedMotion()) return;
    cell.current?.animate(
      [
        { boxShadow: 'inset 0 0 0 999px rgb(47 79 214 / 0.2)' },
        { boxShadow: 'inset 0 0 0 999px rgb(47 79 214 / 0)' },
      ],
      { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' },
    );
  }, [children]);
  return (
    <td ref={cell} className={className}>
      {children}
    </td>
  );
}

function SheetTable({
  id,
  caption,
  firstColumn,
  columns,
  headClass,
  children,
}: {
  id: SheetId;
  caption: string;
  firstColumn: string;
  columns: string[];
  headClass?: string;
  children: ReactNode;
}) {
  return (
    <table className="model-table" data-sheet={id}>
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col style={{ width: firstColumn }} />
        <col span={columns.length - 1} />
      </colgroup>
      <thead>
        <tr className={headClass}>
          {columns.map((column, index) => (
            <th key={index} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      {children}
    </table>
  );
}

function DcfSheet({ rate, pending }: SheetProps) {
  const rows = discountRows(rate);
  return (
    <SheetTable
      id="dcf"
      caption={`Example cash flows and present values in ₹ crore, discounted at ${formatRate(rate)}`}
      firstColumn="18.9%"
      columns={['Year', 'Free cash flow', 'Discount factor', 'Present value']}
      headClass={pending(0)}
    >
      <tbody>
        {rows.map(({ year, cashFlow, factor, value }) => (
          <tr key={year} className={pending(year)}>
            <th scope="row">{year}</th>
            <td>{formatCrore(cashFlow)}</td>
            <Figure>{factor.toFixed(3)}</Figure>
            <Figure>{formatCrore(value)}</Figure>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className={pending(rows.length + 1)}>
          <th scope="row">Total</th>
          <td />
          <td />
          <Figure>{formatCrore(presentValue(rate))}</Figure>
        </tr>
      </tfoot>
    </SheetTable>
  );
}

function InputsSheet({ rate, pending }: SheetProps) {
  const rows = [
    ['Discount rate', formatRate(rate), 'Use the slider'],
    ['Years modelled', String(modelCashFlows.length), 'Example'],
    ['Starting free cash flow', `₹${modelCashFlows[0]} Cr`, 'Example'],
    [`Growth, years 2 to ${modelCashFlows.length}`, growthRange(), 'Example'],
  ];
  return (
    <SheetTable
      id="inputs"
      caption="Example model inputs"
      firstColumn="46.7%"
      columns={['Input', 'Value', 'Note']}
      headClass={pending(0)}
    >
      <tbody>
        {rows.map(([label, value, note], index) => (
          <tr key={label} className={pending(index + 1)}>
            <th scope="row">{label}</th>
            <Figure>{value}</Figure>
            <td>{note}</td>
          </tr>
        ))}
      </tbody>
    </SheetTable>
  );
}

function SensitivitySheet({ rate, pending }: SheetProps) {
  const columns = sensitivity(rate);
  const tone = (change: string) =>
    change.startsWith('+') ? 'is-gain' : change.startsWith('\u2212') ? 'is-loss' : undefined;
  return (
    <SheetTable
      id="sensitivity"
      caption={`Present value in ₹ crore one point either side of ${formatRate(rate)}`}
      firstColumn="31.8%"
      columns={['Discount rate', ...columns.map((column) => formatRate(column.rate))]}
      headClass={pending(0)}
    >
      <tbody>
        <tr className={pending(1)}>
          <th scope="row">Present value, ₹ Cr</th>
          {columns.map((column, index) => (
            <Figure key={index}>{formatCrore(column.value)}</Figure>
          ))}
        </tr>
        <tr className={pending(2)}>
          <th scope="row">Change from base</th>
          {columns.map((column, index) => (
            <Figure key={index} className={tone(column.change)}>
              {column.change}
            </Figure>
          ))}
        </tr>
      </tbody>
    </SheetTable>
  );
}
