// Run with: node --test scripts/sync-abgeordnetenwatch.node-test.cjs
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  blockingCommonsTemplate,
  cleanHtmlText,
  getAllPages,
  getPoliticiansByIds,
  getWikidataImageFilenames,
  groupByMandate,
  labelProfileImage,
  mapCommonsImage,
  normalizeTakenAt,
  pickNewestImage,
  shortPersonKey,
  speakerSlug,
} = require('./sync-abgeordnetenwatch.cjs');

test('speakerSlug matches wrapped slugs across titles and German characters', () => {
  assert.equal(speakerSlug('Dr. Jörg Äcker-Müller'), 'joerg-aecker-mueller');
  assert.equal(speakerSlug('Prof. Dr. Charlotte Neuhäuser'), 'charlotte-neuhaeuser');
  assert.equal(speakerSlug('Cansın Köktürk'), 'cansin-koektuerk');
});

test('shortPersonKey ignores middle names and initials', () => {
  assert.equal(shortPersonKey('Jamila Anna Schäfer'), 'jamila-schaefer');
  assert.equal(shortPersonKey('Philip M. A. Hoffmann'), 'philip-hoffmann');
  assert.equal(shortPersonKey('Dr. Johann David Wadephul'), 'johann-wadephul');
});

test('groupByMandate supports vote and sidejob mandate shapes', () => {
  const grouped = groupByMandate([
    { id: 1, mandate: { id: 10 } },
    { id: 2, mandates: [{ id: 10 }, { id: 11 }] },
  ]);

  assert.deepEqual(grouped.get(10).map((item) => item.id), [1, 2]);
  assert.deepEqual(grouped.get(11).map((item) => item.id), [2]);
});

test('getAllPages fetches every API page and preserves order', async () => {
  const starts = [];
  const getJson = async (_endpoint, params) => {
    starts.push(params.range_start);
    const remaining = Math.max(0, 2500 - params.range_start);
    const count = Math.min(1000, remaining);
    return {
      meta: { result: { total: 2500 } },
      data: Array.from({ length: count }, (_, index) => params.range_start + index),
    };
  };

  const result = await getAllPages(getJson, 'votes');

  assert.deepEqual(starts, [0, 1000, 2000]);
  assert.equal(result.length, 2500);
  assert.equal(result[0], 0);
  assert.equal(result.at(-1), 2499);
});

test('getPoliticiansByIds batches and de-duplicates politician detail requests', async () => {
  const requestedIds = [];
  const getJson = async (_endpoint, params) => {
    const ids = params['id[in]'].slice(1, -1).split(',').map(Number);
    requestedIds.push(ids);
    return { data: ids.map((id) => ({ id, qid_wikidata: `Q${id}` })) };
  };

  const ids = [...Array.from({ length: 51 }, (_, index) => index + 1), 1, undefined];
  const politicians = await getPoliticiansByIds(getJson, ids);

  assert.deepEqual(requestedIds.map((batch) => batch.length), [50, 1]);
  assert.equal(politicians.size, 51);
  assert.equal(politicians.get(51).qid_wikidata, 'Q51');
});

test('getWikidataImageFilenames lists preferred P18 claims first and drops deprecated ones', () => {
  const entity = {
    claims: {
      P18: [
        { rank: 'normal', mainsnak: { datavalue: { value: 'Normal.jpg' } } },
        { rank: 'deprecated', mainsnak: { datavalue: { value: 'Deprecated.jpg' } } },
        { rank: 'preferred', mainsnak: { datavalue: { value: 'Preferred.jpg' } } },
      ],
    },
  };

  assert.deepEqual(getWikidataImageFilenames(entity), ['Preferred.jpg', 'Normal.jpg']);
  assert.deepEqual(getWikidataImageFilenames({ claims: { P18: [{ rank: 'deprecated' }] } }), []);
});

test('normalizeTakenAt reduces Commons date text to ISO dates or years', () => {
  assert.equal(normalizeTakenAt('2013-01-23 11:19:22'), '2013-01-23');
  assert.equal(normalizeTakenAt('2013-05-15/16'), '2013-05-15');
  assert.equal(normalizeTakenAt('07.12.2019'), '2019-12-07');
  assert.equal(normalizeTakenAt('Taken on 2 July 2020, 13:43:08'), '2020-07-02');
  assert.equal(normalizeTakenAt('15 July 2021 (according to Exif data)'), '2021-07-15');
  assert.equal(normalizeTakenAt('März 2018'), '2018-03');
  assert.equal(normalizeTakenAt('circa 2010 date QS:P,+2010-00-00T00:00:00Z/9,P1480,Q5727902'), '2010');
  assert.equal(normalizeTakenAt('2009'), '2009');
  assert.equal(normalizeTakenAt('Unknown date'), null);
  assert.equal(normalizeTakenAt(''), null);
});

test('pickNewestImage prefers the newest dated image and falls back to the first', () => {
  const preferred = { url: 'a', takenAt: '2011-05-11' };
  const newer = { url: 'b', takenAt: '2021' };
  const undated = { url: 'c' };

  assert.equal(pickNewestImage([preferred, newer, undated]), newer);
  assert.equal(pickNewestImage([undated, preferred]), preferred);
  assert.equal(pickNewestImage([undated, { url: 'd' }]), undated);
  assert.equal(pickNewestImage([{ url: 'e', takenAt: '2021-06-01' }, newer]).url, 'e');
});

test('blockingCommonsTemplate flags deletion requests and unknown authors', () => {
  assert.equal(blockingCommonsTemplate({ templates: [{ title: 'Template:Delete' }] }), 'Template:Delete');
  assert.equal(blockingCommonsTemplate({ templates: [{ title: 'Template:Unknown' }] }), 'Template:Unknown');
  assert.equal(blockingCommonsTemplate({ templates: [{ title: 'Template:Information' }] }), null);
  assert.equal(blockingCommonsTemplate({}), null);
});

test('mapCommonsImage creates generic, attributed image metadata', () => {
  const page = {
    imageinfo: [{
      url: 'https://upload.wikimedia.org/example.jpg?utm_source=commons',
      thumburl: 'https://upload.wikimedia.org/example-thumb.jpg?utm_content=thumbnail',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
      extmetadata: {
        Artist: { value: '<bdi>Erika &amp; Max Mustermann</bdi>' },
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        LicenseUrl: { value: 'http://creativecommons.org/licenses/by-sa/4.0' },
        AttributionRequired: { value: 'true' },
        DateTimeOriginal: { value: '2026-01-02' },
      },
    }],
  };

  const image = labelProfileImage(mapCommonsImage(page), 'Erika Beispiel');

  assert.equal(image.url, 'https://upload.wikimedia.org/example.jpg');
  assert.equal(image.photographer, 'Erika & Max Mustermann');
  assert.equal(image.alt, 'Porträt von Erika Beispiel.');
  assert.equal(image.takenAt, '2026-01-02');
  assert.equal(image.license, 'CC BY-SA 4.0');
  assert.equal(image.licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0');
  assert.match(image.usageNotice, /Namensnennung/);
  assert.equal(cleanHtmlText('<span>Ein&nbsp;Name</span>'), 'Ein Name');
});

test('mapCommonsImage shortens reuse notices in the author field', () => {
  const page = (extmetadata) => ({
    imageinfo: [{
      url: 'https://upload.wikimedia.org/example.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
      extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, ...extmetadata },
    }],
  });
  const notice = 'This image is a work by Wikimedia Commons user C.Suthorn. When reusing, credit me as described below. '.repeat(3);

  const withAttribution = mapCommonsImage(page({
    Artist: { value: notice },
    Attribution: { value: 'C.Suthorn / cc-by-sa-4.0 / commons.wikimedia.org (Note the three necessary links.)' },
  }));
  assert.equal(withAttribution.photographer, 'C.Suthorn / cc-by-sa-4.0 / commons.wikimedia.org');
  assert.equal(withAttribution.credit, 'C.Suthorn / cc-by-sa-4.0 / commons.wikimedia.org');

  const withoutAttribution = mapCommonsImage(page({ Artist: { value: notice } }));
  assert.equal(withoutAttribution.photographer, 'This image is a work by Wikimedia Commons user C.Suthorn');
  assert.equal(withoutAttribution.credit, 'This image is a work by Wikimedia Commons user C.Suthorn, CC BY-SA 4.0');

  const short = mapCommonsImage(page({ Artist: { value: 'Steffen Prößdorf' }, Attribution: { value: 'Datenquelle: irgendwas' } }));
  assert.equal(short.credit, 'Steffen Prößdorf, Wikimedia Commons, CC BY-SA 4.0');
});

test('mapCommonsImage does not repeat Wikimedia Commons in the credit', () => {
  const image = mapCommonsImage({
    imageinfo: [{
      url: 'https://upload.wikimedia.org/example.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
      extmetadata: {
        Artist: { value: 'Sandro Halank, Wikimedia Commons' },
        LicenseShortName: { value: 'CC BY-SA 4.0' },
      },
    }],
  });

  assert.equal(image.credit, 'Sandro Halank, Wikimedia Commons, CC BY-SA 4.0');
});
