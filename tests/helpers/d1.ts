import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { D1Database, D1Statement } from "../../proxy/db";

export type FakeD1 = D1Database & { raw: DatabaseSync };

/** A real in-memory SQLite database with the proxy's schema, shaped like Cloudflare D1. */
export function fakeD1(): FakeD1 {
  const raw = new DatabaseSync(":memory:");
  raw.exec(readFileSync(new URL("../../proxy/schema.sql", import.meta.url), "utf8"));

  const statement = (sql: string, values: unknown[] = []): D1Statement => {
    const args = values as (string | number | null)[];
    return {
      bind: (...next) => statement(sql, next),
      first: <T>() => Promise.resolve(((raw.prepare(sql).get(...args) as T | undefined) ?? null) as T | null),
      all: <T>() => Promise.resolve({ results: raw.prepare(sql).all(...args) as T[] }),
      run: () => Promise.resolve(raw.prepare(sql).run(...args)),
    };
  };
  return { raw, prepare: (sql) => statement(sql) };
}
