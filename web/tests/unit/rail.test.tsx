// Checks that the selected-research rail is a readable list with no arrow controls.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResearchRail } from '../../src/components/ResearchRail';
describe('selected research rail', () => {
  it.each([0, 1, 4])('renders %i items as a labelled list without buttons', (count) => {
    const html = renderToStaticMarkup(
      <ResearchRail count={count}>
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>Note {index + 1}</li>
        ))}
      </ResearchRail>,
    );
    expect(html).toContain('<ul id="research-rail" class="research-rail"');
    expect(html).toContain('aria-label="Selected research"');
    expect(html).not.toContain('<button');
    if (count) expect(html).toContain(`Note ${count}`);
  });
  it('marks hydration only in the browser', () => {
    const html = renderToStaticMarkup(
      <ResearchRail count={2}>
        <li>First note</li>
        <li>Second note</li>
      </ResearchRail>,
    );
    expect(html).not.toContain('data-ready');
  });
});
