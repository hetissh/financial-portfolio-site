// Defines the public document shell, metadata, fonts, and shared navigation.
import type { Metadata } from 'next';
import { runtimeSetting } from '@/lib/runtime-env';
import { metadataBase } from '@/lib/metadata-url';
import localFont from 'next/font/local';
const bodyFont = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2',
      weight: '600',
      style: 'normal',
    },
  ],
  variable: '--font-body',
  display: 'swap',
  adjustFontFallback: 'Arial',
});
const editorialFont = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
      weight: '400',
      style: 'italic',
    },
  ],
  variable: '--font-editorial',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});
// Instrument Serif's latin-ext subset, which holds the rupee sign (U+20B9) and other currency
// and accented letters. It is a separate family listed first in --serif but limited by
// unicode-range (next/font applies `declarations` to every face), so a page downloads it only
// when a heading uses one of those characters, and the latin family draws everything else.
// No metric fallback: the latin family's adjusted fallback already covers layout shift.
const editorialExtFont = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-ext-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-ext-400-italic.woff2',
      weight: '400',
      style: 'italic',
    },
  ],
  variable: '--font-editorial-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});
// Blackletter for saved monogram initials in the brand badge. Not preloaded: the default
// badge emblem is a vector path, so most pages never use this font.
const monogramFont = localFont({
  src: '../../node_modules/@fontsource/unifrakturmaguntia/files/unifrakturmaguntia-latin-400-normal.woff2',
  weight: '400',
  style: 'normal',
  variable: '--font-monogram',
  display: 'swap',
  preload: false,
});
import './globals.css';
import './working-papers.css';
import './stage.css';
import { loadPublicContent } from '@/lib/content';
import { logoIcon } from '@/lib/monogram-icon';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { ContactCredentials } from '@/components/ContactCredentials';
import { MotionEffects } from '@/components/MotionEffects';
import { VisitorOnly } from '@/components/VisitorOnly';
import { profileJourney } from '@/lib/profile-sections';
export async function generateMetadata(): Promise<Metadata> {
  const { profile, mode } = await loadPublicContent();
  const title = profileJourney(profile).title;
  return {
    metadataBase: metadataBase(runtimeSetting('SITE_URL')),
    title: {
      default: `${title} — Finance & research`,
      template: `%s — ${title}`,
    },
    description: profile.intro,
    robots: { index: mode === 'production', follow: mode === 'production' },
    icons: {
      icon: logoIcon(profile.logo, profile.monogram),
    },
    openGraph: {
      title: `${title} — Finance & research`,
      description: profile.intro,
      type: 'website',
      images: [{ url: '/social.png', width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', images: ['/social.png'] },
  };
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile, mode } = await loadPublicContent();
  const title = profileJourney(profile).title;
  // Browser extensions can add body attributes before React starts (e.g. cz-shortcut-listen).
  // Tolerate attributes on this element only; descendant mismatches remain visible.
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${editorialFont.variable} ${editorialExtFont.variable} ${monogramFont.variable}`}
    >
      <body suppressHydrationWarning>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {/* Visitor chrome (preview strip and header, contact band, footer) belongs to the public
            site. The admin and sign-in pages draw their own header, so VisitorOnly leaves these
            out of their HTML; the Server Components stay server-rendered either way. */}
        <MotionEffects />
        <VisitorOnly>
          <SiteHeader profile={profile} preview={mode === 'preview'} />
        </VisitorOnly>
        {children}
        <VisitorOnly>
          <ContactCredentials profile={profile} />
          <SiteFooter name={title} />
        </VisitorOnly>
      </body>
    </html>
  );
}
