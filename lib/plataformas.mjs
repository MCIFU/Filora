// Dónde ver una película en España (JustWatch, sin clave): suscripción, gratis, alquiler o compra.
const TIPOS = { FLATRATE: "suscripcion", FREE: "gratis", ADS: "gratis", RENT: "alquiler", BUY: "compra" };
const ORDEN = ["suscripcion", "gratis", "alquiler", "compra"];
const sinAcentos = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function elegirOfertas(edges, { titulo, anio } = {}) {
  const nodos = (edges || []).map((e) => e.node).filter((n) => n && n.content);
  const t = sinAcentos(titulo);
  const n = nodos.find((x) => (!anio || !x.content.originalReleaseYear || Math.abs(x.content.originalReleaseYear - anio) <= 1) && (!t || sinAcentos(x.content.title) === t))
    || nodos.find((x) => !anio || !x.content.originalReleaseYear || Math.abs(x.content.originalReleaseYear - anio) <= 1);
  if (!n) return [];
  // por plataforma y tipo, una sola oferta: el precio más barato, el enlace para verla y el logotipo
  const vistas = new Map();
  const jw = n.content.fullPath ? "https://www.justwatch.com" + n.content.fullPath : undefined;
  for (const o of n.offers || []) {
    const tipo = TIPOS[o.monetizationType];
    const nombre = String((o.package || {}).clearName || "").trim().replace(/ (Standard with Ads|with Ads|Amazon Channel|Apple TV Channel)$/i, "").trim();
    if (!tipo || !nombre) continue;
    const k = nombre + "|" + tipo, precio = typeof o.retailPriceValue === "number" ? o.retailPriceValue : undefined;
    const icono = (o.package || {}).icon ? "https://images.justwatch.com" + o.package.icon.replace("{profile}", "s100").replace("{format}", "webp") : undefined;
    const x = vistas.get(k);
    if (!x) vistas.set(k, Object.fromEntries(Object.entries({ plataforma: nombre, tipo, precio, url: o.standardWebURL || undefined, icono, jw }).filter(([, v]) => v !== undefined)));
    else if (precio != null && (x.precio == null || precio < x.precio)) x.precio = precio;
  }
  return [...vistas.values()].sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || (a.precio ?? 0) - (b.precio ?? 0));
}

export async function plataformas(titulo, anio, serie = false) {
  if (!titulo) return [];
  const query = `query($q:String!){popularTitles(country:ES,first:5,filter:{searchQuery:$q,objectTypes:[${serie ? "SHOW" : "MOVIE"}]}){edges{node{... on MovieOrShow{content(country:ES,language:"es"){title originalReleaseYear fullPath} offers(country:ES,platform:WEB){monetizationType retailPriceValue standardWebURL package{clearName icon}}}}}}}`;
  const r = await fetch("https://apis.justwatch.com/graphql", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
    body: JSON.stringify({ query, variables: { q: String(titulo).slice(0, 100) } }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`JustWatch ${r.status}`);
  const d = await r.json();
  return elegirOfertas(((d.data || {}).popularTitles || {}).edges, { titulo, anio: anio ? +anio : null });
}

// ---------------------------------------------------------------- catálogo (Colección · Por ver), igual que tools/webs.py
const JW_TIPOS = { suscripcion: ["FLATRATE"], gratis: ["FREE", "ADS"], alquiler: ["RENT"], compra: ["BUY"] };
const JW_ORDEN = { popular: "POPULAR", imdb: "IMDB_SCORE", nuevas: "RELEASE_YEAR", titulo: "ALPHABETICAL" };
const JW_CAMPOS = 'id ... on MovieOrShow{content(country:ES,language:"es"){title originalTitle originalReleaseYear runtime fullPath posterUrl genres{shortName} productionCountries credits(role:DIRECTOR){name} externalIds{imdbId} scoring{imdbScore imdbVotes}} offers(country:ES,platform:WEB){monetizationType retailPriceValue package{shortName}}}';
async function jw(query) {
  const r = await fetch("https://apis.justwatch.com/graphql", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`JustWatch ${r.status}`);
  const d = await r.json();
  if (d.errors) throw new Error(d.errors[0].message);
  return d.data;
}
export function jwPeli(n) {
  const c = n.content || {}, pl = [];
  for (const o of n.offers || []) {
    const k = (o.package || {}).shortName, t = Object.keys(JW_TIPOS).find((x) => JW_TIPOS[x].includes(o.monetizationType));
    if (!k || !t) continue;
    const x = pl.find((y) => y.k === k && y.t === t);
    if (x) { if (o.retailPriceValue != null && (x.pr == null || o.retailPriceValue < x.pr)) x.pr = o.retailPriceValue; continue; }
    pl.push({ k, t, ...(o.retailPriceValue != null ? { pr: o.retailPriceValue } : {}) });
  }
  const sc = c.scoring || {};
  const out = { jid: n.id, t: c.title, o: c.originalTitle, a: c.originalReleaseYear, d: c.runtime,
    p: c.posterUrl ? "https://images.justwatch.com" + c.posterUrl.replace("{profile}", "s332").replace("{format}", "webp") : null,
    g: (c.genres || []).map((g) => g.shortName), c: c.productionCountries || [], dir: (c.credits || []).map((x) => x.name).slice(0, 2),
    tt: (c.externalIds || {}).imdbId, i: sc.imdbScore ? [sc.imdbScore, sc.imdbVotes || 0] : null, jw: c.fullPath ? "https://www.justwatch.com" + c.fullPath : null, pl };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && !v.length)));
}
const codigos = (t, rx = /^[a-z0-9]{2,4}$/) => String(t || "").split(",").filter((x) => rx.test(x)).slice(0, 20);
export async function explorar(p = {}) {
  const f = ["objectTypes:[MOVIE]"];
  const pks = codigos(p.pk); if (pks.length) f.push("packages:" + JSON.stringify(pks));
  const ms = [...new Set(String(p.tipo || "").split(",").flatMap((t) => JW_TIPOS[t] || []))].sort(); if (ms.length) f.push(`monetizationTypes:[${ms.join(",")}]`);
  const gs = codigos(p.gen, /^[a-z]{3}$/); if (gs.length) f.push("genres:" + JSON.stringify(gs));
  const y = [/^\d{4}$/.test(p.desde || "") ? `min:${+p.desde}` : "", /^\d{4}$/.test(p.hasta || "") ? `max:${+p.hasta}` : ""].filter(Boolean);
  if (y.length) f.push(`releaseYear:{${y.join(",")}}`);
  if (p.imdb && !isNaN(+p.imdb)) f.push(`imdbScore:{min:${(+p.imdb).toFixed(1)}}`);
  f.push(`imdbVotes:{min:${/^\d+$/.test(p.votos || "") ? +p.votos : 500}}`);
  const ps = String(p.pais || "").toUpperCase().split(",").filter((x) => /^[A-Z]{2}$/.test(x)).slice(0, 10); if (ps.length) f.push("productionCountries:" + JSON.stringify(ps));
  if (p.q) f.push("searchQuery:" + JSON.stringify(String(p.q).slice(0, 80)));
  const n = Math.max(1, Math.min(100, +p.n || 100));
  const tras = /^[A-Za-z0-9=+/_-]{1,40}$/.test(p.tras || "") ? p.tras : "";
  const d = (await jw(`query{popularTitles(country:ES,first:${n}${tras ? `,after:${JSON.stringify(tras)}` : ""},sortBy:${JW_ORDEN[p.orden] || "POPULAR"},filter:{${f.join(",")}}){totalCount pageInfo{endCursor hasNextPage} edges{node{${JW_CAMPOS}}}}}`)).popularTitles;
  return { total: d.totalCount || 0, tras: d.pageInfo.hasNextPage ? d.pageInfo.endCursor : null, items: (d.edges || []).map((e) => jwPeli(e.node)) };
}
export async function novedades(pk, dias = 7) {
  const pks = codigos(pk), filtro = "objectTypes:[MOVIE]" + (pks.length ? ",packages:" + JSON.stringify(pks) : "");
  const out = [], vistos = new Set();
  for (let i = 0; i < Math.min(14, Math.max(1, +dias || 7)) && out.length < 40; i++) {
    const dia = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    try {
      const d = (await jw(`query{newTitles(country:ES,date:"${dia}",first:40,filter:{${filtro}}){edges{node{${JW_CAMPOS}}}}}`)).newTitles;
      for (const e of d.edges || []) { const x = jwPeli(e.node); if (!vistos.has(x.jid) && (x.d || 90) >= 60) { vistos.add(x.jid); out.push({ ...x, nueva: dia }); } }
    } catch (e) { /* ese día no */ }
  }
  return out.slice(0, 40);
}
