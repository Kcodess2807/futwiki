// Pulls real flags and official logos, and writes public/flags.webp, public/marks/*, data/flags.json and data/marks.json.
//   node scripts/pull-marks.cjs <folder holding node_modules/playwright-core> <folder to keep downloads in>
// Flags: each FIFA member's country on Wikidata (CC0), then its flag file on Wikimedia Commons.
// Logos: the "logo image" (P154) Wikidata gives for a body or competition. Only files Commons hosts are used; their licence is recorded.
// Logos are trade marks of their owners whatever the copyright says. Run by hand; the output is committed so the site builds offline.
const fs = require('fs'), path = require('path');
const [tools, cache] = process.argv.slice(2);
const { chromium } = require(path.join(tools, 'node_modules/playwright-core'));
const ROOT = path.join(__dirname, '..'), J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const UA = { 'User-Agent': 'football-atlas-build/0.1' }, TODAY = new Date().toISOString().slice(0, 10);
const ask = async (query) => {
  const r = await fetch('https://query.wikidata.org/sparql?' + new URLSearchParams({ query, format: 'json' }), { headers: UA });
  if (!r.ok) throw new Error('Wikidata answered ' + r.status);
  return (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
};
const nameOf = (u) => decodeURIComponent(u.split('/').pop());
const page = (file) => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file.replace(/ /g, '_'));
async function get(file, width) { // cached, a few at a time, patient with "slow down"
  const to = path.join(cache, (width ? width + '-' : '') + file.replace(/[^\w.-]/g, '_') + (width && !/\.png$/i.test(file) ? '.png' : ''));
  if (fs.existsSync(to)) return fs.readFileSync(to);
  for (let go = 0; go < 7; go++) {
    const r = await fetch('https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(file) + (width ? '?width=' + width : ''), { headers: UA });
    if (r.ok) { const d = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(to, d); return d; }
    if (r.status !== 429 && r.status < 500) throw new Error(file + ': ' + r.status);
    await new Promise((s) => setTimeout(s, Math.max(+(r.headers.get("retry-after") ?? 0) * 1000, 12000 * (go + 1))));
  }
  throw new Error(file + ': gave up');
}
const pool = async (items, n, fn) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; };

// A member whose flag in football is not simply its country's flag, or where Wikidata's choice could not be checked against FIFA:
// left without a flag here, and listed in docs/data-gaps.md.
const UNSURE = {
  AFG: 'Wikidata gives the flag of the current government; the national team has been shown under the earlier tricolour',
  TPE: 'plays as Chinese Taipei under its own football flag',
  NCL: 'Wikidata gives two flags',
};
const PICK = { ENG: 'Flag of England.svg', SCO: 'Flag of Scotland.svg', WAL: 'Flag of Wales.svg', NIR: 'Flag of Northern Ireland (1953–1972).svg', TAH: 'Flag of French Polynesia.svg' };
const CONF = { 'conf:uefa': 'UEFA', 'conf:conmebol': 'CONMEBOL', 'conf:concacaf': 'CONCACAF', 'conf:caf': 'Confederation of African Football', 'conf:afc': 'Asian Football Confederation', 'conf:ofc': 'Oceania Football Confederation' };
// Files Wikidata gives that are not the competition's own current logo: the AFC's old one, and one made for a single year.
const NOT_ITS_LOGO = ['comp:womens-asian-cup', 'comp:fifa-intercontinental-cup'];
const COLS = 15, W = 256, H = 170;

(async () => {
  fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(path.join(ROOT, 'public/marks'), { recursive: true });
  // ---- flags
  const assoc = J('associations.json');
  const rows = await ask('SELECT ?code ?cLabel ?flag (COUNT(?t) AS ?n) WHERE { ?t wdt:P3441 ?code . { ?t wdt:P1532 ?c } UNION { ?t wdt:P17 ?c } ?c wdt:P41 ?flag . FILTER NOT EXISTS { ?c wdt:P576 ?gone } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } GROUP BY ?code ?cLabel ?flag');
  const plain = (s) => s.toLowerCase().replace(/^the /, '').replace(/^people's republic of /, '').replace(/^republic of the /, '').replace(/^democratic republic of the /, 'dr ');
  const chosen = [];
  for (const a of assoc) {
    if (UNSURE[a.fifaCode]) continue;
    const mine = rows.filter((r) => r.code === a.fifaCode).sort((x, y) => y.n - x.n);
    const named = mine.find((r) => plain(r.cLabel) === plain(a.name)), clear = mine.length === 1 || +mine[0]?.n > 3 * +(mine[1]?.n ?? 0) ? mine[0] : undefined;
    const hit = PICK[a.fifaCode] ?? nameOf((named ?? clear ?? {}).flag ?? '');
    if (!hit) { console.log('no flag settled for', a.fifaCode, a.name, mine.map((m) => m.cLabel).join('/')); continue; }
    chosen.push({ code: a.fifaCode, file: hit });
  }
  const pngs = await pool(chosen, 2, (c) => get(c.file, 330));
  // ---- one sheet of flags, each stretched to fill its cell; its true shape is kept beside it
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage();
  const sheet = await p.evaluate(async ([list, COLS, W, H]) => {
    const c = document.createElement('canvas'); c.width = COLS * W; c.height = Math.ceil((list.length + 1) / COLS) * H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const shape = [];
    for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); shape.push(+(im.width / im.height).toFixed(3)); g.drawImage(im, (i % COLS) * W, Math.floor(i / COLS) * H, W, H); }
    g.fillStyle = '#eef0ee'; g.fillRect((list.length % COLS) * W, Math.floor(list.length / COLS) * H, W, H); // plain cloth for a member without a settled flag
    return [c.toDataURL('image/webp', 0.92), shape, c.height / H];
  }, [pngs.map((d) => 'data:image/png;base64,' + d.toString('base64')), COLS, W, H]);
  fs.writeFileSync(path.join(ROOT, 'public/flags.webp'), Buffer.from(sheet[0].split(',')[1], 'base64'));
  fs.writeFileSync(path.join(ROOT, 'data/flags.json'), JSON.stringify({ asOf: TODAY, cols: COLS, rows: sheet[2], blank: chosen.length, unsure: UNSURE,
    flags: Object.fromEntries(chosen.map((c, i) => [c.code, { at: i, shape: sheet[1][i], source: page(c.file) }])) }, null, 1) + '\n');
  // ---- logos
  const nodes = [...J('bodies.json'), ...J('confederations.json'), ...J('competitions.json').filter((c) => c.scope !== 'domestic')];
  const title = (n) => CONF[n.id] ?? decodeURIComponent((JSON.stringify(n).match(/https:\/\/en\.wikipedia\.org\/wiki\/[^"#]+/) ?? [''])[0].split('/wiki/')[1] ?? '').replace(/_/g, ' ');
  const titled = nodes.map((n) => ({ id: n.id, title: title(n) })).filter((t) => t.title && !NOT_ITS_LOGO.includes(t.id));
  const found = await ask(`SELECT ?title ?logo WHERE { VALUES ?title { ${titled.map((t) => JSON.stringify(t.title) + '@en').join(' ')} } ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . ?item wdt:P154 ?logo }`);
  const logos = [];
  for (const t of titled) {
    // A title can belong to one season's page; a logo is only taken from the page of the body or competition itself. Photographs are not logos.
    const f = found.filter((r) => r.title === t.title && !/^\d{4}/.test(t.title)).map((r) => nameOf(r.logo)).filter((n) => /\.(svg|png)$/i.test(n))
      .sort((a, b) => /\.svg$/i.test(b) - /\.svg$/i.test(a) || a.localeCompare(b))[0];
    if (f) logos.push({ id: t.id, file: f });
  }
  const info = await (await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'LicenseShortName', titles: logos.map((l) => 'File:' + l.file).join('|') }), { headers: UA })).json();
  const licence = Object.fromEntries(Object.values(info.query.pages).map((p) => [p.title.replace(/^File:/, ''), p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value ?? null]));
  const marks = {};
  await pool(logos, 1, async (l) => { // originals are served slowly: one at a time, and a logo that will not come is left out
    const d = await get(l.file).catch((e) => console.log('left out:', e.message));
    if (!d) return;
    const ext = path.extname(l.file).toLowerCase(), name = l.id.replace(/^\w+:/, '') + ext;
    if (d.length > 400_000) return console.log('too heavy, skipped:', l.file);
    fs.writeFileSync(path.join(ROOT, 'public/marks', name), d);
    marks[l.id] = { file: 'marks/' + name, licence: licence[l.file.replace(/_/g, ' ')] ?? null, source: page(l.file), asOf: TODAY };
  });
  fs.writeFileSync(path.join(ROOT, 'data/marks.json'), JSON.stringify(Object.fromEntries(Object.entries(marks).sort()), null, 1) + '\n');
  console.log(chosen.length, 'flags of', assoc.length, '|', Object.keys(marks).length, 'logos |', (fs.statSync(path.join(ROOT, 'public/flags.webp')).size / 1e6).toFixed(2), 'MB sheet');
  await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
