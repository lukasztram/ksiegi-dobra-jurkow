/* Księga domów: mapa i spis mieszkańców domów według ksiąg parafialnych.
   Dane: domy/dane.json (spis domów i rodzin), domy/w-<wieś>.json (zapisy z domów jednej wsi, wczytywane po otwarciu domu) i domy/tlo.json (rzeźba, lasy, potoki, drogi, nazwy).
   Tło jest rysowane na kaflach w przeglądarce, bez żadnego serwera map. Biblioteka: Leaflet. */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const CICHO = matchMedia('(prefers-reduced-motion: reduce)').matches, PALEC = matchMedia('(pointer: coarse)').matches;
const plik = n => { const l = $(`link[data-dane="${n}"]`); return fetch(l.href).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }); };
(window.DOMY ? Promise.resolve(window.DOMY) : Promise.all([plik('tlo'), plik('dane')])).then(uruchom).catch(b => {
  console.error(b); const p = $('#stan'); if (p) p.textContent = 'Nie udało się wczytać mapy. Odśwież stronę albo zajrzyj później.'; });

function uruchom([T, KS]) {
const SZ = T.roz[0], WY = T.roz[1], ZKS = 15.5;      // od tego zbliżenia widać numery wszystkich domów
const S = {dek: null, dom: null, naz: null, szuk: '', w: null};

/* ── tło: dane zapisane różnicowo ── */
const KOD = new Uint8Array(128);
'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'.split('').forEach((z, i) => KOD[z.charCodeAt(0)] = i);
function punkty(s) {
  const r = []; let i = 0, x = 0, y = 0;
  const v = () => { let w = 0, p = 0, k; do { k = KOD[s.charCodeAt(i++)]; w |= (k & 31) << p; p += 5; } while (k & 32); return (w >>> 1) ^ -(w & 1); };
  while (i < s.length) { x += v(); y += v(); r.push(x, y); }
  return r;
}
function linia(s, sc) {
  const p = punkty(s), P = sc || new Path2D(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < p.length; i += 2) { const x = p[i], y = p[i + 1]; i ? P.lineTo(x, y) : P.moveTo(x, y); a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); }
  return {P, a, b, c, d};
}
const poziomice = T.poziomice.map(([h, s]) => Object.assign(linia(s), {h})), potoki = T.potoki.map(([k, s]) => Object.assign(linia(s), {k}));
const drogi = T.drogi.map(([k, s]) => Object.assign(linia(s), {k})), granice = T.granice.map(s => linia(s));
const las = Object.entries(T.las).map(([k, v]) => {
  const [x, y] = k.split(',').map(Number), P = new Path2D(), B = T.blok;
  if (v === 1) P.rect(x * B - 6, y * B - 6, B + 12, B + 12); else v.forEach(s => { linia(s, P); P.closePath(); });
  return {P, a: x * B - 20, b: y * B - 20, c: (x + 1) * B + 20, d: (y + 1) * B + 20};
});
const dzis = punkty(T.domy[0]), dzisNr = T.domy[1].split(' ');
const rzezba = new Image(); rzezba.src = T.relief;

/* mapa jest jasna także przy ciemnym motywie strony (decyzja z 31.12.2026: ciemna była nieczytelna) */
const K = {pole: '#EFF2E8', las: '#CCD7CA', poz: 'rgba(122,84,48,', pozA: [.32, .18], woda: '#5A8CAA', droga: '#BBA184', drogaB: '#9A7B5B', granica: '#575D84', atrament: '#1D2320', dom: '#8E8674', brzeg: '#E1E6DF', obrys: 'rgba(240,243,236,.9)', numer: '#5C5245', cien: [.95, .85, .72], kolko: ['#4E5751', '#FBFCFA'], swierk: '#2C5A4B'};
const LITERY = '"Bodoni Moda"', TEKST = '"Source Serif 4"';
const mier = document.createElement('canvas').getContext('2d'); let NAP = {};

/* ── dane domów ── */
const KD = {}, RODY = {}; KS.d.forEach(d => { KD[d.id] = d; const st = (KS.stare || {})[d.w]; if (st) KD[st + d.n] = d; });   // stare: wieś wydzielona z innej (Góry z Zamieścia), dawne odnośniki działają dalej
const norm = s => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').trim();
KS.d.forEach(d => d.r.concat(d.p).forEach((r, i) => {
  if (r.n === 'bez nazwiska') return;
  const k = r.k || r.n, q = RODY[k] || (RODY[k] = {k, n: r.n, d: [], i: 0, od: 9999, do: 0, sz: new Set([norm(r.n)])});
  if (r.k && q.n === k && r.n !== k) { q.n = r.n; q.sz.add(norm(r.n)); }   // we wsi, gdzie nazwisko jest rzadkie, stoi bez odmiany
  q.d.push([d, r, i < d.r.length]); q.i += r.i; r.s.forEach(([a, b]) => { q.od = Math.min(q.od, a); q.do = Math.max(q.do, b); });
  (r.v || []).concat(r.k || [], r.al || []).forEach(v => q.sz.add(norm(v)));
}));
/* adres rodziny: liczba mnoga („czopkowie”), a gdy zajęta („palkowie” to Palki i Pałka) – samo nazwisko, w ostateczności z numerem */
const poNorm = {}, ADR = {}; Object.values(RODY).sort((a, b) => b.i - a.i).forEach(r => { const a = [norm(r.n), norm(r.k)].find(x => x && !poNorm[x]) || `${norm(r.k)}-${r.d[0][0].id.toLowerCase()}`; poNorm[a] = r.k; ADR[r.k] = a; });
Object.values(RODY).sort((a, b) => b.i - a.i).forEach(r => { const b = norm(r.k); if (b && !poNorm[b]) poNorm[b] = r.k; });   // samo nazwisko też otwiera rodzinę (dawne linki)
const ZAKRES = [Math.min(...KS.d.map(d => d.od)), Math.max(...KS.d.map(d => d.do))];
const KM = KS.d.filter(d => d.x != null), H = KS.hist || {};
const WSIE = Object.keys(KS.wsie), naMapie = w => KM.some(d => d.w === w), PW = KS.punkty || {}, zKartka = w => naMapie(w) || !!PW[w]; S.w = WSIE[0];   // PW: wsie znane tylko z listy, ich kartka stoi przy nazwie wsi
const wies = d => KS.wsie[d.w], domy = n => n === 1 ? 'dom' : (n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14)) ? 'domy' : 'domów';
const zapisy = n => n === 1 ? 'zapis' : (n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14)) ? 'zapisy' : 'zapisów';
const lata = (a, b) => a === b ? `${a}` : `${a}–${b}`, odc = s => s.map(([a, b]) => lata(a, b)).join(', ');
const ileWsi = W => { const n = new Set(W.map(d => d.w)).size; return n === 1 ? 'jednej wsi' : `${['', '', 'dwóch', 'trzech', 'czterech', 'pięciu', 'sześciu', 'siedmiu', 'ośmiu', 'dziewięciu', 'dziesięciu', 'jedenastu', 'dwunastu', 'trzynastu', 'czternastu', 'piętnastu', 'szesnastu', 'siedemnastu', 'osiemnastu', 'dziewiętnastu', 'dwudziestu', 'dwudziestu jeden', 'dwudziestu dwóch', 'dwudziestu trzech'][n]} wsiach`; };
const wOdc = r => S.dek == null || r.s.some(([a, b]) => a <= S.dek + 9 && b >= S.dek);
const rodziny = d => d.r.filter(wOdc), jestW = d => S.dek == null || rodziny(d).length || d.p.some(wOdc);
/* zapisy z domów (pary z dziećmi, śluby, zmarli) wczytują się osobno dla każdej wsi, dopiero gdy ktoś otworzy jej dom */
const SZCZ = {}, STRONY = {}; let STR_ = [];
function wczytaj(w) {
  return SZCZ[w] || (SZCZ[w] = (window.DOMY_WSIE ? Promise.resolve(window.DOMY_WSIE[w]) : fetch(KS.pliki[w]).then(r => { if (!r.ok) throw new Error(w + ' ' + r.status); return r.json(); })).then(q => {
    STRONY[w] = q.str;
    for (const id in q.d) { const d = KD[id], z = q.d[id]; z.r.forEach((x, i) => Object.assign(d.r[i], x)); z.p.forEach((x, i) => Object.assign(d.p[i], x)); d.m = z.m; d.pelny = true; }
  }).catch(b => { delete SZCZ[w]; throw b; }));
}
const skan = i => { const [z, s, k, p] = STR_[i].split('/'); return `https://metryki.genealodzy.pl/index.php?op=pg&amp;id=${z}&amp;sy=${s}&amp;kt=${k}&amp;plik=${p}.jpg`; };
const rok = (r, i, op) => `<a class="rok" href="${skan(i)}" target="_blank" rel="noopener"${op ? ` title="${esc(op)}"` : ''}>${r}</a>`;
const tab = (d, kl, tag) => `<${tag || 'button type="button"'} class="tab${d.h ? ' zh' : ''}${d.bl ? ' przybl' : ''}${d.x == null ? ' poza' : ''} ${kl || ''}" data-dom="${d.id}" aria-label="${wies(d)} ${d.n}${d.h ? ', jest historia' : ''}${d.x == null ? ', nie ma na mapie' : ''}">${d.n}</${tag ? tag.split(' ')[0] : 'button'}>`;
const tabMapa = (d, kl) => d.np ? tab(d, kl).replace(`>${d.n}<`, `>${d.n}<sup>?</sup><`).replace('aria-label="', 'aria-label="Miejsce niepewne. ') : tab(d, kl);

/* ── nazwy na mapie: ważniejsze najpierw, reszta tylko tam, gdzie nic nie zasłania ── */
function napisy(z) {
  if (NAP[z]) return NAP[z];
  const f = Math.pow(2, z - 17), zaj = [], W = [];
  if (z >= ZKS) ulozenie(z).forEach(e => zaj.push([e.X - e.w / 2 - 2, e.Y - e.h / 2 - 2, e.X + e.w / 2 + 2, e.Y + e.h / 2 + 2]));
  else if (z >= 12.25) KM.forEach(d => zaj.push([d.x * f - 5, d.y * f - 5, d.x * f + 5, d.y * f + 5]));
  const wolne = b => !zaj.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  function daj(txt, font, rozm, x, y, o) {
    mier.font = font; const w = mier.measureText(txt).width + 4, h = rozm * 1.15;
    for (const [dx, dy] of o.proby || [[0, 0]]) {
      const X = x * f + dx * (w / 2 + (o.odst || 0)), Y = y * f + dy * (h / 2 + (o.odst || 0)); let bw = w / 2, bh = h / 2;
      if (o.kat) { const a = Math.abs(o.kat * Math.PI / 180); bw = Math.abs(Math.cos(a)) * w / 2 + Math.abs(Math.sin(a)) * h / 2; bh = Math.abs(Math.sin(a)) * w / 2 + Math.abs(Math.cos(a)) * h / 2; }
      const b = [X - bw, Y - bh, X + bw, Y + bh]; if (o.znak) { b[1] = Math.min(b[1], y * f - 6); b[3] = Math.max(b[3], y * f + 6); }
      if (X - bw < 4 || Y - bh < 4 || X + bw > SZ * f - 4 || Y + bh > WY * f - 4) continue;
      if (wolne(b)) { zaj.push(b); W.push({txt, font, X, Y, b, woda: o.woda, kat: o.kat || 0, znak: o.znak ? [x * f, y * f] : null, kr: o.kr || 1}); return true; }
    }
    return false;
  }
  const N = T.nazwy, obok = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [0, -2.4], [0, 2.4], [1, -1.6], [-1, -1.6], [1, 1.6], [-1, 1.6]], dalej = [1.5, 2, 2.6].flatMap(d => [[d, 0], [-d, 0], [d, -1.4], [-d, -1.4], [d, 1.4], [-d, 1.4]]);   // wsie z księgi mają pierwszeństwo i szukają miejsca także dalej od swoich domów
  const wr = z < 12 ? 14 : z < 13 ? 16 : z < 14 ? 22 : z < 15 ? 28 : 34, nasze = new Set(WSIE.filter(zKartka).map(w => KS.wsie[w]));
  N.filter(n => n[0] === 'w' && (z >= 12.25 || !nasze.has(n[1]))).sort((a, b) => nasze.has(b[1]) - nasze.has(a[1])).forEach(n => daj(n[1], `600 ${wr}px ${LITERY}`, wr, n[2], n[3], {proby: nasze.has(n[1]) ? obok.concat(dalej) : obok, odst: z >= 13 ? 10 : 0, kr: z >= 13 ? .82 : 1}));
  const min = z < 11 ? 2000 : z < 12 ? 1000 : z < 13 ? 900 : z < 14 ? 700 : 0;
  N.filter(n => n[0] === 's' && n[4] >= min).sort((a, b) => b[4] - a[4]).forEach(n => daj(n[4] ? `${n[1]} ${n[4]}` : n[1], `italic 500 14px ${LITERY}`, 14, n[2], n[3], {proby: [[0, -1], [0, 1], [1, 0], [-1, 0]], odst: 7, znak: 1}));
  if (z >= 13) N.filter(n => n[0] === 'p').sort((a, b) => b[5] - a[5]).forEach(n => daj(n[1], `italic 500 14px ${LITERY}`, 14, n[2], n[3], {kat: n[4] || .01, woda: 1}));
  if (z >= 14) {
    const bl = n => Math.min(...KM.map(d => Math.hypot(d.x - n[2], d.y - n[3])));
    N.filter(n => n[0] === 'o').map(n => [bl(n), n]).sort((a, b) => a[0] - b[0]).filter(q => z > 14 || q[0] < 1100).forEach(([, n]) => daj(n[1], `400 14px ${TEKST}`, 14, n[2], n[3], {proby: [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0]], odst: 4}));
  }
  return NAP[z] = W;
}
function rysuj(c, k, roz) {
  const f = Math.pow(2, k.z - 17), x0 = k.x * 256 / f - T.x0, y0 = k.y * 256 / f - T.y0, s = 256 / f, z = k.z, px = 1 / f / Math.pow(2, mapa.getZoom() - k.z);
  const wid = (q, m) => q.c > x0 - m && q.a < x0 + s + m && q.d > y0 - m && q.b < y0 + s + m, m = mapa.getZoom(), sk = Math.pow(2, m - k.z);
  c.setTransform(roz * f, 0, 0, roz * f, -x0 * roz * f, -y0 * roz * f);
  c.fillStyle = K.brzeg; c.fillRect(x0, y0, s, s);
  c.save(); c.beginPath(); c.rect(0, 0, SZ, WY); c.clip();
  c.fillStyle = K.pole; c.fillRect(0, 0, SZ, WY);
  c.fillStyle = K.las; las.forEach(q => { if (wid(q, 0)) c.fill(q.P, 'evenodd'); });
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = K.cien[z < 13 ? 0 : z === 13 ? 1 : 2]; c.imageSmoothingQuality = 'high'; c.drawImage(rzezba, 0, 0, SZ, WY); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  c.lineJoin = c.lineCap = 'round';
  if (z >= 12) poziomice.forEach(q => { const g = q.h % 100 === 0; if ((g || z >= 13) && wid(q, 0)) { c.strokeStyle = K.poz + K.pozA[g ? 0 : 1] + ')'; c.lineWidth = (g ? 1 : .8) * px; c.stroke(q.P); } });
  c.strokeStyle = K.woda; potoki.forEach(q => { if ((q.k > 1 || z >= 13) && wid(q, 50)) { c.lineWidth = [0, .8, z < 13 ? 1 : 1.7, z < 13 ? 1.8 : 3][q.k] * px * (z > 14 ? 1.4 : 1); c.stroke(q.P); } });
  drogi.forEach(q => { if ((q.k > 1 && (q.k > 2 || z >= 12) || z >= 13) && wid(q, 50)) { c.strokeStyle = q.k === 3 ? K.drogaB : K.droga; c.lineWidth = [0, z < 15 ? 1 : 2.2, z < 13 ? 1.2 : z < 15 ? 1.9 : 3.4, z < 13 ? 1.7 : z < 15 ? 2.6 : 4.4][q.k] * px; c.stroke(q.P); } });
  c.strokeStyle = K.granica; c.globalAlpha = .22; c.lineWidth = (z < 13 ? 3 : 6) * px; granice.forEach(q => { if (wid(q, 60)) c.stroke(q.P); });
  c.globalAlpha = .85; c.lineWidth = 1.1 * px; c.setLineDash([7 * px, 3 * px, 1.2 * px, 3 * px]); granice.forEach(q => { if (wid(q, 60)) c.stroke(q.P); }); c.setLineDash([]); c.globalAlpha = 1;
  if (z >= 15) { const b = (z === 15 ? 3.4 : z === 16 ? 5.5 : 8) * px; c.fillStyle = K.dom; for (let i = 0; i < dzis.length; i += 2) { const x = dzis[i], y = dzis[i + 1]; if (x > x0 - b && x < x0 + s + b && y > y0 - b && y < y0 + s + b) c.fillRect(x - b / 2, y - b / 2, b, b); } }
  c.restore();
  c.strokeStyle = K.atrament; c.lineWidth = 1.2 * px; c.strokeRect(0, 0, SZ, WY);
  c.setTransform(roz, 0, 0, roz, 0, 0); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (z >= 17) { c.font = '500 11px "IBM Plex Mono",monospace'; for (let i = 0; i < dzis.length; i += 2) { const x = (dzis[i] - x0) * f, y = (dzis[i + 1] - y0) * f, n = dzisNr[i / 2]; if (n !== '-' && x > -30 && x < 286 && y > -30 && y < 286) { c.strokeStyle = K.obrys; c.lineWidth = 3; c.strokeText(n, x, y + 12); c.fillStyle = K.numer; c.fillText(n, x, y + 12); } } }
  c.setTransform(roz / sk, 0, 0, roz / sk, 0, 0); const X = x0 * f * sk, Y = y0 * f * sk, bok = 256 * sk;
  napisy(m).forEach(n => {
    if (n.b[2] < X - 8 || n.b[0] > X + bok + 8 || n.b[3] < Y - 8 || n.b[1] > Y + bok + 8) return;
    if (n.znak) { const a = n.znak[0] - X, b = n.znak[1] - Y; c.fillStyle = K.atrament; c.beginPath(); c.moveTo(a, b - 5); c.lineTo(a + 4.5, b + 3); c.lineTo(a - 4.5, b + 3); c.fill(); }
    c.save(); c.translate(n.X - X, n.Y - Y); c.rotate(n.kat * Math.PI / 180); c.font = n.font; c.strokeStyle = K.obrys; c.lineWidth = 3.6; c.strokeText(n.txt, 0, 0); c.globalAlpha = n.kr; c.fillStyle = n.woda ? K.woda : K.atrament; c.fillText(n.txt, 0, 0); c.restore();
  });
}
const gotowe = Promise.all([rzezba.decode ? rzezba.decode().catch(() => 0) : new Promise(r => rzezba.onload = r),
  ...[`600 20px ${LITERY}`, `italic 500 14px ${LITERY}`, `400 14px ${TEKST}`, '500 14px "IBM Plex Mono"'].map(f => document.fonts.load(f, 'Łąka 1').catch(() => 0))]);
const Tlo = L.GridLayer.extend({createTile(k, gotowy) {
  const e = document.createElement('canvas'), r = Math.min(2.5, (devicePixelRatio || 1) * 1.25); e.width = e.height = Math.round(256 * r);
  gotowe.then(() => { rysuj(e.getContext('2d'), k, e.width / 256); gotowy(null, e); }); return e; }});

/* ── mapa ── */
const naMape = (x, y) => L.CRS.EPSG3857.pointToLatLng(L.point(x + T.x0, y + T.y0), 17);
const arkusz = L.latLngBounds(naMape(0, WY), naMape(SZ, 0));
const mapa = L.map('mapa', {zoomControl: false, zoomSnap: .25, zoomDelta: 1, minZoom: 9.5, maxZoom: 18, maxBounds: arkusz.pad(.25), maxBoundsViscosity: .7, attributionControl: false, zoomAnimation: !CICHO, fadeAnimation: !CICHO, wheelPxPerZoomLevel: 90});
L.control.zoom({position: 'topright', zoomInTitle: 'Przybliż', zoomOutTitle: 'Oddal'}).addTo(mapa);
L.control.attribution({position: 'bottomleft', prefix: false}).addAttribution('© autorzy <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>').addTo(mapa);
const tlo = new Tlo({minZoom: 9, maxZoom: 18, keepBuffer: 1, updateWhenZooming: false}); let skala = 0;
mapa.createPane('kreski').style.zIndex = 450; mapa.getPane('kreski').style.pointerEvents = 'none'; mapa.createPane('kropki').style.zIndex = 460; mapa.createPane('obszary').style.zIndex = 445; mapa.getPane('obszary').style.pointerEvents = 'none';
const warstwaO = L.layerGroup().addTo(mapa), warstwaZ = L.layerGroup().addTo(mapa), warstwaK = L.layerGroup().addTo(mapa), warstwaD = L.layerGroup().addTo(mapa), plotno = L.canvas({pane: 'kropki', padding: .4, tolerance: PALEC ? 14 : 7}), ZN = {};

/* rozmiar tabliczki zależy od kroju pisma w danym urządzeniu, więc go mierzymy (2 px to obwódka) */
let MIARY = {}; const proba = document.createElement('div'); proba.className = 'znacznik proba'; proba.setAttribute('aria-hidden', 'true'); proba.inert = true; document.body.appendChild(proba);
function zmierz(html) { if (!MIARY[html]) { proba.innerHTML = html; const q = proba.firstElementChild; MIARY[html] = [q.offsetWidth, q.offsetHeight]; proba.innerHTML = ''; } return MIARY[html]; }
const miara = n => zmierz(`<button type="button" class="tab" tabindex="-1">${'0'.repeat(String(n).length)}</button>`);

/* tabliczki nie mogą się zasłaniać, ale muszą zachować prawdziwy układ: kto na północ, kto na wschód.
   Rosną od zera do pełnego rozmiaru, a każda para odsuwa się tylko w stronę zgodną z położeniem domów. */
function rozsun(E, o) {
  const N = E.length, KR = 48; E.forEach(e => { e.X = e.x; e.Y = e.y; });
  for (let k = 1; k <= KR + 30; k++) {
    const t = Math.min(1, k / KR), pow = k <= KR ? 7 : 12;
    for (let i = 0; i < pow; i++) {
      let r = 0; if (k <= KR && !i) E.forEach(e => { e.X += (e.x - e.X) * .06; e.Y += (e.y - e.Y) * .06; });
      for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
        const p = E[a], q = E[b], dx = q.X - p.X, dy = q.Y - p.Y, sw = ((p.w + q.w) / 2 + o) * t, sh = ((p.h + q.h) / 2 + o) * t;
        if (Math.abs(dx) >= sw || Math.abs(dy) >= sh) continue; r++;
        const ax = q.x - p.x, ay = q.y - p.y, zx = ax < 0 ? -1 : 1, zy = ay < 0 ? -1 : 1, rx = sw - zx * dx, ry = sh - zy * dy;
        const kx = rx * (1 + 1.4 * Math.abs(ay) / (Math.abs(ax) + Math.abs(ay) + .5)), ky = ry * (1 + 1.4 * Math.abs(ax) / (Math.abs(ax) + Math.abs(ay) + .5));
        if (kx < ky) { p.X -= zx * rx * .5; q.X += zx * rx * .5; } else { p.Y -= zy * ry * .5; q.Y += zy * ry * .5; }
      }
      if (!r) break;
    }
  }
  return E;
}
let UKL = {};
const element = (d, f) => ({d, x: d.x * f, y: d.y * f, w: miara(d.n + (d.np ? '?' : ''))[0] + 2 + (d.bl ? 10 : 0), h: miara(0)[1] + 2 + (d.bl ? 10 : 0)});
function ulozenie(z) { return UKL[z] || (UKL[z] = rozsun(KM.map(d => element(d, Math.pow(2, z - 17))), 3)); }
const znacznik = (ll, html, kl, z) => L.marker(ll, {icon: L.divIcon({className: 'znacznik ' + (kl || ''), html, iconSize: [0, 0]}), keyboard: false, interactive: false, zIndexOffset: z || 0});
function kreska(e, g) {
  if (Math.abs(e.X - e.x) < e.w / 2 + 1 && Math.abs(e.Y - e.y) < e.h / 2 + 1 && Math.hypot(e.X - e.x, e.Y - e.y) < 16) return;
  warstwaK.addLayer(L.polyline([naMape(e.x * g, e.y * g), naMape(e.X * g, e.Y * g)], {pane: 'kreski', color: K.atrament, weight: 1, opacity: .75, interactive: false}));
  warstwaK.addLayer(L.circleMarker(naMape(e.x * g, e.y * g), {pane: 'kreski', radius: 2.4, color: K.pole, weight: 1, fillColor: K.atrament, fillOpacity: 1, interactive: false}));
}
function wyroznione() { if (!S.naz || !RODY[S.naz]) return null; const s = {}; RODY[S.naz].d.forEach(([d, , g]) => s[d.id] = g ? 2 : 1); return s; }
const sr = (P, k) => { const q = P.map(d => d[k]).sort((a, b) => a - b); return q[q.length >> 1]; };
function rysujZnaki() {
  komunikat();
  const zz = mapa.getZoom(), g = Math.pow(2, 17 - zz), wyr = wyroznione(), jasny = d => wyr ? !!wyr[d.id] : !!jestW(d);
  [warstwaZ, warstwaK, warstwaD].forEach(q => q.clearLayers()); for (const k in ZN) delete ZN[k];
  if (zz < 12.25) {
    // podpisy wsi też nie mogą się zasłaniać
    const ile = w => KS.d.filter(d => d.w === w && jasny(d)).length;
    rozsun(WSIE.filter(w => zKartka(w) && (!S.naz || ile(w))).map(w => {
      const P = KM.filter(d => d.w === w), n = ile(w), html = `<button type="button" class="znak" data-wies="${w}" aria-label="${esc(KS.wsie[w])}: ${n} ${domy(n)}. Przybliż"><b>${esc(KS.wsie[w])}</b><small>${n} ${domy(n)}</small></button>`, r = zmierz(html);
      return {html, x: (P.length ? sr(P, 'x') : PW[w][0]) / g, y: (P.length ? sr(P, 'y') : PW[w][1]) / g, w: r[0], h: r[1]};
    }), 5).forEach(e => warstwaZ.addLayer(znacznik(naMape(e.X * g, e.Y * g), e.html))); return;
  }
  const daj = e => { const d = e.d, w = d.id === S.dom, q = znacznik(naMape(e.X * g, e.Y * g), tabMapa(d), (w ? 'wybrana ' : '') + (jasny(d) || w ? '' : 'cien'), w ? 1000 : jasny(d) ? 10 : 0); warstwaZ.addLayer(q); ZN[d.id] = q; kreska(e, g); };
  if (zz >= ZKS) { ulozenie(zz).forEach(daj); return; }
  // z daleka numer dostaje tylko wybrany dom i domy szukanej rodziny, reszta to kropki
  const T_ = KM.filter(d => d.id === S.dom || wyr && wyr[d.id] === 2), N = new Set(T_.map(d => d.id)), sw = K.swierk, [tx, tk] = K.kolko;
  KM.filter(d => !N.has(d.id)).sort((a, b) => (a.h ? 1 : 0) - (b.h ? 1 : 0)).forEach(d => {
    const j = jasny(d), q = L.circleMarker(naMape(d.x, d.y), {renderer: plotno, pane: 'kropki', radius: (zz < 13.5 ? 3.4 : 4.6) + (d.h ? 1 : 0), weight: 1.3, color: d.h ? sw : tx, fillColor: d.h ? sw : tk, fillOpacity: j ? 1 : .3, opacity: j ? 1 : .25});
    q.bindTooltip(`${wies(d)} ${d.n}${d.np ? ', miejsce niepewne' : ''}`, {direction: 'top', offset: [0, -4], className: 'dymek'}); q.on('click', () => pokazDom(d.id)); warstwaD.addLayer(q);
  });
  rozsun(T_.map(d => element(d, 1 / g)), 3).forEach(daj);
}
/* numer bez znanego miejsca: mapa nie ma dokąd pojechać, więc mówi dlaczego (to samo stoi na karcie domu, stąd aria-hidden) */
const brak = L.DomUtil.create('div', 'brakNaMapie', mapa.getContainer()); brak.setAttribute('aria-hidden', 'true'); brak.hidden = true;
/* ── dawna wieś zamiast domu: nie wiadomo, gdzie stał dom, ale wiadomo, w której części okolicy (Góry koło Tymbarku) ── */
const OB = KS.obszary || {}, OBW = KS.obw || {}, obszar = d => d && d.x == null && d.ob && OB[d.ob] || null, ramka = o => L.latLngBounds((OB[o.w] || o).p.map(q => naMape(q[0], q[1])));
let OBN = '';
function rysujObszar() {
  const d = S.dom && KD[S.dom], k = d ? (obszar(d) ? d.ob : '') : !S.naz && S.wyb && OBW[S.wyb] || '', o = OB[k]; if (k === OBN) return; OBN = k; warstwaO.clearLayers(); if (!o) return;
  [OB[o.w], o].filter(Boolean).forEach((q, i, W) => {
    const w = i === W.length - 1;   // ostatni jest najdokładniejszy
    warstwaO.addLayer(L.polygon(q.p.map(a => naMape(a[0], a[1])), {pane: 'obszary', color: '#7A5230', weight: w ? 2.4 : 1.8, dashArray: '8 6', fillColor: '#7A5230', fillOpacity: w ? .17 : .09, interactive: false}));
    warstwaO.addLayer(L.marker(naMape(q.s[0], q.s[1]), {pane: 'obszary', interactive: false, keyboard: false, icon: L.divIcon({className: 'nazwaObszaru' + (q.w ? ' mniejsza' : ''), html: `<span>${esc(q.n)}</span>`, iconSize: null})}));
  });
}
function naObszar(q, odRazu) { const b = ramka(q).pad(.1), z = Math.min(15, mapa.getBoundsZoom(b)), c = b.getCenter(); if (!mapa.getBounds().contains(b) || mapa.getZoom() < z - .6) CICHO || odRazu ? mapa.setView(c, z, {animate: false}) : mapa.flyTo(c, z, {duration: .8}); }
function komunikat() { const d = S.dom && KD[S.dom], o = obszar(d); rysujObszar(); brak.hidden = !d || d.x != null; if (!brak.hidden) brak.textContent = o ? `Dom nr\u00a0${d.n} stał ${o.g}. Dokładnego miejsca nie znam.` : `Nie wiadomo, gdzie stał dom nr\u00a0${d.n}, więc nie ma go na mapie.`; }
const granicePkt = P => L.latLngBounds(P.map(d => naMape(d.x, d.y)));
function naDomy(P, odRazu, najw) { P = P && P.length ? P : KM; const b = granicePkt(P).pad(.06), z = Math.min(najw || 15.5, Math.max(11.5, mapa.getBoundsZoom(b))); CICHO || odRazu ? mapa.setView(b.getCenter(), z, {animate: false}) : mapa.flyTo(b.getCenter(), z, {duration: .8}); }

// wsie bez domów na mapie: środek przy nazwie wsi, w zbliżeniu, w którym widać kartki z nazwami
function naWsie(W, odRazu, D) {
  const P = W.filter(w => PW[w]).map(w => ({x: PW[w][0], y: PW[w][1]})).concat(D || []); if (!P.length) return naDomy(null, odRazu);
  const b = granicePkt(P), zb = mapa.getBoundsZoom(b.pad(.1)), z = Math.min(12, Math.max(11.5, zb)), c = zb < 11.5 ? naMape(P[0].x, P[0].y) : b.getCenter();   // na telefonie wszystko się nie mieści: wtedy pierwsza, najliczniejsza wieś
  CICHO || odRazu ? mapa.setView(c, z, {animate: false}) : mapa.flyTo(c, z, {duration: .8});
}

/* ── panel ── */
const panel = $('#panel'), OS = [1770, 1930], poz = r => 100 * (r - OS[0]) / (OS[1] - OS[0]);
const osLat = () => `<div class="os" aria-hidden="true">${[1800, 1850, 1900].map(r => `<span style="left:${poz(r)}%">${r}</span>`).join('')}</div>`;
const belki = r => `<span class="belka" aria-hidden="true">${r.s.map(([a, b]) => `<i style="left:${poz(a)}%;width:${poz(b) - poz(a)}%"></i>`).join('')}</span>`;
const WYKRES = `style="--co:${100 * 50 / (OS[1] - OS[0])}%;--od:${poz(1800)}%"`;
const probka = (k, n) => `<span class="tab ${k}" aria-hidden="true">${n}</span>`;
const historia = h => `<a href="historie/${h}.html">${esc(H[h] || h)}</a>`;
function wyniki() {
  const t = S.szuk.trim(); if (!t) return '';
  if (/^\d+$/.test(t)) { const L_ = KS.d.filter(d => d.n === +t); return L_.length ? `<div class="rzad">${L_.map(d => `<span class="zNazwa">${tab(d)} ${wies(d)}</span>`).join('')}</div>` : `<p>Pod numerem ${esc(t)} księgi nie zapisały nikogo.</p>`; }
  const q = norm(t); if (q.length < 2) return '';
  const W = Object.values(RODY).map(r => { const s = [...r.sz], g = [norm(r.k), norm(r.n)]; return [g.includes(q) ? 0 : g.some(x => x.startsWith(q)) ? 1 : s.includes(q) ? 2 : s.some(x => x.startsWith(q)) ? 3 : s.some(x => x.includes(q)) ? 4 : 9, r]; }).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || b[1].i - a[1].i).slice(0, 8);
  return W.length ? `<ul class="nazwiska">${W.map(([, r]) => `<li><button type="button" class="lacze" data-naz="${esc(r.k)}">${esc(r.n)}</button> <span>${r.d.length} ${domy(r.d.length)}, ${lata(r.od, r.do)}</span></li>`).join('')}</ul>` : `<p>Nazwiska „${esc(t)}” nie ma w księdze domów. Spróbuj krócej, na przykład pierwszych czterech liter.</p>`;
}
// nad numerami wsi: które z nich są na mapie, a które tylko na liście
const naLiscie = L_ => { const m = L_.filter(d => d.x != null).length; return m === L_.length ? '' : `<ul class="skad">${m ? `<li>${probka('', '20')} <span>jest na mapie: ${m} z ${L_.length}</span></li>` : ''}<li>${probka('poza', '20')} <span>${m ? 'tylko na liście, bo nie wiadomo, gdzie stał dom' : 'domy z tej wsi są tylko na liście, bo nie wiadomo, gdzie stały'}</span></li></ul>`; };
/* najliczniejsze rodziny każdej wsi: liczy się suma zapisów z jej domów, od największej */
const NAJ = {};
const najWsi = w => NAJ[w] || (NAJ[w] = Object.values(RODY).map(r => [r, r.d.reduce((s, [d, x]) => d.w === w ? s + x.i : s, 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1] || a[0].n.localeCompare(b[0].n, 'pl')).slice(0, 12).map(x => x[0]));
const chmura = L_ => `<p class="chmura">${L_.map((r, i) => `<span><button type="button" class="lacze" data-naz="${esc(r.k)}">${esc(r.n)}</button>${i < L_.length - 1 ? ',' : ''}</span>`).join(' ')}</p>`;
function panelGlowny(gora) {
  const y = panel.scrollTop, W = KS.d.filter(jestW);
  const lista = w => {
    const L_ = W.filter(d => d.w === w), uw = KS.uwagi && KS.uwagi[w]; if (!L_.length) return `<section class="wies"><h3 tabindex="-1">${KS.wsie[w]}</h3><p>Z tych lat nie ma w księgach żadnego domu z tej wsi.</p></section>`;
    return `<section class="wies"><h3 tabindex="-1">${KS.wsie[w]} <span>${L_.length} ${domy(L_.length)}</span></h3>${S.dek == null ? `<p class="drobne">${uw ? esc(uw) + ' ' : ''}Pełne lata: ${esc(KS.pelne[w])}.</p><h4>Najliczniejsze rodziny</h4>${chmura(najWsi(w))}<h4>Numery domów</h4>${naLiscie(L_)}` : ''}${S.dek == null ? `<div class="rzad gesty">${L_.map(d => tab(d)).join('')}</div>` : L_.map(d => { const R = rodziny(d), P = d.p.filter(wOdc); return `<div class="wiersz">${tab(d)}<span>${R.length ? R.map(r => esc(r.n)).join(', ') : `<span class="slabo">${P.slice(0, 3).map(r => esc(r.n)).join(', ')}</span>`}</span></div>`; }).join('')}<p class="drobne"><button type="button" class="lacze" data-do="wsie">Wybierz inną wieś</button></p></section>`;
  };
  panel.innerHTML = (S.dek == null ? `<h1 tabindex="-1">Księga domów</h1>
<p class="wstep">Kto mieszkał w domach Jurkowa, Dobrej i okolicznych wsi w latach ${lata(...ZAKRES)}, według ksiąg parafialnych.</p>
<div class="szukaj"><label for="szuk">Nazwisko albo numer domu</label><input type="search" id="szuk" autocomplete="off" spellcheck="false" enterkeyhint="search" value="${esc(S.szuk)}"><div id="wyniki" aria-live="polite">${wyniki()}</div></div>
<div class="uwaga"><p><b>Dzisiejszy numer to nie zawsze ten sam dom.</b> Duża część domów powstała dopiero od lat 70. XX wieku i dostała wolne numery, które w księgach należą do innych, dawnych domów. Na przykład ${KD.J123 ? '<button type="button" class="lacze" data-dom="J123">numer 123 w Jurkowie</button>' : 'numer 123 w Jurkowie'} pojawia się w księgach tylko krótko, w latach 1872–1913. Mieszkali pod nim Gdowiczowie, więc być może dawny dom stał na osiedlu Gdowicze. Więcej w historii ${historia('numery-domow')}.</p></div>`
: `<h1 tabindex="-1">${S.dek}–${S.dek + 9}</h1><p class="wstep">${W.length ? `Kto wtedy tu mieszkał. Księgi mają z tych lat zapisy z ${W.length} ${W.length === 1 ? 'domu' : 'domów'} w ${ileWsi(W)}.` : 'Z tych lat nie ma w księgach żadnego numeru domu. Przesuń suwak albo wybierz „Wszystkie lata”.'}</p>`)
+ `<div id="wsie">${S.dek == null ? '<h2>Wybierz wieś</h2>' : ''}` + KS.grupy.map(([n, L_]) => `<div class="grupa">${KS.grupy.length > 1 ? `<p>${esc(n)}</p>` : ''}<div class="wybor" role="group" aria-label="${esc(n)}">${L_.map(w => `<button type="button" class="przycisk" data-w="${w}" aria-pressed="${w === S.w}">${esc(KS.wsie[w])}</button>`).join('')}</div></div>`).join('') + '</div>' + lista(S.w) + (S.dek == null ? `<h2>Co znaczą tabliczki</h2>
<dl class="klucz"><dt>${probka('zh', '42')}</dt><dd>o tym domu opowiada historia na tej stronie</dd><dt>${probka('', '20')}</dt><dd>pozostałe domy</dd><dt>${probka('poza', '20')}</dt><dd>domu nie ma na mapie, bo nie wiadomo, gdzie stał</dd><dt>${probka('', '97<sup>?</sup>')}</dt><dd>miejsce prawdopodobne, ale dowodów jest mało</dd><dt class="luz">${probka('przybl', '12')}</dt><dd>miejsce przybliżone</dd></dl>
<h2>Skąd wiadomo, gdzie stał dom</h2><p>Sam zgodny numer to za mało. Na mapie są tylko domy, których miejsce potwierdza coś jeszcze: osiedle nazwane od mieszkającej tam rodziny, ta sama rodzina zapisana też w sąsiednim domu, stare zdjęcie albo pamięć mieszkańców. To ${KM.length} z ${KS.d.length} domów. Pozostałe są na liście. Po kliknięciu takiego numeru mapa pokazuje tylko wieś.</p>
<p>Wiesz, który numer nadano później albo gdzie stał stary dom? <a href="o-stronie.html#kontakt">Napisz do mnie</a>, a poprawię mapę.</p>
<h2>Skąd są te dane</h2><p>Księgę ułożył komputer z około ${tys(ILE)} zapisów o chrztach, ślubach i zgonach, odczytanych z ksiąg z pomocą Claude, asystenta sztucznej inteligencji. Kliknięcie w rok otwiera stronę księgi w serwisie Metryki Polskiego Towarzystwa Genealogicznego. Nie każdy zapis był sprawdzany na skanie, więc przed ważnym wnioskiem zajrzyj do księgi.</p>
<p>Przy każdej wsi podane jest, z których lat księgi są pełne. Późniejsze zapisy są wyrywkowe. Jeśli rodzina wtedy znika, nie znaczy to, że się wyprowadziła. Z parafii Mszana Dolna w serwisie Metryki są tylko lata 1890–1916 i trzy wcześniejsze: 1825, 1839 i 1844.</p>
<p>Jeśli przy dziecku stoi tylko matka, ojca nie wpisano do księgi. Pominięte są przyczyny śmierci, osoby urodzone po 1916 roku i wszystkie zapisy po 1926 roku.</p>
<p class="drobne">Tło mapy: © autorzy OpenStreetMap (ODbL), rzeźba terenu z Terrain Tiles (Mapzen, SRTM, EU-DEM).</p>
<p class="drobne" data-licznik hidden>Licznik odwiedzin całej strony: <b></b></p>` : '');
  if (window.pokazLicznik) window.pokazLicznik();
  panel.scrollTop = gora ? 0 : y;
}
const ILE = Object.values(KS.ile).reduce((a, b) => a + b, 0), tys = n => (Math.round(n / 100) / 10).toLocaleString('pl') + ' tys.';
// ojca może nie być w księdze: wtedy przy dziecku stoi sama matka
const rodzice = p => [p.o, p.m].filter(Boolean).map(esc).join(' i ') + (p.z ? ' ' + esc(p.z) : '');
function para(p) {
  const q = [];
  if (p.s) q.push(`Ślub ${rok(p.s[0], p.s[1])}.`);
  [[p.oz, p.o, 'miał'], [p.mz, p.m.split(' ')[0], 'miała']].forEach(([z, i, m]) => { if (z) q.push(`${esc(i)} zm. ${rok(z[0], z[1])}${z[2] ? `, ${m} ${esc(z[2])}` : ''}.`); });
  if (p.zi) q.push(`Matkę zapisano też jako ${p.zi.map(esc).join(', ')}.`);
  return `<div class="para"><h4>${rodzice(p)}</h4>${q.length ? `<p class="drobne">${q.join(' ')}</p>` : ''}<ul class="dzieci">${p.d.map(e => `<li>${esc(e[0])} ${rok(e[1], e[2])}${e[3] ? ` <span class="krzyz">† ${rok(e[3][0], e[3][1], e[3][2])}</span>` : ''}</li>`).join('')}</ul>${taSama(p)}</div>`;
}
// numery domów w zwykłym tekście („spod nr 69”, „z Chyszówek nr 135”, „pod nr 41 i 88”) też prowadzą do domów
let AKT = null;
const RE_NR = /(?:(\p{Lu}\p{L}+(?:[ \u00a0]\p{Lu}\p{L}+)?)([ \u00a0]))?nr([ \u00a0])(\d+)(?:([ \u00a0]i[ \u00a0](?:nr[ \u00a0])?)(\d+))?/gu;
const doDomu = (w, n, napis) => { const d = KD[w + n]; return d && d !== AKT ? `<button type="button" class="lacze" data-dom="${d.id}" aria-label="${wies(d)} ${d.n}">${napis}</button>` : napis; };
const zNr = t => esc(t).replace(RE_NR, (c, m, o1, o2, a, i, b) => { const w = m ? KS.odm[m.replace('\u00a0', ' ')] : AKT.w; return !w ? c : (m ? m + o1 : '') + doDomu(w, a, 'nr' + o2 + a) + (b ? i + doDomu(w, b, b) : ''); }).replace(/(Sąsiedni[ \u00a0]numer,[ \u00a0])(\d+)/, (c, p, a) => p + doDomu(AKT.w, a, a));
const taSama = p => p.g ? `<div class="tamze">Ta sama para także: ${p.g.map(g => { const d = KD[g[0] + g[1]]; return `<span>${tab(d)} ${wies(d)}, ${lata(g[2], g[3])}</span>`; }).join('')}</div>` : '';
const slub = e => `<li>${rok(e[0], e[1])} ${esc(e[2])} i ${esc(e[3])}${e[4] ? ' ' + zNr(e[4]) : ''}</li>`, zgon = e => `<li>${rok(e[0], e[1])} ${esc(e[2])}${e[3] ? ', ' + esc(e[3]) : ''}</li>`;
const nazwisko = r => r.k || RODY[r.n] ? `<button type="button" class="lacze" data-naz="${esc(r.k || r.n)}">${esc(r.n)}</button>` : esc(r.n);
function rodzina(r, i) {
  const P = (r.c || []).map(para).join(''), nz = [...(r.al || []), ...(r.v || [])];
  return `<section class="rodz" id="rodz-${i}"><h2>${nazwisko(r)} <span>${odc(r.s)}</span></h2>${nz.length ? `<p class="drobne">W księgach także: ${nz.map(esc).join(', ')}.</p>` : ''}${r.q ? '<p class="drobne">Numer domu jest w księdze nieczytelny.</p>' : ''}${P}
${r.l ? `<h4>${P ? 'Inne śluby' : 'Śluby'}</h4><ul class="spisik">${r.l.map(slub).join('')}</ul>` : ''}${r.z ? `<h4>${P ? 'Inni zmarli' : 'Zmarli'}</h4><ul class="spisik">${r.z.map(zgon).join('')}</ul>` : ''}</section>`;
}
function pojedyncza(r) {
  const W = [], T_ = [];
  (r.c || []).forEach(p => {
    const im = rodzice(p); if (p.s) W.push([p.s[0], p.s[1], 'ślub: ' + im]);
    p.d.forEach(e => W.push([e[1], e[2], `chrzest: ${esc(e[0])}, ${p.o ? 'rodzice' : 'matka'} ${im}${e[3] ? ` <span class="krzyz">† ${rok(e[3][0], e[3][1], e[3][2])}</span>` : ''}`]));
    [[p.oz, p.o], [p.mz, p.m]].forEach(([z, i]) => { if (z) W.push([z[0], z[1], `zm. ${esc(i)}${z[2] ? ', ' + esc(z[2]) : ''}`]); }); T_.push(taSama(p));
  });
  (r.l || []).forEach(e => W.push([e[0], e[1], `ślub: ${esc(e[2])} i ${esc(e[3])}${e[4] ? ' ' + zNr(e[4]) : ''}`])); (r.z || []).forEach(e => W.push([e[0], e[1], `zm. ${esc(e[2])}${e[3] ? ', ' + esc(e[3]) : ''}`]));
  return `<section class="poj1"><h3>${nazwisko(r)}${r.q ? ' <span>numer domu nieczytelny</span>' : ''}</h3><ul class="spisik">${W.sort((a, b) => a[0] - b[0]).map(w => `<li>${rok(w[0], w[1])} ${w[2]}</li>`).join('')}</ul>${T_.join('')}</section>`;
}
function panelDomu(d) {
  AKT = d;
  if (d.pelny) STR_ = STRONY[d.w];
  else wczytaj(d.w).then(() => { if (S.dom !== d.id) return; const h = document.activeElement, f = h && h.matches('#panel h1'), y = panel.scrollTop; panelDomu(d); panel.scrollTop = y; if (f) naglowek(); },
    b => { console.error(b); const c = $('#czekam'); if (S.dom === d.id && c) c.innerHTML = 'Nie udało się wczytać zapisów z tego domu. Sprawdź połączenie z internetem.</p><p>' + `<button type="button" class="przycisk" data-dom="${d.id}">Spróbuj ponownie</button>`; });
  panel.innerHTML = `<button type="button" class="wroc" data-wroc>Wszystkie domy</button>
<h1 class="naglowek" tabindex="-1">${wies(d)} ${tab(d, 'duza', 'span')}</h1>
${d.x == null ? `<p class="brak">${obszar(d) ? `Ten dom stał ${obszar(d).g}. Na mapie zaznaczam dawną wieś, bo dokładnego miejsca nie znam.` : 'Tego domu nie ma na mapie, bo nie wiadomo, gdzie stał.'}${d.pelny ? ' <button type="button" class="lacze" data-do="gdzie">Dlaczego?</button>' : ''} Jeśli wiesz, <a href="o-stronie.html#kontakt">napisz do mnie</a>.</p>
` : ''}<p class="wstep">W księgach ${d.i} ${zapisy(d.i)} z lat ${lata(d.od, d.do)}. Kliknięcie w rok otwiera skan.</p>
${d.h ? `<p class="oHistorii">${d.h.length > 1 ? 'Historie o tym domu' : 'Historia o tym domu'}: ${d.h.map(historia).join(', ')}</p>` : ''}
${d.r.length ? `${osLat()}<ul class="wykres" ${WYKRES}>${d.r.map((r, i) => `<li><button type="button" class="lacze" data-do="rodz-${i}">${esc(r.n)}</button> <span class="razem">${odc(r.s)}</span>${belki(r)}</li>`).join('')}</ul>` : '<p>Pod tym numerem są tylko pojedyncze zapisy.</p>'}
${d.pelny ? d.r.map(rodzina).join('') : '<p id="czekam" role="status">Wczytuję zapisy…</p>'}
${d.pelny && d.p.length ? `<details class="poj"${d.r.length ? '' : ' open'}><summary>Pojedyncze zapisy (${d.p.length})</summary><p class="drobne">Krewni, komornicy, przyjezdni albo pomyłka w numerze.</p>${d.p.map(pojedyncza).join('')}</details>` : ''}
${d.pelny ? `<section class="miejsce" id="gdzie"><h2>Gdzie to było</h2><p>${zNr(d.m)}</p></section>` : ''}
<div class="podaj"><button type="button" class="przycisk" data-link>Podaj dalej</button><span id="skopiowane" role="status"></span></div>
<p class="drobne">Lata to pierwszy i ostatni zapis rodziny w tym domu. Mogła mieszkać tu dłużej. Widzisz błąd? <a href="o-stronie.html#kontakt">Napisz do mnie</a>.</p>`;
  panel.scrollTop = 0;
}
function panelRodu(q) {
  const G = q.d.filter(x => x[2]).sort((a, b) => a[1].s[0][0] - b[1].s[0][0]), P = q.d.filter(x => !x[2]).sort((a, b) => WSIE.indexOf(a[0].w) - WSIE.indexOf(b[0].w) || a[0].n - b[0].n), gdzie = WSIE.map(w => [KS.wsie[w], q.d.filter(x => x[0].w === w).length]).filter(x => x[1]), nz = [...new Set(q.d.flatMap(x => x[1].v || []))].slice(0, 8), n = q.d.length, por = ((KS.por || {})[q.k] || []).filter(k => RODY[k]);
  panel.innerHTML = `<button type="button" class="wroc" data-wroc>Wszystkie domy</button><h1 tabindex="-1">${esc(q.n)}</h1>
<p class="wstep">Zapisani w ${n} ${n === 1 ? 'domu' : 'domach'}${gdzie.length > 1 ? ` (${gdzie.map(x => `${esc(x[0])} ${x[1]}`).join(', ')})` : ` we wsi ${esc(gdzie[0][0])}`}, ${q.od === q.do ? `w ${q.od} r.` : `od ${q.od} do ${q.do} r.`}${nz.length ? ` Pisani też: ${nz.map(esc).join(', ')}.` : ''}</p>
${por.length ? `<p class="drobne">To samo nazwisko inaczej pisane: ${por.map(k => `<button type="button" class="lacze" data-naz="${esc(k)}">${esc(RODY[k].n)}</button>`).join(', ')}.</p>` : ''}
${G.length ? `${osLat()}<ul class="wykres" ${WYKRES}>${G.map(([d, r]) => `<li class="zTab">${tab(d)} <span class="gdzie">${wies(d)}</span> <span class="razem">${odc(r.s)}</span>${belki(r)}</li>`).join('')}</ul>` : ''}
${P.length ? `<h2>Pojedyncze zapisy</h2><div class="rzad">${P.map(([d, r]) => `<span class="zNazwa">${tab(d)} ${wies(d)}, ${odc(r.s)}</span>`).join('')}</div>` : ''}
<div class="podaj"><button type="button" class="przycisk" data-link>Podaj dalej</button><span id="skopiowane" role="status"></span></div>
<p class="drobne">Ta sama nazwa nie zawsze znaczy tę samą rodzinę.</p>`; panel.scrollTop = 0;
}

/* ── przejścia; adres strony zawsze prowadzi do tego, co widać ── */
const adres = () => S.dom ? '?dom=' + S.dom : S.naz ? '?nazwisko=' + encodeURIComponent(ADR[S.naz]) : location.pathname.split('/').pop() || './';
const tytul = document.title, zapisz = o => {
  document.title = S.dom ? `${wies(KD[S.dom])} ${KD[S.dom].n} · ${tytul}` : S.naz ? `${RODY[S.naz].n} · ${tytul}` : tytul;
  if (!(o && o.zHistorii)) try { history.pushState({dom: S.dom, naz: S.naz}, '', adres()); } catch (e) { /* podgląd z pliku */ } };
const odswiez = gora => { S.dom ? panelDomu(KD[S.dom]) : S.naz ? panelRodu(RODY[S.naz]) : panelGlowny(gora); rysujZnaki(); };
const naglowek = () => { const h = $('h1', panel); if (h) h.focus({preventScroll: true}); };
const skad = () => { if (!S.dom && !S.naz) S.gdzie = [S.dek, panel.scrollTop]; };   // miejsce w spisie, do którego się wraca
function pokazDom(id, o) {
  o = o || {}; const d = KD[id]; if (!d) return; skad(); id = S.dom = d.id; S.naz = S.wyb = null; S.w = d.w; panelDomu(d); rysujZnaki();
  if (d.x != null) { const c = naMape(d.x, d.y); if (mapa.getZoom() < ZKS) CICHO || o.odRazu ? mapa.setView(c, 15.5, {animate: false}) : mapa.flyTo(c, 15.5, {duration: .9}); else { const zn = ZN[id] && ZN[id].getLatLng(); if (!zn || !mapa.getBounds().pad(-.12).contains(zn)) mapa.panTo(zn || c, {animate: !CICHO}); } }
  else if (obszar(d)) naObszar(obszar(d), o.odRazu);
  else if (PW[d.w] && !mapa.getBounds().contains(naMape(...PW[d.w]))) naWsie([d.w], o.odRazu);
  else { const W = KM.filter(q => q.w === d.w); if (W.length && (mapa.getZoom() < 12.25 || W.filter(q => mapa.getBounds().contains(naMape(q.x, q.y))).length < W.length / 2)) naDomy(W, o.odRazu, 13.5); }   // miejsce nieznane: mapa pokazuje całą wieś, chyba że większość jej domów już widać
  zapisz(o); if (o.fokus) naglowek();
}
function pokazRod(k, o) {
  o = o || {}; const q = RODY[k]; if (!q) return; skad(); S.dom = null; S.naz = k; S.dek = null; pasek(); panelRodu(q); rysujZnaki();
  const P = q.d.filter(x => x[2] && x[0].x != null).map(x => x[0]); const Q = P.length ? P : q.d.map(x => x[0]).filter(d => d.x != null); const poza = q.d.map(x => x[0].w).filter(w => PW[w]), ile = w => poza.filter(v => v === w).length;
  // gdy większość domów rodziny jest we wsiach znanych tylko z listy, mapa pokazuje też te wsie
  poza.length > Q.length ? naWsie([...new Set(poza)].sort((a, b) => ile(b) - ile(a)), o.odRazu, Q) : naDomy(Q, o.odRazu); zapisz(o); if (o.fokus) naglowek();
}
/* wybrana wieś: panel przechodzi do jej rodzin i domów, mapa do jej miejsca */
function pokazWies(w) {
  S.w = w; S.wyb = w;
  if (!S.dom && !S.naz) { panelGlowny(); const q = $('.wies', panel); panel.scrollTo({top: panel.scrollTop + q.getBoundingClientRect().top - panel.getBoundingClientRect().top - 14, behavior: CICHO ? 'auto' : 'smooth'}); $('h3', q).focus({preventScroll: true}); }
  if (OBW[w]) { naObszar(OB[OBW[w]]); komunikat(); } else if (naMapie(w)) naDomy(KM.filter(d => d.w === w)); else naWsie([w]); wczytaj(w).catch(() => 0);
}
function wroc(o) { S.dom = S.naz = S.wyb = null; panelGlowny(true); if (S.gdzie && S.gdzie[0] === S.dek) panel.scrollTop = S.gdzie[1]; rysujZnaki(); zapisz(o); }
function pasek() { const s = $('#lata'), w = S.dek == null; $('#wszystkie').setAttribute('aria-pressed', w); s.classList.toggle('uspiony', w); s.setAttribute('aria-valuetext', w ? 'wszystkie lata' : lata(S.dek, S.dek + 9)); $('#ktore').textContent = w ? lata(...ZAKRES) : lata(S.dek, S.dek + 9); }
async function podaj() {
  const l = new URL(adres(), location.href).href, o = $('#skopiowane'), t = S.dom ? `${wies(KD[S.dom])} ${KD[S.dom].n}: kto tu mieszkał` : `${RODY[S.naz].n}: w których domach mieszkali`;
  if (navigator.share && PALEC) { try { await navigator.share({title: t, url: l}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(l); o.textContent = 'Link skopiowany.'; } catch (e) { o.textContent = l; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dom],[data-naz],[data-wies],[data-w],[data-wroc],[data-do],[data-link]'); if (!b) return; const z = b.dataset, o = {fokus: e.detail === 0};
  if ('wroc' in z) return wroc(); if ('link' in z) return podaj(); if (z.naz) return pokazRod(z.naz, o); if (z.wies || z.w) return pokazWies(z.wies || z.w);
  if (z.do) { const q = $('#' + z.do); if (q) q.scrollIntoView({behavior: CICHO ? 'auto' : 'smooth', block: 'start'}); return; }
  if (z.dom && b.tagName === 'BUTTON') pokazDom(z.dom, o);
});
document.addEventListener('input', e => { if (e.target.id === 'szuk') { S.szuk = e.target.value; $('#wyniki').innerHTML = wyniki(); } else if (e.target.id === 'lata') { S.dek = +e.target.value; S.dom = S.naz = null; pasek(); panelGlowny(true); rysujZnaki(); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'szuk') { const b = $('#wyniki button'); if (b) b.click(); }
  if (e.key === 'Escape' && (S.dom || S.naz)) { const id = S.dom; wroc(); const b = id ? $(`.rzad [data-dom="${id}"],.wiersz [data-dom="${id}"]`, panel) : $('#szuk'); if (b) b.focus(); }
});
$('#wszystkie').addEventListener('click', () => { S.dek = null; S.dom = S.naz = null; pasek(); panelGlowny(true); rysujZnaki(); });
const zeStanu = (s, o) => s && s.dom ? pokazDom(s.dom, o) : s && s.naz ? pokazRod(s.naz, o) : wroc(o);
addEventListener('popstate', e => zeStanu(e.state, {zHistorii: true}));
L.DomEvent.disableClickPropagation(mapa.getPane('markerPane'));
mapa.on('zoomend', () => { const z = mapa.getZoom(), q = z - Math.round(z); if (q !== skala) { skala = q; tlo.redraw(); } rysujZnaki(); });
let calosc = 14; const Cala = L.Control.extend({options: {position: 'topleft'}, onAdd() { const b = L.DomUtil.create('button', 'przycisk cala'); b.type = 'button'; b.textContent = 'Wszystkie wsie'; b.hidden = true; L.DomEvent.disableClickPropagation(b); b.addEventListener('click', () => naDomy()); mapa.on('zoomend', () => b.hidden = mapa.getZoom() < Math.max(13, calosc + .5)); return b; }}); new Cala().addTo(mapa);

/* ── start ── */
const s = $('#lata'); s.min = 1770; s.max = 1920; s.step = 10; s.value = 1850; pasek(); mapa.invalidateSize(); mapa.setMinZoom(Math.min(11, Math.max(9.5, mapa.getBoundsZoom(arkusz) - .5)));
naDomy(null, true); calosc = mapa.getZoom(); skala = mapa.getZoom() - Math.round(mapa.getZoom()); tlo.addTo(mapa);
{ const q = new URLSearchParams(location.search), d = (q.get('dom') || '').toUpperCase(), nz = (q.get('nazwisko') || '').trim().toLowerCase(), n = poNorm[nz] ? nz : norm(nz), st = history.state && (history.state.dom || history.state.naz) ? history.state : KD[d] ? {dom: d} : poNorm[n] ? {naz: poNorm[n]} : null;
  if (st) { zeStanu(st, {zHistorii: true, odRazu: true}); try { history.replaceState(st, ''); } catch (e) { /* podgląd z pliku */ } } else { panelGlowny(true); rysujZnaki(); if (n) { S.szuk = q.get('nazwisko'); panelGlowny(true); } } }
gotowe.then(() => { MIARY = {}; UKL = {}; NAP = {}; rysujZnaki(); });
let szer = innerWidth; addEventListener('resize', () => { MIARY = {}; UKL = {}; mapa.invalidateSize(); if (innerWidth !== szer) { szer = innerWidth; rysujZnaki(); } });
window.__domy = {ADR, wczytaj, naMape, mapa, S, KS, KD, RODY, KM, ulozenie, pokazDom, pokazRod, wroc, panelDomu, panelRodu, wyniki};
}
})();
