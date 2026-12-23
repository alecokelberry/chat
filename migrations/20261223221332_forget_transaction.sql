-- Nothing to run. Budget is gone from the app, but its `transaction` table and every row in it stay in the
-- database. This migration only gives drizzle-kit a snapshot without the table, so the next
-- `pnpm db:generate` doesn't write a DROP for it (docs/decisions.md, Dec 23).
SELECT 1;
