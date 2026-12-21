// Reads runtime settings from Node environment variables during local development.
export function runtimeSetting(name: string) {
  return process.env[name];
}

// Node has no Worker bindings; cloud mode requires the Workers runtime.
export function runtimeBinding<T>(name: string): T | undefined {
  void name;
  return undefined;
}
