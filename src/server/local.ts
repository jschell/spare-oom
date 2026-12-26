// This entry point is NEVER imported by the production Worker.
import { handle, safe, type Env } from './app';
export default {
  async fetch(request: Request, env: Env) {
    return safe(async () => {
      if (
        !['localhost', '127.0.0.1', '[::1]'].includes(
          new URL(request.url).hostname,
        )
      )
        return new Response('Local fixtures require localhost.', {
          status: 403,
        });
      const subject = request.headers.get('X-Dev-Account') ?? 'alice';
      if (!['alice', 'bob'].includes(subject))
        return new Response('Unknown fixture.', { status: 401 });
      return handle(
        request,
        { ...env, SYNC_SECRET: 'local-fixture-only-not-a-production-secret' },
        { issuer: 'urn:spare-oom:local', subject },
        true,
      );
    });
  },
};
