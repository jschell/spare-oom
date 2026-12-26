import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { ApiError } from './errors';
export interface AuthConfig {
  ACCESS_ISSUER: string;
  ACCESS_AUDIENCE: string;
  ALLOWED_SUBJECTS: string;
}
const keys = new Map<string, JWTVerifyGetKey>();
export async function authenticate(
  request: Request,
  env: AuthConfig,
  getKey?: JWTVerifyGetKey,
) {
  if (
    !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER) ||
    !env.ACCESS_AUDIENCE
  )
    throw new ApiError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Sign-in has not been configured.',
    );
  let allowed: unknown;
  try {
    allowed = JSON.parse(env.ALLOWED_SUBJECTS);
  } catch {
    throw new ApiError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Identity allowlist is not configured.',
    );
  }
  if (
    !Array.isArray(allowed) ||
    allowed.length === 0 ||
    allowed.some((s) => typeof s !== 'string')
  )
    throw new ApiError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Identity allowlist is empty.',
    );
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token)
    throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  try {
    if (!keys.has(env.ACCESS_ISSUER))
      keys.set(
        env.ACCESS_ISSUER,
        createRemoteJWKSet(
          new URL(env.ACCESS_ISSUER + '/cdn-cgi/access/certs'),
        ),
      );
    const { payload } = await jwtVerify(
      token,
      getKey ?? keys.get(env.ACCESS_ISSUER)!,
      {
        issuer: env.ACCESS_ISSUER,
        audience: env.ACCESS_AUDIENCE,
        algorithms: ['RS256'],
        requiredClaims: ['sub', 'exp', 'iat'],
      },
    );
    if (!payload.sub || !allowed.includes(payload.sub))
      throw new Error('not allowed');
    return { issuer: env.ACCESS_ISSUER, subject: payload.sub };
  } catch {
    throw new ApiError(
      401,
      'UNAUTHENTICATED',
      'Your sign-in is invalid or expired.',
    );
  }
}
