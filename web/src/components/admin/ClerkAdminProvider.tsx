// Provides Clerk's browser session context on cloud admin pages so short-lived session tokens
// stay refreshed while editing and sign-out can clear Clerk's browser session cleanly.
'use client';
import { ClerkProvider } from '@clerk/react';

export function ClerkAdminProvider({
  publishableKey,
  children,
}: {
  publishableKey: string;
  children: React.ReactNode;
}) {
  return (
    <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
      {children}
    </ClerkProvider>
  );
}
