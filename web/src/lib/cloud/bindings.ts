// Resolves the Worker's D1 and R2 bindings; structural types avoid a runtime type package.
import { runtimeBinding } from '@/lib/runtime-env';

export type D1Result<T> = { results: T[]; meta: { changes: number } };
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<never>>;
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result<unknown>[]>;
}

export interface R2Object {
  httpMetadata?: { contentType?: string };
  size: number;
}
export interface R2ObjectBody extends R2Object {
  arrayBuffer(): Promise<ArrayBuffer>;
  body: ReadableStream;
}
export interface R2Bucket {
  put(
    key: string,
    value: Uint8Array | ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<R2Object | null>;
  get(key: string): Promise<R2ObjectBody | null>;
  head(key: string): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
}

function required<T>(name: string): T {
  const binding = runtimeBinding<T>(name);
  if (!binding) throw new Error(`${name} binding is required for cloud mode.`);
  return binding;
}

export const database = () => required<D1Database>('DB');
export const privateBucket = () => required<R2Bucket>('PRIVATE_BUCKET');
export const publicBucket = () => required<R2Bucket>('PUBLIC_BUCKET');
