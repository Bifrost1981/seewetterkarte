/* Browser-Test der App. Aufruf: node tests/app.test.mjs <Ordner mit Paketen> [Ordner fuer Bilder]
   Braucht Playwright (NODE_PATH oder PLAYWRIGHT_ORDNER). Das Netz wird nachgebildet, die Uhr steht kurz nach dem Bau der Pakete. */
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire(process.env.PLAYWRIGHT_ORDNER || import.meta.url)('playwright');
const DOCS = new URL('../docs/', import.meta.url).pathname, DATEN = process.argv[2], BILD = process.argv[3];
const typ = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
let serverAn = true, aufSeite = false, seiteFragt = 0;
const srv = http.createServer((q, a) => {
  if (!serverAn) return q.socket.destroy();
  if (q.url.includes('/daten/')) { seiteFragt++; const f = path.join(DATEN, q.url.split('/daten/')[1].split('?')[0]); if (!aufSeite || !fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'content-type': f.endsWith('.gz') ? 'application/gzip' : typ.json }); return a.end(fs.readFileSync(f)); }
  const n = q.url.split('?')[0].replace(/^\/seewetterkarte\//, '') || 'index.html', p = path.join(DOCS, n);
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': typ[p.split('.').pop()] || 'application/octet-stream' }); a.end(fs.readFileSync(p));
}).listen(0); await new Promise(r => srv.once('listening', r));
const URL0 = `http://localhost:${srv.address().port}/seewetterkarte/`;
const erzeugt = Date.parse(JSON.parse(fs.readFileSync(DATEN + '/stand.json')).erzeugt);

let n = 0, schlecht = 0; const ok = (b, t, x = '') => { n++; if (!b) schlecht++; console.log((b ? 'ok    ' : 'FEHLER') + ' ' + t + (x !== '' ? '  [' + x + ']' : '')); };
const br = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
/* netz: 'an' | 'aus' | 'kaputt' (Daten beschaedigt) | 'abbruch' (halbe Datei); aendere: Beschreibung umschreiben */
async function auf({ zeit = erzeugt + 36e5, speicher, hash = '', w = 390, h = 780, netz = 'an', ctx, reduziert = false } = {}) {
  const neu = !ctx; ctx ??= await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: reduziert ? 'reduce' : 'no-preference', timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  if (neu) {
    ctx.netz = netz; ctx.anfragen = []; ctx.aendere = null;
    await ctx.route('https://raw.githubusercontent.com/**', r => {
      const p = r.request().url().split('/daten/daten/')[1]; ctx.anfragen.push(p);
      if (ctx.netz === 'aus') return r.abort();
      const f = path.join(DATEN, p); if (!fs.existsSync(f)) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
      let b = fs.readFileSync(f);
      if (p.endsWith('.json') && ctx.aendere) b = Buffer.from(JSON.stringify(ctx.aendere(JSON.parse(b))));
      if (p.endsWith('.gz') && ctx.netz === 'kaputt') { b = Buffer.from(b); b[5000] ^= 255; }
      if (p.endsWith('.gz') && ctx.netz === 'abbruch') b = b.subarray(0, b.length >> 1);
      return r.fulfill({ status: 200, body: b, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' } });
    });
  }
  const p = await ctx.newPage(); p.fehler = [];
  p.on('pageerror', e => p.fehler.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && p.fehler.push(m.text()));
  await p.clock.install({ time: zeit });
  if (speicher) await p.addInitScript(s => localStorage.getItem('swk:einstellungen') ?? localStorage.setItem('swk:einstellungen', s), JSON.stringify(speicher));
  await p.goto(URL0 + hash); return p;
}
const bereit = (p, id) => p.waitForFunction(i => window.swk?.D && (!i || swk.D.id === i) && document.getElementById('lade').style.display === 'none', id, { timeout: 60000 });
const bild = async (p, name) => { if (BILD) { await p.waitForTimeout(600); await p.screenshot({ path: `${BILD}/${name}.png` }); } };
const txt = (p, s) => p.textContent(s);

/* 1 Erster Start, Werte gleich der Quelle */
let p = await auf(); await bereit(p, 'kanaren');
ok(await p.evaluate(() => Math.abs(swk.D.t0 + swk.S.t * 36e5 - Date.now()) < 60e3), 'startet bei „jetzt“');
ok(await p.isHidden('#hinweis'), 'frische Daten: kein Hinweis');
ok(await p.evaluate(() => Math.abs(document.getElementById('skala').getBoundingClientRect().top - document.getElementById('karte').getBoundingClientRect().bottom) < 1), 'Farbskala unter der Karte');
for (const id of ['kanaren', 'w-ostsee']) {
  const q = id === 'kanaren' ? p : await auf({ hash: '#' + id }); await bereit(q, id);
  const u = await import('zlib'); const alle = {};
  for (const t of ['wetter', 'strom']) { const k = JSON.parse(fs.readFileSync(`${DATEN}/${id}/${t}.json`)); alle[t] = [k, u.gunzipSync(fs.readFileSync(`${DATEN}/${id}/${k.datei}`))]; }
  const quelle = (t, g, f, zi, i, j) => { const [k, b] = alle[t], G = k.gitter[g], e = k.gruppen[g].felder[f], m = G.ny * G.nx, N = m * k.gruppen[g].zeiten.length; let v = 0; for (let z = 0; z <= zi; z++) { const q = z * m + i * G.nx + j; v = (v + (b[e.ab + q] | b[e.ab + N + q] << 8)) & 65535; } v = v << 16 >> 16; return v === -32768 ? NaN : v * e.faktor; };
  let max = 0, zahl = 0, fehlt = 0;
  for (const [t, g, f] of [['wetter', 'wind', 'u'], ['wetter', 'wind', 'v'], ['wetter', 'wind', 'boeen'], ['wetter', 'welle', 'hoehe'], ['wetter', 'welle', 'periode'], ['wetter', 'duenung', 'hoehe'], ['wetter', 'temperatur', 'wasser'], ['strom', 'strom', 'u'], ['strom', 'strom', 'v']]) {
    const k = alle[t][0], G = k.gitter[g], Z = k.gruppen[g].zeiten;
    for (let r = 0; r < 25; r++) { const zi = r * 7919 % Z.length, i = r * 104729 % G.ny, j = r * 1299709 % G.nx, soll = quelle(t, g, f, zi, i, j);
      const ist = await q.evaluate(([g, f, z, la, lo]) => swk.wert(g, f, la, lo, (Date.parse(z) - swk.D.t0) / 36e5), [g, f, Z[zi], G.sued + i * G.schritt, G.west + j * G.schritt]);
      if (soll !== soll) { if (ist !== ist) fehlt++; else max = 99; } else { max = Math.max(max, ist === ist ? Math.abs(ist - soll) : 99); zahl++; } }
  }
  ok(max < 1e-3, `${id}: Kartenwerte gleich Paketwerten`, `${zahl} Werte, ${fehlt} richtig leer, max. Abweichung ${max.toExponential(1)}`);
  ok(!q.fehler.length, `${id}: keine Fehler`, q.fehler.join('; ')); if (q !== p) await q.context().close();
}

/* 2 Alle Ebenen, Reviere, Modi */
for (const id of ['kanaren', 'w-ostsee']) for (const modus of ['tag', 'daemmer', 'nacht']) {
  const q = await auf({ hash: '#' + id, speicher: { modus } }); await bereit(q, id); const farben = [];
  for (const e of ['wind', 'boeen', 'welle', 'duenung', 'strom', 'steil', 'wasser']) {
    await q.click(`#ebenen [data-e=${e}]`); await q.waitForTimeout(120); await bild(q, `${id}-${modus}-${e}`);
    farben.push(await q.evaluate(() => { const c = document.getElementById('cF'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, s = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; s = (s * 31 + d[i - 1]) >>> 0; } return n > 500 ? s : 0; }));
  }
  ok(farben.every(Boolean) && new Set(farben).size === 7 && !q.fehler.length, `${id} ${modus}: sieben Ebenen gezeichnet`, q.fehler.join('; ')); await q.context().close();
}

/* 3 Bedienung */
await p.evaluate(() => swk.setT(30)); await p.waitForTimeout(100);
const ms = await p.evaluate(async () => { const t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); swk.setT(30 + i * .7); await new Promise(r => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); })); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[37]; });
ok(ms < 100, 'Zeitschritt unter 100 ms (95 %)', ms.toFixed(0) + ' ms');
await p.mouse.click(120, 200); const pt = await p.evaluate(() => swk.S.p); await p.click('#punkt'); ok(/Wind.*Böen.*Welle/s.test(await txt(p, '#lPunkt')), 'Punktblatt'); await bild(p, 'punkt'); await p.click('#dPunkt .zu');
await p.click('#bMenu'); await p.check('#oUtc'); await bild(p, 'menue'); await p.click('#dMenu .zu'); ok(await p.evaluate(() => document.getElementById('uhr').textContent.includes(new Date(Math.round((swk.D.t0 + swk.S.t * 36e5) / 6e4) * 6e4).toISOString().slice(11, 14))), 'UTC umschaltbar', await txt(p, '#uhr'));
await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);

/* 4 Flugmodus: App und Vorhersage ohne Netz und ohne Server */
const c = p.context(); c.netz = 'aus'; serverAn = false; await p.close(); await new Promise(r => setTimeout(r, 200));
let o = await auf({ ctx: c, zeit: erzeugt + 5 * 36e5 }); await bereit(o, 'kanaren').catch(() => {});
ok(await o.evaluate(() => !!window.swk?.D), 'Flugmodus: gespeichertes Revier öffnet'); ok(JSON.stringify(await o.evaluate(() => swk.S.p)) === JSON.stringify(pt.map(v => +v.toFixed(4))), 'Punkt bleibt gemerkt');
for (const e of ['welle', 'strom', 'wasser']) await o.click(`#ebenen [data-e=${e}]`); ok(!o.fehler.length, 'Flugmodus ohne Fehler', o.fehler.join('; '));
ok(await o.evaluate(() => document.fonts.ready.then(() => document.fonts.check('600 16px "Barlow Semi Condensed"'))), 'Schrift offline');
await o.click('#revier'); await o.waitForTimeout(300); await bild(o, 'reviere'); ok((await o.locator('.rev').count()) === 14 && /Gespeichert/.test(await txt(o, '#reviere')) && /Nicht gespeichert, rund 2 MB|Nicht gespeichert, rund 3 MB/.test(await txt(o, '#reviere')), 'Revierliste nennt Speicherstand');
await o.click('[data-r="w-ostsee"]'); await o.waitForSelector('#bNochmal:not([hidden])'); await bild(o, 'kein-netz'); ok(/noch nicht gespeichert|nicht geladen/.test(await txt(o, '#ladetext')), 'nicht gespeichert + kein Netz: klarer Zustand', await txt(o, '#ladetext')); await o.close();

/* 5 Veraltet und abgelaufen */
o = await auf({ ctx: c, zeit: erzeugt + 30 * 36e5, hash: '#kanaren' }); await bereit(o); await o.waitForSelector('#hinweis:not([hidden])'); await bild(o, 'veraltet'); ok(/vor 30 Stunden/.test(await txt(o, '#hinweis')), 'veraltet: Hinweis', await txt(o, '#hinweis')); await o.close();
o = await auf({ ctx: c, zeit: erzeugt + 12 * 864e5, hash: '#kanaren' }); await bereit(o); await o.waitForSelector('#hinweis:not([hidden])'); ok(/abgelaufen/.test(await txt(o, '#hinweis')), 'abgelaufen: Hinweis', await txt(o, '#hinweis')); await o.close();

/* 6 Seewetter räumt fremde Caches ab: die Karte muss es überstehen */
serverAn = false; o = await auf({ ctx: c, hash: '#kanaren' }); await bereit(o); await o.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); }); await o.reload(); await bereit(o); ok(true, 'übersteht das Aufräumen der Nachbar-Apps'); await o.close(); serverAn = true; c.netz = 'an';

/* 7 Erneuern: ohne Nachfrage, mit Nachfrage, ohne Änderung */
const spaeter = (k) => { for (const t of ['wetter', 'strom']) k[t].erzeugt = new Date(erzeugt + 6 * 36e5).toISOString().slice(0, 16) + 'Z'; return k; };
c.anfragen.length = 0; o = await auf({ ctx: c, hash: '#kanaren' }); await bereit(o); await o.waitForTimeout(500); ok(c.anfragen.length === 1, 'nichts Neues: nur eine kleine Anfrage', c.anfragen.join()); await o.close();
/* neue Vorhersage nachbilden: Wetterdatei unter anderem Namen mit passender Prüfsumme */
const zl = await import('zlib'), cr = await import('crypto'), k0 = JSON.parse(fs.readFileSync(DATEN + '/kanaren.json')), roh = zl.gzipSync(zl.gunzipSync(fs.readFileSync(`${DATEN}/kanaren/${k0.wetter.datei}`)), { level: 1 }), nd = `wetter-${cr.createHash('sha256').update(roh).digest('hex').slice(0, 10)}.bin.gz`; fs.writeFileSync(`${DATEN}/kanaren/${nd}`, roh);
c.aendere = k => { spaeter(k); if (k.wetter.revier === 'kanaren') { k.wetter.datei = nd; k.wetter.gepackt = roh.length; } return k; };
const z7 = erzeugt + 7 * 36e5; c.anfragen.length = 0;
o = await auf({ ctx: c, zeit: z7, hash: '#kanaren' }); await bereit(o); await o.evaluate(() => { swk.S.auto = false; }); await o.close();
o = await auf({ ctx: c, zeit: z7, hash: '#kanaren' }); await bereit(o); await o.waitForFunction(e => swk.D.erzeugt > e, erzeugt, { timeout: 20000 }); ok(c.anfragen.filter(x => x.endsWith('.gz')).join() === 'kanaren/' + nd, 'erneuert von selbst, lädt nur den geänderten Teil', c.anfragen.join()); await o.close();
const d = await auf({ speicher: { auto: false } }); await bereit(d); d.context().aendere = c.aendere; await d.evaluate(() => swk.setT(50)); await d.evaluate(() => swk.erneuere(false)); await d.waitForFunction(() => /verfügbar/.test(document.getElementById('hinweis').textContent)); await bild(d, 'neu'); ok(true, 'auf Nachfrage: Hinweis mit Größe', await txt(d, '#hinweis span'));
await d.click('#hinweis button'); await d.waitForFunction(e => swk.D.erzeugt > e, erzeugt); ok(Math.abs(await d.evaluate(() => swk.S.t) - 50) < .1, 'Zeitpunkt bleibt beim Erneuern stehen');

/* 8 Beschädigt und abgebrochen: alte Vorhersage bleibt, neue wird nie halb gezeigt */
for (const netz of ['kaputt', 'abbruch']) { const q = await auf({ netz }); await q.waitForSelector('#bNochmal:not([hidden])', { timeout: 20000 }); ok(await q.evaluate(() => !swk.D), netz + ': nichts Falsches gezeigt', await txt(q, '#ladetext')); q.context().netz = 'an'; await q.click('#bNochmal'); await bereit(q); ok(true, netz + ': „Erneut versuchen“ lädt'); await q.context().close(); }
await d.context().close();

/* 9 Zweites Revier speichern, ohne es zu öffnen; Adresse mit Punkt; Größen */
o = await auf({ ctx: c, hash: '#kanaren' }); await bereit(o); await o.click('#revier'); await o.click('[data-hol="w-ostsee"]'); await o.waitForSelector('[data-weg="w-ostsee"]', { timeout: 20000 }); ok(await o.evaluate(() => swk.D.id === 'kanaren'), 'zweites Revier im Hintergrund gespeichert'); await o.click('[data-weg="w-ostsee"]'); await o.waitForSelector('[data-hol="w-ostsee"]'); ok(true, 'und wieder gelöscht'); await o.context().close();
o = await auf({ hash: '#p54.50_10.30' }); await bereit(o, 'w-ostsee'); ok(Math.abs(await o.evaluate(() => swk.S.p[0]) - 54.5) < 1e-6, 'Adresse mit Punkt'); await o.context().close();
for (const [w, h] of [[320, 568], [844, 390], [820, 1180], [1440, 900]]) { o = await auf({ w, h, hash: '#w-ostsee' }); await bereit(o); await bild(o, `groesse-${w}`); const m = await o.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.getElementById('karte').clientHeight, document.getElementById('band').getBoundingClientRect().bottom - innerHeight]); ok(m[0] <= 0 && m[1] >= 200 && m[2] <= 1, `${w}×${h} passt`, m.join()); await o.context().close(); }
o = await auf({ reduziert: true }); await bereit(o); ok(await o.evaluate(() => !swk.S.linien), '„Bewegung reduzieren“: keine Partikel'); 
await o.context().close();
/* 10 Alle Reviere: Karte, Küste, Orte, Punktwerte */
const ids = Object.keys(JSON.parse(fs.readFileSync(new URL('../pipeline/reviere.json', import.meta.url))));
for (const id of ids) { o = await auf({ hash: '#' + id }); await bereit(o, id); await o.waitForTimeout(300);
  const m = await o.evaluate(() => { const k = (g, f) => swk.wert(g, f, ...swk.S.p, swk.S.t); return [k('wind', 'u'), k('welle', 'hoehe'), k('strom', 'u'), k('temperatur', 'wasser'), swk.D.fein.length].map(v => +v.toFixed(2)); });
  await bild(o, `revier-${id}`); await o.click('#ebenen [data-e=strom]'); await bild(o, `strom-${id}`); await o.click('#punkt'); if (id === 'ostsee') await bild(o, 'uebersicht-punkt');
  ok(m.every(v => v === v) && !o.fehler.length, `${id}: Startpunkt hat alle Werte`, m.join(' ') + o.fehler.join('; '));
  if (id === 'ostsee') { const z = await o.evaluate(() => swk.S.t); await o.click('[data-detail]'); await bereit(o, 'z-ostsee'); ok(await o.evaluate(() => Math.abs(swk.S.p[0] - 57.2) < .01), 'Übersicht führt ins Detailrevier zum selben Punkt', String(z)); }
  await o.context().close(); }
/* 11 Daten liegen neben der App (Pages): dann wird nur dort gefragt */
aufSeite = true; o = await auf({ hash: '#deutsche-bucht' }); await bereit(o, 'deutsche-bucht'); ok(o.context().anfragen.length === 0, 'Daten von der eigenen Adresse'); await o.context().close();
await br.close(); srv.close(); fs.rmSync(`${DATEN}/kanaren/${nd}`);
console.log(`\n${n - schlecht} von ${n} bestanden`); process.exit(schlecht ? 1 : 0);
