import { env } from 'cloudflare:workers';
import { schemaVersion } from '../../storage/schema';

export async function GET() {
  return Response.json({ schema: await schemaVersion(env.DB) });
}
