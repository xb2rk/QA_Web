import { z } from 'zod';

export type EnvSource = Record<string, string | undefined>;

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

export const appEnvSchema = z.enum(['development', 'test', 'production']);

export type AppEnv = z.infer<typeof appEnvSchema>;

const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.url().optional(),
);

const allowedOrigins = z
  .preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().optional(),
  )
  .transform((value) =>
    value
      ? [
          ...new Set(
            value
              .split(',')
              .map((entry) => entry.trim())
              .filter(Boolean)
              .map((entry) => {
                try {
                  return new URL(entry).origin;
                } catch {
                  return entry;
                }
              }),
          ),
        ]
      : [],
  );

export const apiEnvSchema = z
  .object({
    APP_ENV: appEnvSchema.default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    PUBLIC_APP_URL: z.url(),
    ALLOWED_ORIGINS: allowedOrigins,
    DATABASE_URL: z.string().min(1).startsWith('mysql://'),
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    GOOGLE_REDIRECT_URI: optionalUrl,
    ALLOWED_EMAIL_DOMAIN: z.string().min(1).default('garena.vn'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
    AUTH_COOKIE_SECURE: booleanString,
    DEV_AUTH_ENABLED: booleanString,
    DEBUG_TOOLS_ENABLED: booleanString,
    OPENAPI_ENABLED: booleanString,
    STORAGE_DRIVER: z.enum(['local']).default('local'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('.local/storage'),
    WEB_DIST_DIR: optionalString,
  })
  .superRefine((env, ctx) => {
    const addIssue = (path: string, message: string) => {
      ctx.addIssue({ code: 'custom', path: [path], message });
    };

    if (env.APP_ENV === 'production') {
      if (!env.AUTH_COOKIE_SECURE) {
        addIssue('AUTH_COOKIE_SECURE', 'Production bắt buộc bật cookie Secure.');
      }
      if (env.DEV_AUTH_ENABLED) {
        addIssue('DEV_AUTH_ENABLED', 'Production không được bật đăng nhập dev.');
      }
      if (env.DEBUG_TOOLS_ENABLED) {
        addIssue('DEBUG_TOOLS_ENABLED', 'Production không được bật công cụ debug.');
      }
      if (env.OPENAPI_ENABLED) {
        addIssue('OPENAPI_ENABLED', 'Production không được bật tài liệu OpenAPI.');
      }
      if (!env.GOOGLE_CLIENT_ID) {
        addIssue('GOOGLE_CLIENT_ID', 'Production bắt buộc cấu hình Google OIDC.');
      }
      if (!env.GOOGLE_CLIENT_SECRET) {
        addIssue('GOOGLE_CLIENT_SECRET', 'Production bắt buộc cấu hình Google OIDC.');
      }
      if (!env.PUBLIC_APP_URL.startsWith('https://')) {
        addIssue('PUBLIC_APP_URL', 'Production bắt buộc HTTPS.');
      }
      if (env.GOOGLE_REDIRECT_URI && !env.GOOGLE_REDIRECT_URI.startsWith('https://')) {
        addIssue('GOOGLE_REDIRECT_URI', 'Production bắt buộc HTTPS.');
      }
    }

    for (const origin of env.ALLOWED_ORIGINS) {
      let parsed: URL | null;
      try {
        parsed = new URL(origin);
      } catch {
        parsed = null;
      }
      if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
        addIssue('ALLOWED_ORIGINS', `Origin không hợp lệ trong ALLOWED_ORIGINS: ${origin}`);
      } else if (env.APP_ENV === 'production' && parsed.protocol !== 'https:') {
        addIssue('ALLOWED_ORIGINS', 'Production bắt buộc mọi ALLOWED_ORIGINS dùng HTTPS.');
      }
    }

    const hasClientId = Boolean(env.GOOGLE_CLIENT_ID);
    const hasClientSecret = Boolean(env.GOOGLE_CLIENT_SECRET);
    if (hasClientId !== hasClientSecret) {
      addIssue(
        'GOOGLE_CLIENT_SECRET',
        'Phải cấu hình đồng thời GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET.',
      );
    }
  })
  .transform((env) => ({
    ...env,
    GOOGLE_REDIRECT_URI:
      env.GOOGLE_REDIRECT_URI ??
      `${env.PUBLIC_APP_URL.replace(/\/$/, '')}/api/v1/auth/google/callback`,
    ALLOWED_EMAIL_DOMAIN: env.ALLOWED_EMAIL_DOMAIN.trim().toLowerCase().replace(/^@/, ''),
  }));

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const webEnvSchema = z.object({
  VITE_ENABLE_DEBUG: booleanString,
  VITE_API_BASE_URL: z.string().min(1).default('/api/v1'),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

export class ConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Cấu hình môi trường không hợp lệ:\n${issues.map((issue) => `- ${issue}`).join('\n')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

function assertValid<T>(result: z.ZodSafeParseResult<T>): T {
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`),
    );
  }
  return result.data;
}

export function loadApiEnv(source: EnvSource): ApiEnv {
  return assertValid(apiEnvSchema.safeParse(source));
}

export function loadWebEnv(source: EnvSource): WebEnv {
  return assertValid(webEnvSchema.safeParse(source));
}
