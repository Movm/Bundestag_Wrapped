/**
 * Writes a static index.html per known route into dist/, each with that route's
 * title, description, canonical and Open Graph tags.
 *
 * nginx used to answer every path with the one index.html, so every shared link
 * showed the front page's preview: link-preview crawlers do not run scripts and
 * never see what the SEO component renders. Only the head differs between the
 * files; the app boots the same way from each of them.
 *
 * Runs after `vite build`, so the service worker's precache list (built from
 * dist/ during the build) does not pick these files up.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_CONFIG } from '../src/components/seo/constants.ts';
import { EDITION_PAGES, SITE_PAGES, fullTitle, mdbProfileMeta, speakerStoryMeta, weekMeta } from '../src/components/seo/route-meta.ts';
import { displaySpeakerName } from '../src/lib/speaker-profile-utils.ts';

const appRoot = path.resolve(import.meta.dirname, '..');
const dist = path.join(appRoot, 'dist');
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const escapeAttr = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Replaces the content of one fallback tag; throws if index.html no longer carries it. */
function setTag(html, pattern, value) {
  let hit = false;
  const out = html.replace(pattern, (_, before, after) => { hit = true; return `${before}${escapeAttr(value)}${after}`; });
  if (!hit) throw new Error(`index.html has no fallback tag matching ${pattern}`);
  return out;
}

const content = key => new RegExp(`(<meta data-seo-fallback (?:name|property)="${key}" content=")[^"]*(")`);

export function renderHead(template, { title, description, canonical, ogType = 'website', siteName, noIndex = false }) {
  let html = template;
  html = setTag(html, /(<title data-seo-fallback>)[^<]*(<\/title>)/, title);
  html = setTag(html, /(<link data-seo-fallback rel="canonical" href=")[^"]*(")/, canonical);
  for (const [key, value] of [
    ['description', description], ['og:title', title], ['og:description', description], ['og:type', ogType],
    ['og:site_name', siteName], ['og:url', canonical], ['twitter:title', title], ['twitter:description', description],
  ]) html = setTag(html, content(key), value);
  if (noIndex) html = html.replace('<title data-seo-fallback>', '<meta data-seo-fallback name="robots" content="noindex" />\n    <title data-seo-fallback>');
  return html;
}

/** Every route with a head of its own: site pages, plus the pages and speakers of each published edition. */
export function collectRoutes(publicDir) {
  const registry = readJson(path.join(publicDir, 'data/editions.json'));
  const routes = Object.entries(SITE_PAGES).map(([route, meta]) => ({ route, canonical: route, siteName: SITE_CONFIG.siteName, ...meta }));
  const weeks = readJson(path.join(publicDir, 'data/woche/index.json'));
  const addWeek = (route, week) => routes.push({ route, canonical: route, siteName: SITE_CONFIG.siteName, ...weekMeta(week) });
  addWeek('/woche', weeks[0]);
  for (const week of weeks) addWeek(`/woche/${week.von}`, week);
  for (const edition of registry.editions.filter(item => item.status === 'published')) {
    const manifestFile = path.join(publicDir, edition.manifestUrl.replace(/^\//, ''));
    const manifest = readJson(manifestFile);
    const dataDir = path.dirname(manifestFile);
    const siteName = manifest.title;
    const base = `/${edition.id}`;
    for (const [suffix, meta] of Object.entries(EDITION_PAGES)) {
      const route = suffix ? `${base}/${suffix}` : base;
      // The current edition's story is canonical at "/".
      const canonical = !suffix && edition.id === registry.currentEdition ? '/' : route;
      routes.push({ route, canonical, siteName, ...meta });
    }
    const index = readJson(path.join(dataDir, manifest.assets.speakerIndex));
    for (const { slug } of index.speakers ?? []) {
      const speaker = readJson(path.join(dataDir, manifest.assets.speakersBase, `${slug}.json`));
      routes.push({ route: `${base}/wrapped/${slug}`, canonical: `${base}/wrapped/${slug}`, siteName, ...speakerStoryMeta(speaker) });
      routes.push({ route: `${base}/abgeordnete/${slug}`, canonical: `${base}/abgeordnete/${slug}`, siteName, ...mdbProfileMeta(displaySpeakerName(speaker), speaker.party) });
    }
  }
  return routes;
}

function main() {
  const template = readFileSync(path.join(dist, 'index.html'), 'utf8');
  const routes = collectRoutes(path.join(appRoot, 'public'));
  for (const { route, canonical, siteName, title, description, ogType } of routes) {
    const file = path.join(dist, route, 'index.html');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, renderHead(template, {
      title: fullTitle(title, siteName), description, ogType, siteName, canonical: `${SITE_CONFIG.siteUrl}${canonical}`,
    }));
  }
  // nginx answers unknown paths with this file and status 404; the app still boots and shows its own error.
  writeFileSync(path.join(dist, '404.html'), renderHead(template, {
    title: `Seite nicht gefunden | ${SITE_CONFIG.siteName}`, description: SITE_CONFIG.defaultDescription,
    siteName: SITE_CONFIG.siteName, canonical: `${SITE_CONFIG.siteUrl}/`, noIndex: true,
  }));
  console.log(`Prerendered ${routes.length} route heads and 404.html`);
}

if (process.argv[1] === import.meta.filename) main();
