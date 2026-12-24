-- Better Auth's rate limit counters (rateLimit.storage "database"), as `getMigrations` writes them for SQLite.
create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
