// Covers the title and picture shown when a link to the site is shared.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { profileSchema } from '../../src/lib/content-schema';
import { shareCard, siteTitle } from '../../src/lib/share-card';
import saved from '../../src/content/profile.json';

describe('link preview', () => {
  it('builds the title from the saved portfolio title and role', () => {
    const profile = profileSchema.parse({
      ...saved,
      portfolioTitle: 'A sharper view',
      role: 'Equity notes',
    });
    expect(siteTitle(profile)).toBe('A sharper view — Equity notes');
  });

  it('declares the real size of the generated picture', async () => {
    const { width, height } = await sharp(`public${shareCard.url}`).metadata();
    expect({ width, height }).toEqual({ width: shareCard.width, height: shareCard.height });
  });
});
