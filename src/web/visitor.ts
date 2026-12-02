import type { AstroCookies } from 'astro';

const VISITOR_COOKIE = 'lastro_visitor';
const MONTH_S = 60 * 60 * 24 * 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function visitorId(cookies: AstroCookies, secure: boolean): string {
  const known = cookies.get(VISITOR_COOKIE)?.value;
  if (known && UUID.test(known)) return known;
  const id = crypto.randomUUID();
  cookies.set(VISITOR_COOKIE, id, { path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: MONTH_S });
  return id;
}
