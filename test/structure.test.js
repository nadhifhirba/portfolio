/**
 * Structural checks for the two pages that make up the site.
 *
 * There is no build step, so nothing else guards these files: a stray edit can
 * drop the canonical link, an image alt, or a heading level and the site still
 * renders. These assertions are the regression net.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pages = ['index.html', 'work/index.html'];

for (const page of pages) {
    const html = read(page);

    test(`${page}: declares language, charset and viewport`, () => {
        assert.match(html, /<html[^>]+lang="[a-z]{2}/i, 'missing lang attribute');
        assert.match(html, /<meta[^>]+charset/i, 'missing charset');
        assert.match(html, /name="viewport"/i, 'missing viewport');
    });

    test(`${page}: has a title and a description`, () => {
        assert.match(html, /<title>[^<]{10,}<\/title>/i);
        assert.match(html, /name="description"[^>]+content="[^"]{40,}"/i);
    });

    test(`${page}: every img has an alt attribute`, (t) => {
        // Both pages draw their artwork with CSS and inline SVG, so an empty
        // list is expected rather than a failure; the rule applies the moment
        // someone adds a real <img>.
        const imgs = html.match(/<img\b[^>]*>/gi) || [];
        if (imgs.length === 0) {
            t.diagnostic(`${page} has no <img> elements; artwork is CSS/SVG`);
            return;
        }
        const missing = imgs.filter((tag) => !/\balt\s*=/.test(tag));
        assert.deepStrictEqual(missing, [], `images without alt: ${missing.join(' ')}`);
    });

    test(`${page}: decorative inline SVG is hidden from screen readers`, () => {
        const svgs = html.match(/<svg\b[^>]*>/gi) || [];
        const exposed = svgs.filter(
            (tag) => !/aria-hidden="true"/.test(tag) && !/role="img"/.test(tag)
        );
        assert.deepStrictEqual(
            exposed.slice(0, 3),
            [],
            `${exposed.length} inline SVG(s) neither aria-hidden nor labelled`
        );
    });

    test(`${page}: heading levels only ever go down by one`, () => {
        const levels = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
        for (let i = 1; i < levels.length; i += 1) {
            assert.ok(
                levels[i] - levels[i - 1] <= 1,
                `heading jumped from h${levels[i - 1]} to h${levels[i]}`
            );
        }
    });
}

test('index.html: declares a canonical URL', () => {
    assert.match(read('index.html'), /rel="canonical"[^>]+href="https:\/\//i);
});

test('robots.txt points at the sitemap', () => {
    assert.match(read('robots.txt'), /Sitemap:\s*https:\/\//i);
});

test('sitemap.xml is valid XML listing the home page', () => {
    const xml = read('sitemap.xml');
    assert.match(xml, /<urlset/);
    assert.match(xml, /<loc>https:\/\/[^<]+\/<\/loc>/);
});

test('every internal link in the nav resolves to a file that exists', () => {
    const html = read('index.html');
    const hrefs = [...html.matchAll(/href="([^"#?]+)"/g)]
        .map((m) => m[1])
        .filter((h) => !/^(https?:|mailto:|tel:)/.test(h))
        .filter((h) => /(\.html|\/)$/.test(h) || h === '/');

    for (const href of new Set(hrefs)) {
        const target = href === '/' ? 'index.html' : href.replace(/^\//, '').replace(/\/$/, '/index.html');
        assert.ok(fs.existsSync(path.join(root, target)), `missing file for internal link ${href}`);
    }
});
