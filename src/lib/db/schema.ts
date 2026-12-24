import { relations, sql } from "drizzle-orm";
import {
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { BOOK_FORMATS, CONTRIBUTOR_ROLES } from "../books/domain";

export const bookFormatEnum = pgEnum("book_format", BOOK_FORMATS);
export const contributorRoleEnum = pgEnum("contributor_role", CONTRIBUTOR_ROLES);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  passwordHash: text("password_hash").notNull(),
  ...timestamps,
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    monthlyLimit: integer("monthly_limit").notNull(),
    rateLimitPerMinute: integer("rate_limit_per_minute").notNull(),
    requestsUsed: integer("requests_used").notNull().default(0),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull().defaultNow(),
    rateWindowStart: timestamp("rate_window_start", { withTimezone: true }),
    rateWindowCount: integer("rate_window_count").notNull().default(0),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("api_keys_user_id_idx").on(table.userId),
    check("api_keys_monthly_limit_check", sql`${table.monthlyLimit} > 0`),
    check("api_keys_rate_limit_check", sql`${table.rateLimitPerMinute} > 0`),
    check("api_keys_requests_used_check", sql`${table.requestsUsed} >= 0`),
    check("api_keys_rate_window_count_check", sql`${table.rateWindowCount} >= 0`),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull().default(0),
});

export const works = pgTable(
  "works",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceKey: text("source_key").notNull().unique(),
    parentAsin: text("parent_asin"),
    title: text("title").notNull(),
    ...timestamps,
  },
  (table) => [
    index("works_parent_asin_idx").on(table.parentAsin),
  ],
);

export const series = pgTable("series", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull().unique(),
  ...timestamps,
});

export const people = pgTable("people", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull().unique(),
  ...timestamps,
});

export const editions = pgTable(
  "editions",
  {
    asin: text("asin").primaryKey(),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    format: bookFormatEnum("format").notNull(),
    description: text("description"),
    coverUrl: text("cover_url"),
    purchaseUrl: text("purchase_url").notNull(),
    source: text("source").notNull(),
    sourceUrl: text("source_url").notNull(),
    publisher: text("publisher"),
    publishedAt: date("published_at", { mode: "string" }),
    language: text("language"),
    pageCount: integer("page_count"),
    durationSeconds: integer("duration_seconds"),
    fileSize: text("file_size"),
    weightValue: doublePrecision("weight_value"),
    weightUnit: text("weight_unit"),
    dimensionsLength: doublePrecision("dimensions_length"),
    dimensionsWidth: doublePrecision("dimensions_width"),
    dimensionsHeight: doublePrecision("dimensions_height"),
    dimensionsUnit: text("dimensions_unit"),
    isbn10: text("isbn10"),
    isbn13: text("isbn13"),
    seriesId: uuid("series_id").references(() => series.id, { onDelete: "set null" }),
    seriesPosition: doublePrecision("series_position"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    index("editions_work_id_idx").on(table.workId),
    index("editions_series_id_idx").on(table.seriesId),
    check(
      "editions_page_count_check",
      sql`${table.pageCount} is null or ${table.pageCount} > 0`,
    ),
    check(
      "editions_duration_seconds_check",
      sql`${table.durationSeconds} is null or ${table.durationSeconds} > 0`,
    ),
    check(
      "editions_series_position_check",
      sql`${table.seriesPosition} is null or ${table.seriesPosition} > 0`,
    ),
  ],
);

export const editionContributors = pgTable(
  "edition_contributors",
  {
    editionAsin: text("edition_asin")
      .notNull()
      .references(() => editions.asin, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    role: contributorRoleEnum("role").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.editionAsin, table.personId, table.role] }),
    index("edition_contributors_person_id_idx").on(table.personId),
    check("edition_contributors_position_check", sql`${table.position} >= 0`),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  apiKeys: many(apiKeys),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  user: one(users, {
    fields: [apiKeys.userId],
    references: [users.id],
  }),
}));

export const worksRelations = relations(works, ({ many }) => ({
  editions: many(editions),
}));

export const seriesRelations = relations(series, ({ many }) => ({
  editions: many(editions),
}));

export const peopleRelations = relations(people, ({ many }) => ({
  credits: many(editionContributors),
}));

export const editionsRelations = relations(editions, ({ one, many }) => ({
  work: one(works, {
    fields: [editions.workId],
    references: [works.id],
  }),
  series: one(series, {
    fields: [editions.seriesId],
    references: [series.id],
  }),
  contributors: many(editionContributors),
}));

export const editionContributorsRelations = relations(editionContributors, ({ one }) => ({
  edition: one(editions, {
    fields: [editionContributors.editionAsin],
    references: [editions.asin],
  }),
  person: one(people, {
    fields: [editionContributors.personId],
    references: [people.id],
  }),
}));

export type UserRow = typeof users.$inferSelect;
export type ApiKeyRow = typeof apiKeys.$inferSelect;
export type EditionRow = typeof editions.$inferSelect;
