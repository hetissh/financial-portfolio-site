// Renders the cloud admin sign-in, unauthorized, disabled, and misconfigured states inside SignInShell.
'use client';
import { useEffect, useRef, type ComponentProps } from 'react';
import Link from 'next/link';
import { ClerkProvider, SignIn, useAuth } from '@clerk/react';
import { ClerkSignOutButton } from './ClerkSignOutButton';
import styles from './admin.module.css';

export type CloudSignInState =
  'signed-out' | 'unauthorized' | 'disabled' | 'unconfirmed' | 'unavailable';

const REDIRECT_KEY = 'portfolio-clerk-redirect';
const REDIRECT_RETRY_MS = 15_000;

/**
 * Shows Clerk's form to signed-out visitors and forwards signed-in ones to the validated admin
 * path, where the server resolves the D1 slot. If the server sends them straight back, the browser
 * and server disagree (for example mismatched keys), so it stops instead of redirecting forever.
 * `<SignIn>` is not mounted while signed in because it would redirect by itself.
 */
function ClerkSignInPanel({ nextPath }: { nextPath: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const redirecting = useRef(false);
  useEffect(() => {
    if (!isLoaded || redirecting.current) return;
    if (!isSignedIn) {
      window.sessionStorage.removeItem(REDIRECT_KEY);
      return;
    }
    redirecting.current = true;
    const previous = Number(window.sessionStorage.getItem(REDIRECT_KEY));
    if (Date.now() - previous < REDIRECT_RETRY_MS) {
      window.sessionStorage.removeItem(REDIRECT_KEY);
      window.location.replace('/login/?status=unconfirmed');
      return;
    }
    window.sessionStorage.setItem(REDIRECT_KEY, String(Date.now()));
    window.location.replace(nextPath);
  }, [isLoaded, isSignedIn, nextPath]);

  if (!isLoaded || isSignedIn)
    return <p role="status">{isSignedIn ? 'Signing you in…' : 'Loading sign-in…'}</p>;
  return (
    <SignIn
      routing="hash"
      forceRedirectUrl={nextPath}
      fallbackRedirectUrl={nextPath}
      withSignUp={false}
      transferable={false}
      appearance={clerkAppearance}
    />
  );
}

const blockedStates = {
  disabled: {
    title: 'Access disabled.',
    message:
      'This admin account is disabled. Sign out to switch accounts, or ask the other administrator to restore access.',
  },
  unauthorized: {
    title: 'Not an approved admin.',
    message:
      'You are signed in, but this account is not one of the two approved portfolio admins (or its primary email is unverified). Sign out to use an approved admin account.',
  },
  unconfirmed: {
    title: 'Sign-in not confirmed.',
    message:
      'Your sign-in worked, but this server could not confirm it. Sign out and try again. If it keeps happening, contact the site operator.',
  },
};

// Typed here because Clerk silently ignores colour names it does not know, leaving dark text on navy.
const clerkAppearance: ComponentProps<typeof SignIn>['appearance'] = {
  variables: {
    colorPrimary: '#f7f5f0',
    colorPrimaryForeground: '#0b1838',
    colorBackground: '#0b1838',
    colorForeground: '#f7f5f0',
    colorNeutral: '#f7f5f0',
    colorRing: '#c7d2f0',
    colorMutedForeground: '#c7d2f0',
    colorInput: '#10224d',
    colorInputForeground: '#f7f5f0',
    colorDanger: '#ffb4b4',
    fontFamily: 'var(--wp-sans)',
    borderRadius: '4px',
  },
  elements: {
    rootBox: { width: '100%', maxWidth: '420px' },
    cardBox: { boxShadow: 'none', border: 'none', width: '100%' },
    card: {
      backgroundColor: 'transparent',
      boxShadow: 'none',
      border: 'none',
      padding: '0',
    },
    header: { display: 'none' },
    // Hide Clerk's sign-up footer so public sign-up is never offered in the admin UI.
    footer: { display: 'none' },
    footerAction: { display: 'none' },
    footerActionLink: { display: 'none' },
    socialButtonsBlockButton: {
      minHeight: '48px',
      backgroundColor: '#10224d',
      border: '1px solid #c7d2f0',
      color: '#f7f5f0',
    },
    socialButtonsBlockButtonText: { fontSize: '16px', fontWeight: '500', color: '#f7f5f0' },
    formButtonPrimary: {
      minHeight: '48px',
      fontSize: '16px',
      fontWeight: '500',
    },
  },
};

export function ClerkSignInCard({
  publishableKey,
  state,
  nextPath,
}: {
  publishableKey?: string;
  state: CloudSignInState;
  nextPath: string;
}) {
  if (state === 'unavailable' || !publishableKey) {
    return (
      <main id="main" className={`wrap ${styles.authPage}`}>
        <div className={styles.authCard}>
          <span className="eyebrow">ADMIN ACCESS</span>
          <h1>Sign-in unavailable.</h1>
          <p role="alert" className={styles.authError}>
            Cloud admin sign-in is not configured on this server. Contact the site operator.
          </p>
          <Link className="text-link" href="/">
            Back to site
          </Link>
        </div>
      </main>
    );
  }

  if (state !== 'signed-out') {
    const blocked = blockedStates[state];
    return (
      <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
        <main id="main" className={`wrap ${styles.authPage}`}>
          <div className={styles.authCard}>
            <span className="eyebrow">ADMIN ACCESS</span>
            <h1>{blocked.title}</h1>
            <p role="alert" className={styles.authError}>
              {blocked.message}
            </p>
            <div className={styles.authForm}>
              <ClerkSignOutButton className="button-primary" label="Sign out" />
            </div>
            <Link className="text-link" href="/">
              Back to site
            </Link>
          </div>
        </main>
      </ClerkProvider>
    );
  }

  return (
    <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
      <main id="main" className={`wrap ${styles.authPage}`}>
        <div className={styles.authCard}>
          <span className="eyebrow">ADMIN ACCESS</span>
          <h1>Sign in.</h1>
          <p>Use one of the two approved admin accounts.</p>
          <div className={styles.clerkSignInWrap}>
            <ClerkSignInPanel nextPath={nextPath} />
          </div>
          <Link className="text-link" href="/">
            Back to site
          </Link>
        </div>
      </main>
    </ClerkProvider>
  );
}
