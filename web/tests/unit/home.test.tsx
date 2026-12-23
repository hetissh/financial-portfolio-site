// Checks the home hero markup and the example model's maths and server-rendered sheet.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { profileSchema } from '../../src/lib/content-schema';
import { HomeHero, longHeroTitle } from '../../src/components/HomeHero';
import { HomeModel } from '../../src/components/HomeModel';
import {
  discountRows,
  formatChange,
  formatRate,
  growthRange,
  presentValue,
  sensitivity,
} from '../../src/lib/home-model';

const profile = profileSchema.parse(JSON.parse(readFileSync('src/content/profile.json', 'utf8')));

describe('home hero', () => {
  const hero = (portfolioTitle: string) =>
    renderToStaticMarkup(<HomeHero profile={{ ...profile, portfolioTitle }} />);

  it('keeps the focusable title before the described artwork and names Raphael', () => {
    const markup = hero('Financial Portfolio');
    expect(markup).toContain('<h1 id="top" tabindex="-1">Financial Portfolio</h1>');
    expect(markup.indexOf('<h1')).toBeLessThan(markup.indexOf('role="img"'));
    expect(markup).toMatch(/role="img" aria-label="One-bit dithered detail of Raphael’s School/);
  });

  it('preloads the one background every screen uses', () => {
    const markup = hero('Financial Portfolio');
    expect(markup.match(/rel="preload"/g)).toHaveLength(1);
    expect(markup).toContain('href="/images/working-papers/school-of-athens-full.png"');
  });

  it('sets long titles smaller so they stay on the stage', () => {
    expect(hero('x'.repeat(longHeroTitle))).not.toContain('is-long');
    expect(hero('x'.repeat(longHeroTitle + 1))).toContain('class="is-long"');
  });

  it('marks every floating data card as an example and hides them from screen readers', () => {
    const markup = hero('Financial Portfolio');
    expect(markup).toContain('<div class="home-hero-cards" aria-hidden="true">');
    expect(markup.match(/class="data-card"/g)).toHaveLength(4);
    expect(markup.match(/data-card-flag">Example</g)).toHaveLength(4);
    // The model cards quote the same figures as the example workbook below.
    expect(markup).toContain('₹429.1 Cr');
    expect(markup).toContain('\u22122.7%');
  });
});

describe('example model maths', () => {
  it('matches Excel NPV exactly rather than summing rounded factors', () => {
    expect(presentValue(12)).toBeCloseTo(429.14, 2);
    expect(discountRows(12)[0].factor.toFixed(3)).toBe('0.893');
    expect(presentValue(11).toFixed(1)).toBe('441.0');
    expect(presentValue(13).toFixed(1)).toBe('417.7');
  });

  it('derives the growth band and signed changes from the figures', () => {
    expect(growthRange()).toBe('12 to 15%');
    expect(sensitivity(12).map((column) => column.change)).toEqual(['+2.8%', '0.0%', '\u22122.7%']);
    expect(formatChange(100.04, 100)).toBe('0.0%');
    expect(sensitivity(12.5).map((column) => formatRate(column.rate))).toEqual([
      '11.5%',
      '12.5%',
      '13.5%',
    ]);
    expect(formatRate(12)).toBe('12%');
  });
});

describe('example model markup', () => {
  const markup = renderToStaticMarkup(<HomeModel />);

  it('renders the DCF sheet fully calculated before JavaScript', () => {
    expect(markup).toContain('<code>=NPV(12%, B2:B6)</code>');
    expect(markup).toContain('data-state="done">Calculated</span>');
    expect(markup).not.toContain('is-pending');
    expect(markup).toContain('<td>429.1</td>');
    expect(markup).toContain('discounted-cash-flow.xlsx');
    // The region and table captions still tell screen readers that the figures are examples.
    expect(markup).toContain('aria-label="Example valuation model"');
  });

  it('uses the tabs pattern with one tab in the focus order', () => {
    expect(markup.match(/role="tab"/g)).toHaveLength(3);
    expect(markup).toMatch(/id="model-tab-dcf"[^>]*aria-selected="true"[^>]*tabindex="0"/);
    expect(markup.match(/role="tab"[^>]*tabindex="-1"/g)).toHaveLength(2);
    expect(markup).toContain('role="tabpanel" aria-labelledby="model-tab-dcf" tabindex="0"');
  });

  it('offers a labelled discount-rate slider', () => {
    expect(markup).toMatch(/type="range" min="10" max="14" step="0.5" aria-valuetext="12%"/);
  });
});
