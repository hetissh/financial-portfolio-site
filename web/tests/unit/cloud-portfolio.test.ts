// Verifies that D1 rows cannot bypass publication and schema boundaries.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePublicPortfolio } from '../../src/lib/cloud/portfolio';
import { visitorAssetUrl } from '../../src/lib/cloud/assets';

const profile = {
  ...JSON.parse(readFileSync('src/content/profile.json', 'utf8')),
  isPlaceholder: true,
};
const note = JSON.parse(readFileSync('tests/fixtures/research-note.json', 'utf8'));
const row = (body: { id: string; slug: string; status: string }, asText = false) => ({
  id: body.id,
  slug: body.slug,
  status: body.status,
  body: asText ? JSON.stringify(body) : body,
  version: 1,
});

describe('Cloud public content', () => {
  it('requires an approved profile and excludes unpublished notes', () => {
    const approved = { ...profile, isPlaceholder: false };
    const published = { ...note, id: 'public', slug: 'public', status: 'published' };
    const draft = { ...note, id: 'draft', slug: 'draft', status: 'draft' };
    expect(() => parsePublicPortfolio({ id: 1, body: profile, version: 1 }, [], null)).toThrow(
      'not approved',
    );
    const result = parsePublicPortfolio(
      { id: 1, body: approved, version: 1 },
      [published, draft].map((body) => row(body)),
      { id: 1, note_ids: ['draft', 'public'], version: 1 },
    );
    expect(result.research.map((entry) => entry.id)).toEqual(['public']);
  });

  it('drops drafts even when a query returns them, because D1 has no row-level security', () => {
    const approved = JSON.stringify({ ...profile, isPlaceholder: false });
    const draft = { ...note, id: 'draft', slug: 'draft', status: 'draft' };
    const sample = { ...note, id: 'sample', slug: 'sample', status: 'sample' };
    const result = parsePublicPortfolio(
      { id: 1, body: approved, version: 1 },
      [row(draft, true), row(sample, true)],
      { id: 1, note_ids: JSON.stringify(['draft', 'sample']), version: 1 },
    );
    expect(result.research).toEqual([]);
  });

  it('rejects a row whose indexed fields differ from its content', () => {
    const published = { ...note, status: 'published' };
    expect(() =>
      parsePublicPortfolio(
        { id: 1, body: { ...profile, isPlaceholder: false }, version: 1 },
        [{ ...row(published), slug: 'wrong-slug' }],
        null,
      ),
    ).toThrow('does not match');
  });
});

describe('Cloud visitor asset URLs', () => {
  const withEnv = (values: Record<string, string | undefined>, check: () => void) => {
    const previous = Object.fromEntries(
      Object.keys(values).map((name) => [name, process.env[name]]),
    );
    try {
      for (const [name, value] of Object.entries(values))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      check();
    } finally {
      for (const [name, value] of Object.entries(previous))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
  };

  it('routes managed media through Worker routes and rejects path traversal', () =>
    withEnv({ PORTFOLIO_DATA_SOURCE: 'cloudflare', PUBLIC_MEDIA_ORIGIN: undefined }, () => {
      const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
      expect(visitorAssetUrl(`/images/covers/${id}.webp`)).toBe(`/media/images/${id}/`);
      expect(visitorAssetUrl('/downloads/model.xlsx')).toBe('/media/files/downloads/model.xlsx/');
      expect(() => visitorAssetUrl('/../secret.webp')).toThrow('Invalid public asset path');
    }));

  it('uses the public bucket custom domain once it is configured', () =>
    withEnv(
      { PORTFOLIO_DATA_SOURCE: 'cloudflare', PUBLIC_MEDIA_ORIGIN: 'https://files.example.com' },
      () => {
        expect(visitorAssetUrl('/downloads/model.xlsx')).toBe(
          'https://files.example.com/downloads/model.xlsx',
        );
      },
    ));

  it('leaves paths unchanged outside cloud mode', () =>
    withEnv({ PORTFOLIO_DATA_SOURCE: undefined }, () => {
      expect(visitorAssetUrl('/downloads/model.xlsx')).toBe('/downloads/model.xlsx');
    }));
});
