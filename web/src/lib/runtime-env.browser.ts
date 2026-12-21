// Browser stand-in for runtime settings in the Cloudflare build. Client bundles cannot import
// cloudflare:workers, and server settings must never reach the browser, so only the data source
// that the build defines publicly is known here; every other setting and binding reads as unset.
export function runtimeSetting(name: string) {
  return name === 'PORTFOLIO_DATA_SOURCE'
    ? process.env.NEXT_PUBLIC_PORTFOLIO_DATA_SOURCE
    : undefined;
}

// Browsers have no Worker bindings.
export function runtimeBinding<T>(name: string): T | undefined {
  void name;
  return undefined;
}
