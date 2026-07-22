import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: varchar('email', { length: 320 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    role: varchar('role', { length: 20 }).default('user').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    uniqueIndex('users_name_lower_unique').on(sql`lower(${table.name})`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_id_index').on(table.userId),
    index('sessions_expires_at_index').on(table.expiresAt),
  ],
);

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mode: varchar('mode', { length: 16 }).default('theme').notNull(),
  series: varchar('series', { length: 80 }).default('水果篇').notNull(),
  targetAge: varchar('target_age', { length: 30 }).default('3-6岁').notNull(),
  imageStyle: varchar('image_style', { length: 50 }).default('children_watercolor').notNull(),
  generateCount: integer('generate_count').default(1).notNull(),
  includeImage: boolean('include_image').default(true).notNull(),
  mainObject: varchar('main_object', { length: 100 }).default('').notNull(),
  character: varchar('character', { length: 100 }).default('').notNull(),
  topic: varchar('topic', { length: 300 }).default('').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflowRuns = pgTable(
  'workflow_runs',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 20 }).default('running').notNull(),
    mode: varchar('mode', { length: 16 }).notNull(),
    series: varchar('series', { length: 80 }),
    topic: varchar('topic', { length: 300 }).default('').notNull(),
    mainObject: varchar('main_object', { length: 100 }).default('').notNull(),
    character: varchar('character', { length: 100 }).default('').notNull(),
    targetAge: varchar('target_age', { length: 30 }).notNull(),
    imageStyle: varchar('image_style', { length: 50 }).notNull(),
    requestedCount: integer('requested_count').notNull(),
    includeImage: boolean('include_image').notNull(),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('workflow_runs_user_created_index').on(table.userId, table.createdAt),
  ],
);

export const workflowGroups = pgTable(
  'workflow_groups',
  {
    id: uuid('id').primaryKey(),
    runId: uuid('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    groupIndex: integer('group_index').notNull(),
    status: varchar('status', { length: 20 }).default('running').notNull(),
    scriptData: jsonb('script_data'),
    promptData: jsonb('prompt_data'),
    imageUrl: text('image_url'),
    imageUrls: jsonb('image_urls'),
    captionData: jsonb('caption_data'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('workflow_groups_run_group_unique').on(table.runId, table.groupIndex),
    index('workflow_groups_run_id_index').on(table.runId),
  ],
);
