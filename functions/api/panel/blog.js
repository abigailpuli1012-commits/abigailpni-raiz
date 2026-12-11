// Los números de la pestaña «Blog». Protegido por el _middleware de api/panel.
// Cuenta la portada y el blog; la página de la guía tiene su propia pestaña.

const BLOG = `(ruta = '/' OR ruta = '/index.html' OR ruta LIKE '/blog%')`;

const dia = (haceDias) => new Date(Date.now() - haceDias * 86400000).toISOString().slice(0, 10);

// «/blog/x.html», «/blog/x/» y «/blog/x» son la misma página.
const normal = (r) => r.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/(.)\/$/, '$1');

export async function onRequestGet({ request, env }) {
  const pedido = Number(new URL(request.url).searchParams.get('dias'));
  const dias = [7, 30, 90].includes(pedido) ? pedido : 7;
  const hoy = dia(0);
  const desde = dia(dias - 1);
  const antesDesde = dia(dias * 2 - 1);
  const antesHasta = dia(dias);
  const db = env.PANEL;

  await db.prepare(`CREATE TABLE IF NOT EXISTS clics (
     dia TEXT NOT NULL, ruta TEXT NOT NULL, destino TEXT NOT NULL, marca TEXT NOT NULL,
     clics INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, ruta, destino, marca))`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS entradas (
     dia TEXT NOT NULL, ruta TEXT NOT NULL, de TEXT NOT NULL, marca TEXT NOT NULL,
     veces INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, ruta, de, marca))`).run();

  const q = (sql, ...a) => db.prepare(sql).bind(...a).all().then((r) => r.results);
  const [porDia, paginas, antes, primero, clics, entradas, primeroNuevo] = await Promise.all([
    q(`SELECT dia, SUM(visitas) AS n FROM trafico
        WHERE sitio = 'web' AND ${BLOG} AND dia BETWEEN ? AND ? GROUP BY dia`, desde, hoy),
    q(`SELECT ruta, SUM(visitas) AS n FROM trafico
        WHERE sitio = 'web' AND ${BLOG} AND dia BETWEEN ? AND ? GROUP BY ruta`, desde, hoy),
    q(`SELECT COALESCE(SUM(visitas),0) AS n FROM trafico
        WHERE sitio = 'web' AND ${BLOG} AND dia BETWEEN ? AND ?`, antesDesde, antesHasta),
    q(`SELECT MIN(dia) AS d FROM trafico WHERE sitio = 'web' AND ${BLOG}`),
    q(`SELECT ruta, destino, SUM(clics) AS n FROM clics
        WHERE ${BLOG} AND dia BETWEEN ? AND ? GROUP BY ruta, destino`, desde, hoy),
    q(`SELECT de, marca, SUM(veces) AS n FROM entradas
        WHERE ${BLOG} AND dia BETWEEN ? AND ? GROUP BY de, marca`, desde, hoy),
    // Desde cuándo se apuntan procedencias y clics: lo anterior no se sabe.
    q(`SELECT MIN(dia) AS d FROM (SELECT dia FROM entradas UNION ALL SELECT dia FROM clics)`),
  ]);

  const desdeNuevo = primeroNuevo[0]?.d || null;
  const visitas = porDia.reduce((s, f) => s + f.n, 0);
  // Para el «de cada 100»: solo las visitas de los días en que ya se contaban clics.
  const visitasConClics = desdeNuevo
    ? porDia.filter((f) => f.dia >= desdeNuevo).reduce((s, f) => s + f.n, 0)
    : 0;

  const porPagina = {};
  const pagina = (r) => (porPagina[r] ||= { ruta: r, visitas: 0, test: 0 });
  for (const f of paginas) pagina(normal(f.ruta)).visitas += f.n;
  for (const f of clics) if (f.destino === 'test') pagina(normal(f.ruta)).test += f.n;

  const botones = { test: 0, guia: 0, video: 0, canal: 0 };
  for (const f of clics) botones[f.destino] += f.n;

  const mapaDia = Object.fromEntries(porDia.map((f) => [f.dia, f.n]));
  const serie = [];
  for (let i = dias - 1; i >= 0; i--) serie.push({ dia: dia(i), n: mapaDia[dia(i)] || 0 });

  const primerDia = primero[0]?.d || null;
  return Response.json({
    dias, desde, hasta: hoy, primerDia, desdeNuevo,
    visitas,
    // Solo se compara si el periodo anterior estaba entero medido.
    antes: primerDia && primerDia <= antesDesde ? antes[0].n : null,
    visitasConClics,
    botones,
    serie,
    paginas: Object.values(porPagina).sort((a, b) => b.visitas - a.visitas),
    entradas: entradas.sort((a, b) => b.n - a.n),
  }, { headers: { 'cache-control': 'no-store' } });
}
