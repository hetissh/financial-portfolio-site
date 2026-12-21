// Reads Worker bindings from the server request context and falls back to Node settings.
import { env } from 'cloudflare:workers';

export function runtimeSetting(name: string) {
  const value = (env as Record<string, unknown>)[name];
  return typeof value === 'string' ? value : process.env[name];
}

// Returns a non-text binding such as D1 or R2; callers supply the structural type.
export function runtimeBinding<T>(name: string): T | undefined {
  const value = (env as Record<string, unknown>)[name];
  return value && typeof value === 'object' ? (value as T) : undefined;
}
