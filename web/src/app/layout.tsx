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
import { SmoothScroll } from '@/components/SmoothScroll';
import { VisitorOnly } from '@/components/VisitorOnly';
import { profileJourney } from '@/lib/profile-sections';
import { shareCard, siteTitle } from '@/lib/share-card';
export async function generateMetadata(): Promise<Metadata> {
  const { profile, mode } = await loadPublicContent();
  const title = profileJourney(profile).title;
  return {
    metadataBase: metadataBase(runtimeSetting('SITE_URL')),
    title: {
      default: siteTitle(profile),
      template: `%s — ${title}`,
    },
    description: profile.intro,
    robots: { index: mode === 'production', follow: mode === 'production' },
    icons: {
      icon: logoIcon(profile.logo, profile.monogram),
    },
    openGraph: {
      title: siteTitle(profile),
      description: profile.intro,
      type: 'website',
      images: [shareCard],
    },
    twitter: { card: 'summary_large_image', images: [shareCard] },
  };
}
// Runs before the first paint, so phone art is never drawn at one size and then resized. CSS has no
// way to read the screen's pixel ratio; stage.css falls back to 1px without this.
const devicePixelScript =
  "document.documentElement.style.setProperty('--device-px',1/(window.devicePixelRatio||1)+'px')";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile, mode } = await loadPublicContent();
  const title = profileJourney(profile).title;
  // Browser extensions can add body attributes before React starts (e.g. cz-shortcut-listen).
  // Tolerate attributes on this element only; descendant mismatches remain visible.
  // The html element tolerates the style that devicePixelScript adds.
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${monogramFont.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: devicePixelScript }} />
        {/* The headings' font, declared in theme.css; React moves the preload into <head>. */}
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href="/fonts/instrument-serif-latin-400-normal.woff2"
          crossOrigin="anonymous"
        />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {/* Visitor chrome (preview strip and header, contact band, footer) belongs to the public
            site. The admin and sign-in pages draw their own header, so VisitorOnly leaves these
            out of their HTML; the Server Components stay server-rendered either way. */}
        <MotionEffects />
        <VisitorOnly>
          <SmoothScroll />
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
