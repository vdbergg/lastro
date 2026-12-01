import type { AstroCookies } from 'astro';
import type { SqlDatabase } from '../storage/database';
import { findSession, type Session } from '../storage/sessions';

const SESSION_COOKIE = 'lastro_session';

export async function currentSession(db: SqlDatabase, cookies: AstroCookies, now: Date): Promise<Session | null> {
  const id = cookies.get(SESSION_COOKIE)?.value;
  return id ? findSession(db, id, now) : null;
}

export function keepSession(cookies: AstroCookies, session: Session, secure: boolean): void {
  cookies.set(SESSION_COOKIE, session.id, { path: '/', httpOnly: true, sameSite: 'lax', secure, expires: new Date(session.expiresAt) });
}

export function dropSession(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE, { path: '/' });
}
