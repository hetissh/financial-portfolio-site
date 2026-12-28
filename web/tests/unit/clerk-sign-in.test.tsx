// Checks which cloud sign-in states show Clerk's form and which offer only sign-out.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: false }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: React.ReactNode }) => children,
  SignIn: () => <div data-clerk-form />,
  useAuth: () => auth,
  useClerk: () => ({}),
}));

const { ClerkSignInCard } = await import('../../src/components/admin/ClerkSignInCard');
const render = (state: Parameters<typeof ClerkSignInCard>[0]['state'], publishableKey = 'pk') =>
  renderToStaticMarkup(
    <ClerkSignInCard publishableKey={publishableKey} state={state} nextPath="/admin/" />,
  );

beforeEach(() => Object.assign(auth, { isLoaded: true, isSignedIn: false }));

describe('cloud sign-in card', () => {
  it('shows the Clerk form only to signed-out visitors', () => {
    expect(render('signed-out')).toContain('data-clerk-form');
    // A mounted form redirects signed-in browsers by itself, which would bypass the loop guard.
    auth.isSignedIn = true;
    expect(render('signed-out')).not.toContain('data-clerk-form');
  });

  it.each([
    ['disabled', 'Access disabled.'],
    ['unauthorized', 'Not an approved admin.'],
    ['unconfirmed', 'Sign-in not confirmed.'],
  ] as const)('offers sign-out and no form when %s', (state, title) => {
    const html = render(state);
    expect(html).toContain(title);
    expect(html).toContain('action="/api/admin-auth/logout/"');
    expect(html).not.toContain('data-clerk-form');
  });

  it('offers nothing to sign in with when Clerk is not configured', () => {
    expect(render('signed-out', '')).toContain('Sign-in unavailable.');
  });
});
