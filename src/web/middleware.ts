import { env } from 'cloudflare:workers';
import { defineMiddleware } from 'astro:middleware';
import { admitted } from './access';
import { translator } from './i18n';

const refusal = `${translator('pt-BR')('access.required')}\n${translator('en')('access.required')}\n`;

export const onRequest = defineMiddleware(async (context, next) => {
  const password = (env as unknown as Record<string, string | undefined>).DEMO_PASSWORD;
  if (await admitted(context.request.headers.get('authorization'), password)) {
    const response = await next();
    response.headers.set('x-frame-options', 'DENY');
    response.headers.set('referrer-policy', 'same-origin');
    return response;
  }
  return new Response(refusal, {
    status: 401,
    headers: { 'www-authenticate': 'Basic realm="Lastro", charset="UTF-8"', 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
});
