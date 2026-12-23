/**
 * Public repo, public Actions logs: values that are secret but not GitHub secrets of their own (tokens inside feed URLs
 * from the FEEDS_JSON bundle, a login token fetched at run time) are registered as masks, so the runner prints *** if
 * an error message ever echoes them. Outside GitHub Actions this does nothing.
 */
export function mask(value: string | null | undefined) {
  if (!process.env.GITHUB_ACTIONS || !value || value.length < 6) return;
  for (const line of value.split(/\r?\n/)) if (line.trim()) process.stdout.write(`::add-mask::${line}\n`);
}

/** Masks the parts of a feed URL that can be a token: query values and long random-looking path segments. */
export function maskUrlSecrets(raw: string) {
  let u: URL;
  try { u = new URL(raw); } catch { return; }
  for (const [, v] of u.searchParams) if (v.length >= 8) mask(v);
  for (const seg of u.pathname.split('/')) if (seg.length >= 16 && /\d/.test(seg) && /[a-z]/i.test(seg)) mask(seg);
  if (u.username || u.password) mask(`${u.username}:${u.password}`);
}
