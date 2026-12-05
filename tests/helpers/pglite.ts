import { PGlite } from "@electric-sql/pglite";

/** Creates an isolated, in-memory Postgres instance for database-focused unit tests. */
export function createTestDatabase(): PGlite {
  return new PGlite();
}
