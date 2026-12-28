// Reads the LinkedIn app settings; the feature stays unavailable until every one is present.
import { runtimeSetting } from '@/lib/runtime-env';

export const linkedinCallbackPath = '/admin/api/integrations/linkedin/callback/';

/**
 * Returns undefined when a setting is missing or unusable, so the admin can say so instead of
 * failing. The callback sits under /admin and requires a signed-in cloud admin, and must match the
 * redirect URI registered with the LinkedIn app exactly.
 */
export function linkedinConfig() {
  const clientId = runtimeSetting('LINKEDIN_CLIENT_ID');
  const clientSecret = runtimeSetting('LINKEDIN_CLIENT_SECRET');
  const tokenKey = runtimeSetting('LINKEDIN_TOKEN_KEY');
  const adminOrigin = runtimeSetting('ADMIN_ORIGIN');
  if (!clientId || !clientSecret || !tokenKey || !adminOrigin) return;
  // 32 random bytes in base64 (`openssl rand -base64 32`), for AES-256-GCM.
  if (!/^[A-Za-z0-9+/]{43}=$/.test(tokenKey) || !URL.canParse(adminOrigin)) return;
  const { origin, protocol } = new URL(adminOrigin);
  if (protocol !== 'https:') return;
  return { clientId, clientSecret, tokenKey, redirectUri: `${origin}${linkedinCallbackPath}` };
}
