// Checks the shared chrome in the board's "brand-new site" edge state: no credentials, email only.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { profileSchema } from '../../src/lib/content-schema';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

const { SiteHeader } = await import('../../src/components/SiteHeader');
const { ContactCredentials } = await import('../../src/components/ContactCredentials');

const saved = profileSchema.parse(JSON.parse(readFileSync('src/content/profile.json', 'utf8')));

// Only the fields this state depends on are replaced; the rest of the saved profile stays valid.
const brandNew = profileSchema.parse({
  ...saved,
  resume: undefined,
  resumeVisible: false,
  certifications: [],
  contact: { ...saved.contact, email: 'hello@example.com', emailLabel: 'Email me' },
  contactLinks: [],
});

describe('a brand-new site', () => {
  it('hides the Credentials link but keeps Research and Contact', () => {
    const markup = renderToStaticMarkup(<SiteHeader profile={brandNew} preview={false} />);
    expect(markup).not.toContain('Credentials');
    expect(markup).toContain('href="/#contact"');
    expect(markup).toContain('Research');
  });

  it('shows a single Email me row in the contact band', () => {
    const markup = renderToStaticMarkup(<ContactCredentials profile={brandNew} />);
    expect(markup.match(/<li>/g)).toHaveLength(1);
    expect(markup).toContain('<span>Email me <small>');
    expect(markup).toContain('href="mailto:hello@example.com?subject=');
  });

  it('drops the Contact link too when no contact method is saved', () => {
    const silent = profileSchema.parse({
      ...brandNew,
      contact: { ...brandNew.contact, email: undefined },
    });
    const markup = renderToStaticMarkup(<SiteHeader profile={silent} preview={false} />);
    expect(markup).not.toContain('href="/#contact"');
    expect(renderToStaticMarkup(<ContactCredentials profile={silent} />)).toBe('');
  });
});

describe('the preview strip', () => {
  it('appears only on preview builds, first inside the header landmark', () => {
    const preview = renderToStaticMarkup(<SiteHeader profile={brandNew} preview />);
    // Inside <header> it belongs to the banner landmark (axe 'region'), above the capsule.
    expect(preview).toMatch(
      /^<header class="site-header"><div class="preview-note">Portfolio preview with example research<\/div><div class="capsule-dock">/,
    );
    const live = renderToStaticMarkup(<SiteHeader profile={brandNew} preview={false} />);
    expect(live).not.toContain('preview-note');
  });
});
