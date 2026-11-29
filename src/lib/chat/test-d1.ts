// A D1 for tests: Node's built-in SQLite behind the part of D1's interface
// the chat's code calls (prepare, bind, run, all, batch), with the app's own
// migrations run in. D1 is SQLite, so Search's FTS5 index, the Library's
// rows and every statement behave as they do live. A batch runs in one
// transaction, so all of it applies or none, as in D1.
import { readdirSync, readFileSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

const isInput = (value: unknown): value is SQLInputValue =>
  typeof value === "string" || typeof value === "number"

/** The migrated database, and the D1-shaped wrapper over it. */
export function testD1() {
  const sqlite = new DatabaseSync(":memory:")
  for (const file of readdirSync("migrations")
    .filter((name) => name.endsWith(".sql"))
    .toSorted())
    sqlite.exec(readFileSync(`migrations/${file}`, "utf8"))

  const statement = (sql: string, params: unknown[] = []) => ({
    bind: (...values: unknown[]) => statement(sql, values),
    run: async () => {
      sqlite.prepare(sql).run(...params.filter(isInput))
      return { success: true }
    },
    all: async () => ({
      results: sqlite.prepare(sql).all(...params.filter(isInput)),
    }),
  })

  // oxlint-disable-next-line typescript/consistent-type-assertions -- a test double of the part of D1 the code calls
  const d1 = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: ReturnType<typeof statement>[]) => {
      sqlite.exec("begin")
      try {
        for (const one of statements) await one.run()
        sqlite.exec("commit")
      } catch (error) {
        sqlite.exec("rollback")
        throw error
      }
      return []
    },
  } as unknown as D1Database

  return { sqlite, d1, isInput }
}
