import { afterEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../helpers/pglite";

describe("PGlite test database", () => {
  const databases: Awaited<ReturnType<typeof createTestDatabase>>[] = [];

  afterEach(async () => {
    await Promise.all(databases.splice(0).map((database) => database.close()));
  });

  it("runs isolated Postgres queries without a Supabase connection", async () => {
    const database = createTestDatabase();
    databases.push(database);

    await database.exec(`
      create table marketplace_jobs (
        id text primary key,
        payload jsonb not null
      );
      insert into marketplace_jobs (id, payload)
      values ('job-test-1', '{"status":"pending","type":"delivery"}');
    `);

    const result = await database.query<{ id: string; status: string; type: string }>(`
      select id, payload ->> 'status' as status, payload ->> 'type' as type
      from marketplace_jobs
    `);

    expect(result.rows).toEqual([{ id: "job-test-1", status: "pending", type: "delivery" }]);
  });
});
