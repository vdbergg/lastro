const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

function passwordIn(authorization: string | null): string | null {
  const [scheme, encoded] = authorization?.split(' ') ?? [];
  if (scheme !== 'Basic' || !encoded) return null;
  try {
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));
    return decoded.slice(decoded.indexOf(':') + 1);
  } catch {
    return null;
  }
}

export async function admitted(authorization: string | null, password: string | undefined): Promise<boolean> {
  if (!password) return true;
  const given = passwordIn(authorization);
  if (given === null) return false;
  const [expected, received] = await Promise.all([digest(password), digest(given)]);
  return expected.reduce((difference, byte, index) => difference | (byte ^ received[index]), 0) === 0;
}
