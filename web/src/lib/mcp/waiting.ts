// Remembers an agent's request for a few minutes, so it survives a local admin's sign-in page.
// It only decides what the approval page shows; approving sends the shown request itself.
import { cookies } from 'next/headers';

export const WAITING_COOKIE = 'portfolio_agent_request';
const MAX_LENGTH = 3000;

export function waitingCookie(query: string, origin: string) {
  const secure = origin.startsWith('https:') ? '; Secure' : '';
  const age = query ? 600 : 0;
  return `${WAITING_COOKIE}=${encodeURIComponent(query)}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;
}
export const fitsWaitingCookie = (query: string) => encodeURIComponent(query).length <= MAX_LENGTH;

export async function waitingRequest() {
  return (await cookies()).get(WAITING_COOKIE)?.value || undefined;
}
