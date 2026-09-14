import assert from './assert.js';

/** Follow the actual stylesheet's local font references in source and installed consumers. */
export async function inspectUiFonts(origin) {
  const css = await (await fetch(`${origin}/style.css`)).text();
  assert.doesNotMatch(css, /@import|url\(['"]?https?:/i);
  const paths = [...new Set([...css.matchAll(/url\(['"]?(\/fonts\/[^)'"\s]+)['"]?\)/g)].map((match) => match[1]))];
  assert.equal(paths.length, 5, 'All four design families are packaged, including the separate interface weight.');
  for (const path of paths) {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 200, `${path} resolves from the same local server.`);
    assert.match(response.headers.get('content-type'), /^font\/woff2/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 4).toString(), 'wOF2', 'A font request must not receive an HTML fallback.');
    assert.ok(bytes.length > 1000);
  }
  assert.equal((await fetch(`${origin}/fonts/`)).status, 401, 'The font directory is not mounted.');
  assert.equal((await fetch(`${origin}/fonts/private.txt`)).status, 401, 'Only named assets are public.');
}
