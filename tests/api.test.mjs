// Pruebas de la lógica de fusión y edición: node tests/api.test.mts
import assert from "node:assert/strict";
import { actualizar, anotarDemanda, borrar, cinesActivos, crear, fusionar, guardarPreferencias, idsCineValidos, nuevoId, pinValido, preferenciasValidas } from "../lib/filora.mjs";

const base = () => ({
  peliculas: [
    { id: "p0001", titulo: "Origen", nota: 10 },
    { id: "p0002", titulo: "Tenet", nota: 7.2 },
  ],
  series: [],
  pendientes: [{ id: "w0001", titulo: "Dune 3" }],
});

// ids únicos
const ids = new Set(Array.from({ length: 200 }, () => nuevoId("p")));
assert.ok(ids.size > 190, "los ids deben ser prácticamente únicos");

// crear desde pendiente lo quita de pendientes
{
  const db = base();
  const it = crear(db, "peliculas", { titulo: "Dune 3", nota: 8.5, desdePendiente: "w0001" });
  assert.equal(db.peliculas.length, 3);
  assert.equal(db.pendientes.length, 0);
  assert.ok(it.mod && it.id.startsWith("p"));
  assert.equal("desdePendiente" in it, false);
}

// móvil añade una, PC cambia otra nota: la fusión conserva ambas cosas
{
  const web = base();
  const pc = base();
  const nueva = crear(web, "peliculas", { titulo: "Weapons", nota: 6.2 });
  actualizar(pc, "peliculas", "p0002", { nota: 8 });
  const f = fusionar(web, pc);
  assert.equal(f.peliculas.length, 3);
  assert.equal(f.peliculas.find((p) => p.id === "p0002").nota, 8);
  assert.ok(f.peliculas.find((p) => p.id === nueva.id));
}

// borrado en un lado gana a la versión antigua del otro
{
  const web = base();
  const pc = base();
  borrar(web, "peliculas", "p0001");
  const f = fusionar(web, pc);
  assert.equal(f.peliculas.find((p) => p.id === "p0001"), undefined);
  const f2 = fusionar(pc, web);
  assert.equal(f2.peliculas.find((p) => p.id === "p0001"), undefined);
}

// si se edita después de borrar en el otro lado, la edición más nueva sobrevive
{
  const web = base();
  const pc = base();
  borrar(web, "peliculas", "p0002");
  await new Promise((r) => setTimeout(r, 1100));
  actualizar(pc, "peliculas", "p0002", { nota: 9 });
  const f = fusionar(web, pc);
  assert.equal(f.peliculas.find((p) => p.id === "p0002").nota, 9);
}

// no se cuelan campos locales del PC
{
  const pc = { ...base(), estado: { excel_error: null }, config: { pin: "x" } };
  const f = fusionar(base(), pc);
  assert.equal("estado" in f, false);
  assert.equal("config" in f, false);
}

// PIN
assert.equal(pinValido("1234", "1234"), true);
assert.equal(pinValido("1235", "1234"), false);
assert.equal(pinValido("123", "123"), false, "PIN demasiado corto no vale");
assert.equal(pinValido(null, "1234"), false);
assert.equal(pinValido("1234", undefined), false);

console.log("✓ Todas las pruebas de la API pasan");

// ---- preferencias y cines pedidos
{
  const a = { peliculas: [], preferencias: { cines: [{ id: 1 }], mod: "2026-01-01T00:00:00" } };
  const b = { peliculas: [], preferencias: { cines: [{ id: 2 }], mod: "2026-02-01T00:00:00" } };
  assert.deepEqual(fusionar(a, b).preferencias.cines, [{ id: 2 }], "gana la preferencia más reciente");
  assert.deepEqual(fusionar(b, a).preferencias.cines, [{ id: 2 }]);
  assert.deepEqual(fusionar({ peliculas: [] }, a).preferencias.cines, [{ id: 1 }]);
  const d = anotarDemanda({ 9: "2025-01-01", 5: "2026-09-20" }, [1269, 402], "2026-10-07");
  assert.deepEqual(Object.keys(d).sort(), ["1269", "402", "5"], "se olvidan los cines que nadie pide hace 45 días");
  assert.deepEqual(cinesActivos(d, "2026-10-07").slice(0, 2).sort(), [1269, 402]);
  assert.equal(cinesActivos(d, "2026-10-07")[2], 5, "primero los pedidos más recientemente");
  assert.deepEqual(cinesActivos(d, "2026-10-25").sort(), [1269, 402]);
  assert.deepEqual(idsCineValidos(["402", 402, -1, "x", 1.5]), [402]);
  assert.equal(idsCineValidos(Array.from({ length: 30 }, (_, i) => i + 1)).length, 12);
  console.log("✓ Preferencias y cines pedidos");
}

// póster de IMDb: id exacto o el año más cercano, en tamaño de cartel
{
  const { elegirPosterImdb } = await import("../lib/notas.mjs");
  const d = [
    { id: "tt1", qid: "tvSeries", y: 2023, i: { imageUrl: "https://x/a._V1_.jpg" } },
    { id: "tt2", qid: "movie", y: 1990, i: { imageUrl: "https://x/b._V1_.jpg" } },
    { id: "tt3", qid: "movie", y: 2023, i: { imageUrl: "https://x/c._V1_.jpg" } },
  ];
  assert.deepEqual(elegirPosterImdb(d, { anio: 2023 }), { poster: "https://x/c._V1_SX342.jpg", imdb: "tt3" });
  assert.equal(elegirPosterImdb(d, { imdb: "tt2" }).imdb, "tt2");
  assert.deepEqual(elegirPosterImdb(d, { imdb: "tt9" }), {});
  console.log("✓ Póster de IMDb");
}

// buscador de IMDb: solo películas y póster en tamaño de cartel
{
  const { limpiarImdb } = await import("../lib/notas.mjs");
  const r = limpiarImdb([{ id: "nm1", l: "Persona" }, { id: "tt2", qid: "tvSeries", l: "Serie" }, { id: "tt1", qid: "movie", l: "Peli", y: 2012, s: "A, B", i: { imageUrl: "https://x/a._V1_.jpg" } }]);
  assert.deepEqual(r, [{ imdb: "tt1", titulo: "Peli", anio: 2012, reparto: "A, B", poster: "https://x/a._V1_SX342.jpg" }]);
  console.log("✓ Buscador de IMDb");
}

// taquilla de Box Office Mojo
{
  const { leerTaquilla } = await import("../lib/notas.mjs");
  const h = "<td>Domestic Opening</td><td><span>$141,067,634</span></td> <th>All Releases</th> Domestic (33%) <span>$293,144,686</span> International (67%) $595,731,065 Worldwide <b>$888,875,751</b> Budget $120,000,000";
  assert.deepEqual(leerTaquilla(h), { domestica: 293144686, internacional: 595731065, mundial: 888875751, apertura: 141067634, presupuesto: 120000000, paises: {} });
  const conPaises = h + `<table><tr><th>EMEA</th><th># Releases</th><th>Lifetime Gross</th><th>Rank</th></tr><tr><td><a>Spain</a></td><td>1</td><td>$12,345,678</td><td>40</td></tr><tr><td>France</td><td>1</td><td>–</td><td>–</td></tr></table>
    <table><tr><th>Domestic</th><th># Releases</th><th>Lifetime Gross</th><th>Rank</th></tr><tr><td>Domestic</td><td>1</td><td>$293,144,686</td><td>9</td></tr></table>`;
  assert.deepEqual(leerTaquilla(conPaises).paises, { Spain: 12345678 });
  console.log("✓ Taquilla");
}

// pasarela a Wikimedia: solo lectura y solo Wikidata/Wikipedia
{
  const { urlPermitida } = await import("../lib/wm.mjs");
  assert.ok(urlPermitida("https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q1"));
  assert.ok(urlPermitida("https://query.wikidata.org/sparql?query=SELECT"));
  assert.ok(urlPermitida("https://es.wikipedia.org/api/rest_v1/page/summary/Madrid"));
  assert.equal(urlPermitida("https://www.wikidata.org/w/api.php?action=wbeditentity"), null);
  assert.equal(urlPermitida("https://evil.com/w/api.php?action=query"), null);
  assert.equal(urlPermitida("http://www.wikidata.org/w/api.php?action=query"), null);
  assert.equal(urlPermitida("https://www.wikidata.org.evil.com/w/api.php?action=query"), null);
  console.log("✓ Pasarela a Wikimedia");
}

// plataformas (JustWatch): elige la película del año correcto y agrupa ofertas
{
  const { elegirOfertas } = await import("../lib/plataformas.mjs");
  const edges = [
    { node: { content: { title: "Dune", originalReleaseYear: 1984 }, offers: [{ monetizationType: "RENT", package: { clearName: "Rakuten TV" } }] } },
    { node: { content: { title: "Dune", originalReleaseYear: 2021 }, offers: [{ monetizationType: "BUY", package: { clearName: "Apple TV Store" } }, { monetizationType: "FLATRATE", package: { clearName: "Netflix" } }, { monetizationType: "FLATRATE", package: { clearName: "Netflix Standard with Ads" } }] } },
  ];
  assert.deepEqual(elegirOfertas(edges, { titulo: "Dune", anio: 2021 }), [{ plataforma: "Netflix", tipo: "suscripcion" }, { plataforma: "Apple TV Store", tipo: "compra" }]);
  assert.deepEqual(elegirOfertas(edges, { titulo: "Dune", anio: 1999 }), []);
  console.log("✓ Plataformas");
}

// ---- test de gustos en tu perfil: guardar los gustos no borra tus cines (y al revés); valores acotados
{
  const db = { peliculas: [], preferencias: { cines: [{ id: 402 }] } };
  guardarPreferencias(db, preferenciasValidas({ gustos: { v: 2, w: { "g:Drama": 2, "g:Terror": -7, "g:Nada": 0 }, fecha: "2026-12-02" } }));
  assert.deepEqual(db.preferencias.cines, [{ id: 402 }], "los gustos no tocan los cines");
  assert.deepEqual(db.preferencias.gustos.w, { "g:Drama": 2, "g:Terror": -2 }, "de −2 a 2 y sin ceros");
  guardarPreferencias(db, preferenciasValidas({ cines: [null, { id: 1269 }] })); // un cine vacío dejaba toda la app sin abrir
  assert.equal(db.preferencias.gustos.w["g:Drama"], 2, "los cines no tocan los gustos");
  guardarPreferencias(db, preferenciasValidas({ gustos: null }));
  assert.equal(db.preferencias.gustos, null, "borrar el test");
}
console.log("✓ preferencias: test de gustos y cines por separado");
