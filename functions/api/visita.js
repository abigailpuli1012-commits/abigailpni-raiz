// Cuenta una visita. No guarda cookies, ni IP, ni nada de la persona:
// solo suma uno al contador del día para esa página y esa marca de vídeo.
//
// Se llama desde las páginas con:
//   /api/visita?s=<sitio>&r=<ruta>&v=<marca>   una página abierta
//   ... &de=<procedencia>                     además, por dónde ha entrado
//   ... &c=<destino>                          en vez de visita, un clic
//
// Es una dirección pública (tiene que serlo: la llama el navegador de quien
// visita), así que lleva tres cerrojos para que nadie pueda inflar las cifras:
//   1. Solo cuenta si la llamada viene de una página de Abby.
//   2. Un tope de visitas por IP y minuto.
//   3. Un tope de combinaciones nuevas al día, para que nadie hinche la tabla.

import { avanzarYoutube } from '../_ytapi.js';

const SITIOS = ['web', 'test'];
// Solo se admiten estas palabras: nunca se guarda la dirección de la que viene.
const PROCEDENCIAS = ['directo', 'google', 'buscador', 'youtube', 'instagram', 'facebook',
  'tiktok', 'pinterest', 'ia', 'correo', 'otra'];
const DESTINOS = ['test', 'guia', 'video', 'canal'];
const BOTS = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python-requests/i;

const CASA = /^https?:\/\/((www|test)\.)?abigailpni\.com(\/|$)/;

const POR_MINUTO = 40;      // visitas que admite una misma IP en un minuto
const FILAS_POR_DIA = 300;  // combinaciones distintas de página y marca al día

function limpiar(valor, max) {
  if (!valor) return '';
  return String(valor).slice(0, max).replace(/[^\w\/.\-]/g, '');
}

function deCasa(request) {
  const procede = request.headers.get('origin') || request.headers.get('referer') || '';
  return CASA.test(procede);
}

// El tope por IP vive en la propia base, en una tabla que se limpia sola.
async function demasiadas(db, ip) {
  const minuto = new Date().toISOString().slice(0, 16); // «2026-10-07T12:34»
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS pulsos (
       clave TEXT PRIMARY KEY, minuto TEXT NOT NULL, veces INTEGER NOT NULL DEFAULT 0)`
  ).run();

  const r = await db.prepare(
    `INSERT INTO pulsos (clave, minuto, veces) VALUES (?, ?, 1)
     ON CONFLICT(clave) DO UPDATE SET
       veces = CASE WHEN pulsos.minuto = excluded.minuto THEN pulsos.veces + 1 ELSE 1 END,
       minuto = excluded.minuto
     RETURNING veces`
  ).bind(ip, minuto).first();

  return !!r && r.veces > POR_MINUTO;
}

// El mismo tipo de tope diario para las tablas de clics y de entradas.
async function llena(db, tabla, dia) {
  const r = await db.prepare(`SELECT COUNT(*) AS n FROM ${tabla} WHERE dia = ?`).bind(dia).first();
  return !!r && r.n >= FILAS_POR_DIA * 2;
}

async function contar(request, env, waitUntil) {
  const url = new URL(request.url);
  const nada = new Response(null, {
    status: 204,
    headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
  });

  if (BOTS.test(request.headers.get('user-agent') || '')) return nada;
  if (!deCasa(request)) return nada;

  const db = env.PANEL;
  const ip = request.headers.get('cf-connecting-ip') || 'desconocida';
  if (await demasiadas(db, ip)) return nada;

  // De paso, sin hacer esperar a nadie, se traen datos de YouTube si toca (como mucho
  // un ciclo cada seis horas). Así la pestaña no depende de que Abby abra el panel.
  if (waitUntil) waitUntil(avanzarYoutube(env).catch(() => {}));

  const sitio = SITIOS.includes(url.searchParams.get('s')) ? url.searchParams.get('s') : 'web';
  const ruta = limpiar(url.searchParams.get('r'), 120) || '/';
  const marca = limpiar(url.searchParams.get('v'), 32);
  const dia = new Date().toISOString().slice(0, 10);

  const destino = url.searchParams.get('c');
  if (destino !== null) {
    if (!DESTINOS.includes(destino)) return nada;
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS clics (
         dia TEXT NOT NULL, ruta TEXT NOT NULL, destino TEXT NOT NULL, marca TEXT NOT NULL,
         clics INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, ruta, destino, marca))`
    ).run();
    if (await llena(db, 'clics', dia)) return nada;
    await db.prepare(
      `INSERT INTO clics (dia, ruta, destino, marca, clics) VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(dia, ruta, destino, marca) DO UPDATE SET clics = clics + 1`
    ).bind(dia, ruta, destino, marca).run();
    return nada;
  }

  // Si la combinación es nueva y hoy ya hay demasiadas, no se admite: así nadie
  // puede llenar la tabla inventándose páginas o marcas.
  const existe = await db.prepare(
    'SELECT 1 FROM trafico WHERE dia = ? AND sitio = ? AND ruta = ? AND marca = ?'
  ).bind(dia, sitio, ruta, marca).first();

  if (!existe) {
    const cuantas = await db.prepare('SELECT COUNT(*) AS n FROM trafico WHERE dia = ?').bind(dia).first();
    if (cuantas && cuantas.n >= FILAS_POR_DIA) return nada;
  }

  await db.prepare(
    `INSERT INTO trafico (dia, sitio, ruta, marca, visitas) VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(dia, sitio, ruta, marca) DO UPDATE SET visitas = visitas + 1`
  ).bind(dia, sitio, ruta, marca).run();

  const de = url.searchParams.get('de');
  if (PROCEDENCIAS.includes(de)) {
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS entradas (
         dia TEXT NOT NULL, ruta TEXT NOT NULL, de TEXT NOT NULL, marca TEXT NOT NULL,
         veces INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, ruta, de, marca))`
    ).run();
    if (await llena(db, 'entradas', dia)) return nada;
    await db.prepare(
      `INSERT INTO entradas (dia, ruta, de, marca, veces) VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(dia, ruta, de, marca) DO UPDATE SET veces = veces + 1`
    ).bind(dia, ruta, de, marca).run();
  }

  return nada;
}

export const onRequestGet = ({ request, env, waitUntil }) => contar(request, env, waitUntil);
export const onRequestPost = ({ request, env, waitUntil }) => contar(request, env, waitUntil);

export const onRequestOptions = () =>
  new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    },
  });
