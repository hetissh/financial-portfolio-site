// Checks that saved professional details render only when visible content exists.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { profileSchema } from '../../src/lib/content-schema';
import { ContactCredentials } from '../../src/components/ContactCredentials';
import { HomeCredentials } from '../../src/components/HomeCredentials';

const profile = profileSchema.parse(JSON.parse(readFileSync('src/content/profile.json', 'utf8')));

describe('public professional details', () => {
  it('does not add an empty section to the current site', () => {
    const emptyContactProfile = profileSchema.parse({
      ...profile,
      contact: {
        label: 'Contact',
        heading: 'Hello',
        accent: '',
        intro: 'Say hello',
        email: undefined,
        emailLabel: 'Email',
        emailSubject: 'Research question',
      },
      contactLinks: [],
    });
    expect(renderToStaticMarkup(<ContactCredentials profile={emptyContactProfile} />)).toBe('');
  });
  it('shows saved links, résumé and visible certifications', () => {
    const sample = profileSchema.parse({
      ...profile,
      contact: {
        label: 'Contact',
        heading: 'Hello',
        accent: '',
        intro: 'Say hello',
        email: 'hello@example.com',
        emailLabel: 'Email',
        emailSubject: 'Research question',
      },
      contactLinks: [{ label: 'LinkedIn', href: 'https://example.com/profile' }],
      resume: '/downloads/resume.pdf',
      resumeLabel: 'Read my CV',
      resumeVisible: true,
      certifications: [
        {
          name: 'Financial Modelling',
          issuer: 'Example Institute',
          issuedAt: '2026-02-01',
          visible: true,
          url: 'https://example.com/verify',
          pdf: '/downloads/certifications/00000000-0000-4000-8000-000000000001.pdf',
        },
        { name: 'Hidden', issuer: 'Example Institute', visible: false },
      ],
    });
    const markup = renderToStaticMarkup(<ContactCredentials profile={sample} />);
    expect(markup).toContain('mailto:hello@example.com?subject=Research%20question');
    expect(markup).toContain('LinkedIn');
    // Rows are a real list, email first, then each saved link in its saved order.
    expect(markup).toContain('<ul class="contact-links" role="list">');
    expect(markup.match(/<li>/g)).toHaveLength(2);
    expect(markup.indexOf('mailto:')).toBeLessThan(markup.indexOf('https://example.com/profile'));
    // The band is full bleed (no frame rules), and the sprite is decorative and still until seen.
    expect(markup).not.toContain('public-frame');
    expect(markup).toContain('<span class="contact-armillary" aria-hidden="true"></span>');
    const credentials = renderToStaticMarkup(<HomeCredentials profile={sample} />);
    expect(credentials).toContain('Read my CV');
    expect(credentials).toContain('Financial Modelling');
    expect(credentials).toContain('Verify');
    // Without a saved date the résumé row says only "PDF"; certificate links name their row.
    expect(credentials).toContain('<span>PDF</span>');
    expect(credentials).toContain('aria-label="View certificate for Financial Modelling"');
    expect(credentials).toContain('>View certificate</a>');
    expect(credentials).toContain('Issued February 2026');
    expect(credentials).toContain(
      '/downloads/certifications/00000000-0000-4000-8000-000000000001.pdf',
    );
    expect(credentials).not.toContain('Hidden');
  });
  it('dates the résumé, labels credential IDs and places the list before the still life', () => {
    const sample = profileSchema.parse({
      ...profile,
      resume: '/downloads/resume.pdf',
      resumeVisible: true,
      resumeUpdatedAt: '2026-03-04',
      certifications: [
        {
          name: 'Equity valuation',
          issuer: 'Example University',
          issuedAt: '2025-11-30',
          expiresAt: '2028-06-01',
          credentialId: 'EX-20417',
          visible: true,
        },
      ],
    });
    const markup = renderToStaticMarkup(<HomeCredentials profile={sample} />);
    expect(markup).toContain('PDF, updated March 2026');
    expect(markup).toContain('Credential ID EX-20417');
    expect(markup).toContain('Issued November 2025');
    expect(markup).toContain('Expires June 2028');
    expect(markup).toContain('Résumé and certifications, with links to check each one.');
    expect(markup.indexOf('credentials-title')).toBeLessThan(markup.indexOf('still-life.png'));
    expect(markup).toContain('loading="lazy"');
  });
  it('rejects an invalid résumé date', () => {
    expect(profileSchema.safeParse({ ...profile, resumeUpdatedAt: '2026-02-30' }).success).toBe(
      false,
    );
  });
});
