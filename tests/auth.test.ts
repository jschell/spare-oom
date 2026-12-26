import { describe, it, expect } from 'vitest';
import { generateKeyPair, exportJWK, SignJWT, createLocalJWKSet } from 'jose';
import { authenticate } from '../src/server/auth';
const env = {
  ACCESS_ISSUER: 'https://family.cloudflareaccess.com',
  ACCESS_AUDIENCE: 'wardrobe',
  ALLOWED_SUBJECTS: '["allowed"]',
};
describe('production identity boundary', () => {
  it('rejects fixture headers and unconfigured production identity', async () => {
    await expect(
      authenticate(
        new Request('https://app.test', {
          headers: { 'X-Dev-Account': 'alice' },
        }),
        env,
      ),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      authenticate(new Request('https://app.test'), {
        ...env,
        ACCESS_AUDIENCE: '',
      }),
    ).rejects.toMatchObject({ status: 503 });
  });
  it('checks signature, issuer, audience, expiry and immutable subject allowlist', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'test';
    const keys = createLocalJWKSet({ keys: [jwk] });
    async function token(
      sub = 'allowed',
      aud = 'wardrobe',
      iss = env.ACCESS_ISSUER,
      expiry = '1h',
    ) {
      return new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test' })
        .setSubject(sub)
        .setIssuer(iss)
        .setAudience(aud)
        .setIssuedAt()
        .setExpirationTime(expiry)
        .sign(privateKey);
    }
    const req = (t: string) =>
      new Request('https://app.test', {
        headers: { 'Cf-Access-Jwt-Assertion': t },
      });
    expect(await authenticate(req(await token()), env, keys)).toEqual({
      issuer: env.ACCESS_ISSUER,
      subject: 'allowed',
    });
    for (const t of [
      await token('other'),
      await token('allowed', 'other'),
      await token('allowed', 'wardrobe', 'https://other.cloudflareaccess.com'),
      await token('allowed', 'wardrobe', env.ACCESS_ISSUER, '-1h'),
    ])
      await expect(authenticate(req(t), env, keys)).rejects.toMatchObject({
        status: 401,
      });
  });
});
