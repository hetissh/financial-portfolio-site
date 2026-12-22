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
  growthRange,
  presentValue,
  sensitivity,
} from '../../src/lib/home-model';

const profile = profileSchema.parse(JSON.parse(readFileSync('src/content/profile.json', 'utf8')));

describe('home hero', () => {
  const hero = (portfolioTitle: string) =>
    renderToStaticMarkup(<HomeHero profile={{ ...profile, portfolioTitle }} research={[]} />);

  it('keeps the focusable title before the described artwork and credits Raphael', () => {
    const markup = hero('Financial Portfolio');
    expect(markup).toContain('<h1 id="top" tabindex="-1">Financial Portfolio</h1>');
    expect(markup.indexOf('<h1')).toBeLessThan(markup.indexOf('role="img"'));
    expect(markup).toMatch(/role="img" aria-label="One-bit dithered detail of Raphael’s School/);
    expect(markup).toContain('<cite>The School of Athens</cite> (1509–1511)');
    expect(markup).toContain('class="home-hero-art"');
  });

  it('preloads only the sprite each viewport draws', () => {
    const markup = hero('Financial Portfolio');
    expect(markup).toMatch(
      /<link rel="preload" as="image" href="\/images\/working-papers\/school-of-athens.png" media="\(min-width: 641px\)" fetchPriority="high"\/>/,
    );
    expect(markup).toContain('school-of-athens-portrait.png" media="(max-width: 640px)"');
  });

  it('sets long titles smaller so they stay on the band', () => {
    expect(hero('x'.repeat(longHeroTitle))).not.toContain('is-long');
    expect(hero('x'.repeat(longHeroTitle + 1))).toContain('class="home-hero-art is-long"');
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
  });
});

describe('example model markup', () => {
  const markup = renderToStaticMarkup(<HomeModel />);

  it('renders the DCF sheet fully calculated before JavaScript', () => {
    expect(markup).toContain('<code>=NPV(12%, B2:B6)</code>');
    expect(markup).toContain('data-state="done">Calculated</span>');
    expect(markup).not.toContain('is-pending');
    expect(markup).toContain('<td>429.1</td>');
    expect(markup).toContain('discounted-cash-flow</span>.xlsx');
    expect(markup).toContain('Example figures, ₹ crore.');
  });

  it('uses the tabs pattern with one tab in the focus order', () => {
    expect(markup.match(/role="tab"/g)).toHaveLength(3);
    expect(markup).toContain(
      'id="model-tab-dcf" type="button" role="tab" data-sheet="dcf" aria-selected="true" aria-controls="model-panel" tabindex="0"',
    );
    expect(markup.match(/tabindex="-1"/g)).toHaveLength(2);
    expect(markup).toContain('role="tabpanel" aria-labelledby="model-tab-dcf" tabindex="0"');
  });
});
