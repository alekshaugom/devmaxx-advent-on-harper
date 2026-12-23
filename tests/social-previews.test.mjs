import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { load } from 'cheerio';

const origin = 'https://2026.devmaxx-advent.harperfabric.com';
const pages = [['hub/web', '/']];
for (const dir of readdirSync('examples')) {
  const match = /^day-(\d+)-/.exec(dir);
  if (match) pages.push([`examples/${dir}/web`, `/day/${Number(match[1])}/`]);
}

test('Open Graph and X share the same local preview under 200 KB', () => {
  for (const [web, prefix] of pages) {
    const html = readFileSync(`${web}/index.html`, 'utf8');
    const $ = load(html);
    const image = $('meta[property="og:image"]').attr('content');
    assert.ok(image, web);
    assert.ok(image.startsWith(origin + prefix), web);
    assert.equal($('meta[name="twitter:image"]').attr('content'), image, web);
    assert.equal($('meta[property="og:image:type"]').attr('content'), 'image/jpeg', web);
    const data = readFileSync(web + '/' + image.slice((origin + prefix).length));
    assert.ok(data.length < 200_000, image);
    assert.equal(data.readUInt16BE(0), 0xffd8, image);
    assert.equal(data.readUInt16BE(data.length - 2), 0xffd9, image);
  }
});
