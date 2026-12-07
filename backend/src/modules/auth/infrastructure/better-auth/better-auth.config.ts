import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { twoFactor } from 'better-auth/plugins';
import type { PrismaService } from '../../../../shared/database/prisma.service';

type SocialProviders = Record<string, { clientId: string; clientSecret: string }>;

const WEEK_S = 60 * 60 * 24 * 7;
const DAY_S = 60 * 60 * 24;

export function authBaseUrl(env = process.env): string | undefined {
  return env.BETTER_AUTH_URL || env.FRONTEND_URL;
}

/** Google sign-in when its client is configured. */
function socialProviders(env = process.env): SocialProviders | undefined {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return undefined;
  return { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } };
}

function trustedOrigins(env = process.env): string[] | undefined {
  const origins = [...new Set([authBaseUrl(env), env.FRONTEND_URL].filter((x): x is string => Boolean(x)))];
  return origins.length > 0 ? origins : undefined;
}

/** Email/password with 2FA, optional Google, 7-day sessions, secure cookies in production. */
export function createBetterAuth(prisma: PrismaService) {
  const production = process.env.NODE_ENV === 'production';
  return betterAuth({
    appName: 'Converge',
    baseURL: authBaseUrl(),
    trustedOrigins: trustedOrigins(),
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    basePath: '/api/auth',
    socialProviders: socialProviders(),
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    user: { additionalFields: { onboardingCompleted: { type: 'boolean', required: false, defaultValue: false } } },
    emailAndPassword: { enabled: true },
    session: { expiresIn: WEEK_S, updateAge: DAY_S, cookieCache: { enabled: true, maxAge: 5 * 60 } },
    advanced: {
      useSecureCookies: production,
      defaultCookieAttributes: { sameSite: 'lax' as const, httpOnly: true, secure: production },
    },
    plugins: [twoFactor({ issuer: 'Converge' })],
  });
}
