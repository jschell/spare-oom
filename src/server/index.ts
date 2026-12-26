import { authenticate } from './auth';
import { handle, safe, type Env } from './app';
export default {
  async fetch(request: Request, env: Env) {
    return safe(async () => {
      const path = new URL(request.url).pathname;
      if (path === '/api/v1/health' && request.method === 'GET')
        return Response.json({ ok: true });
      const identity = await authenticate(request, env);
      if (path.startsWith('/api/')) return handle(request, env, identity);
      if (!env.ASSETS)
        return new Response('Build the application before serving.', {
          status: 503,
        });
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      );
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Referrer-Policy', 'no-referrer');
      headers.set('Cache-Control', 'private, no-store');
      return new Response(response.body, { status: response.status, headers });
    });
  },
};
