import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sessions_expires_at_idx').on(table.expiresAt)],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priority: text('priority', { enum: ['none', 'low', 'medium', 'high'] })
      .notNull()
      .default('none'),
    completed: boolean('completed').notNull().default(false),
    // The migration declares this column COLLATE "C"; Drizzle's schema cannot express it.
    rank: text('rank').notNull(),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('tasks_user_id_rank_unique').on(table.userId, table.rank),
    check(
      'tasks_title_check',
      sql`${table.title} = btrim(${table.title}) and char_length(${table.title}) between 1 and 200`,
    ),
    check('tasks_description_check', sql`char_length(${table.description}) <= 5000`),
    check('tasks_priority_check', sql`${table.priority} in ('none', 'low', 'medium', 'high')`),
    check('tasks_rank_check', sql`char_length(${table.rank}) between 1 and 128`),
    check('tasks_version_check', sql`${table.version} > 0`),
  ],
);
