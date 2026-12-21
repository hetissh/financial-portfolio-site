// Emulates the D1 binding API over Node's built-in SQLite so tests exercise the real schema.
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from '../../src/lib/cloud/bindings';

export function createD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync('cloudflare/migrations/0001_init.sql', 'utf8'));

  function statement(
    sql: string,
    values: unknown[] = [],
  ): D1PreparedStatement & {
    execute(): D1Result<unknown>;
  } {
    const params = values as SQLInputValue[];
    const execute = () => {
      const prepared = sqlite.prepare(sql);
      if (/^\s*(SELECT|WITH)/i.test(sql))
        return { results: prepared.all(...params) as unknown[], meta: { changes: 0 } };
      const result = prepared.run(...params);
      return { results: [], meta: { changes: Number(result.changes) } };
    };
    return {
      bind: (...next: unknown[]) => statement(sql, next),
      first: async <T>() => (sqlite.prepare(sql).get(...params) as T | undefined) ?? null,
      all: async <T>() => execute() as D1Result<T>,
      run: async () => execute() as D1Result<never>,
      execute,
    };
  }

  const db: D1Database = {
    prepare: (sql) => statement(sql),
    // D1 batches are transactions: any failure rolls back every statement.
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((item) => (item as ReturnType<typeof statement>).execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { db, sqlite };
}
