import { z } from 'zod';

const envSchema = z
  .object({
    APP_ENV: z.enum(['local', 'production']).default('local'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'must be a postgres:// or postgresql:// URL',
    }),
    DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
    LOG_LEVEL: z
      .enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),
    SEED_DEMO_USERS: z.stringbool().default(false),
    SESSION_TTL_SECONDS: z.coerce.number().int().min(1).default(86_400),
  })
  .refine((env) => !(env.APP_ENV === 'production' && env.SEED_DEMO_USERS), {
    path: ['SEED_DEMO_USERS'],
    error: 'must be false when APP_ENV is production',
  })
  .transform((env) => ({
    appEnv: env.APP_ENV,
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    dbPoolMax: env.DB_POOL_MAX,
    logLevel: env.LOG_LEVEL,
    seedDemoUsers: env.SEED_DEMO_USERS,
    sessionTtlSeconds: env.SESSION_TTL_SECONDS,
  }));

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid configuration. ${problems.join('; ')}`);
}
