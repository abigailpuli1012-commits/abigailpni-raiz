/* La pestaña «Blog» del panel. Pinta lo que le da /api/panel/blog.
   Se refresca sola. Todo texto que viene del servidor se escapa. */
(function () {
  'use strict';

  // Las visitas desde los aparatos de Abby no cuentan (lo lee js/medir.js).
  try { localStorage.setItem('sb_no_contar', '1'); } catch (e) { /* sin almacenamiento */ }

  const raiz = document.getElementById('vistaBlog');
  if (!raiz) return;

  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const nf = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fecha = (s) => s.split('-').reverse().slice(0, 2).join('/');
  const veces = (n, uno, varios) => `${nf(n)} ${n === 1 ? uno : varios}`;
  const el = (id) => document.getElementById(id);

  const ORIGEN = {
    directo: ['❔', 'No se sabe', 'Enlace pegado, WhatsApp, la app de YouTube o la dirección escrita a mano.'],
    google: ['🔍', 'Google'], buscador: ['🔎', 'Otro buscador'], youtube: ['📺', 'YouTube (enlace sin marca)'],
    instagram: ['📸', 'Instagram'], facebook: ['👥', 'Facebook'], tiktok: ['🎵', 'TikTok'],
    pinterest: ['📌', 'Pinterest'], ia: ['🤖', 'Un chat de inteligencia artificial'],
    correo: ['💌', 'Un correo'], otra: ['🔗', 'Otra web'],
  };

  let D = null;
  let dias = 7;
  let activo = false;
  let titulos = null; // ruta -> título, sacado del propio índice del blog

  function nombre(ruta) {
    if (ruta === '/') return 'La portada';
    if (ruta === '/blog') return 'Página con todos los artículos';
    if (titulos && titulos[ruta]) return titulos[ruta];
    const s = ruta.split('/').pop().replace(/-/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  async function leerTitulos() {
    if (titulos) return;
    const t = {};
    try {
      const html = await (await fetch('/blog/')).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('article.entrada a[href^="/blog/"]').forEach((a) => {
        const h = a.querySelector('.t');
        if (h) t[a.getAttribute('href').replace(/\.html$/, '')] = h.textContent.trim();
      });
    } catch (e) { /* sin títulos se usa el nombre de la dirección */ }
    titulos = t;
  }

  const traductor = (sig, hago) => `<div class="yt-traductor">
    <div><h4>💡 Qué significa</h4><p>${esc(sig)}</p></div>
    <div class="yt-hago"><h4>🛠️ Qué hago</h4><p>${esc(hago)}</p></div></div>`;

  // Una fila con nombre, número y barra. Se lee igual en el móvil.
  const fila = (icono, titulo, nota, n, tope) => `<div class="bl-fila">
    <div class="bl-cab"><span class="bl-nom">${icono ? icono + ' ' : ''}${esc(titulo)}</span><b>${nf(n)}</b></div>
    <div class="bl-pista"><span style="width:${n ? Math.max(3, (n / tope) * 100) : 0}%"></span></div>
    ${nota ? `<small>${esc(nota)}</small>` : ''}</div>`;

  const bloque = (titulo, nota, cuerpo) => `<details open><summary>${titulo} <span class="flecha">▾</span></summary>
    <div class="cuerpo">${nota ? `<p class="nota">${nota}</p>` : ''}${cuerpo}</div></details>`;

  const tarjeta = (clase, icono, rotulo, cifra, pie) => `<div class="grande ${clase}"><div class="icono">${icono}</div>
    <p class="rotulo">${rotulo}</p><p class="cifra${cifra === '—' ? ' vacia' : ''}">${cifra}</p><p class="pie">${esc(pie)}</p></div>`;

  function pintar() {
    const d = D;
    const pocas = d.visitas < 50;
    const sinNuevo = !d.desdeNuevo;
    // Si el recuento de clics empezó a mitad del periodo, se dice.
    const parcial = d.desdeNuevo && d.desdeNuevo > d.desde ? ` (desde el ${fecha(d.desdeNuevo)})` : '';

    let comparado = `en los últimos ${d.dias} días`;
    if (d.antes != null) {
      const dif = d.visitas - d.antes;
      comparado = dif === 0 ? 'igual que los días anteriores'
        : `${nf(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que los ${d.dias} días anteriores`;
    }
    const deCien = d.visitasConClics ? Math.round((d.botones.test / d.visitasConClics) * 100) : null;

    const vistazo = '<div class="vistazo">' +
      tarjeta('a', '👀', 'Visitas al blog', nf(d.visitas), comparado) +
      tarjeta('b', '🥗', 'Clics en el test', sinNuevo ? '—' : nf(d.botones.test),
        sinNuevo ? 'todavía sin datos' : deCien == null ? 'sin visitas aún' : `${deCien} de cada 100 visitas${parcial}`) +
      tarjeta('c', '📗', 'Clics a la guía', sinNuevo ? '—' : nf(d.botones.guia),
        sinNuevo ? 'todavía sin datos' : `pulsaron para verla${parcial}`) +
      '</div>';

    // ---- cada día ----
    const tope = Math.max(1, ...d.serie.map((x) => x.n));
    const mejor = d.serie.reduce((a, b) => (b.n > a.n ? b : a), d.serie[0]);
    const barras = `<div class="bl-dias" role="img" aria-label="Visitas por día">${d.serie.map((x) =>
      `<span title="${fecha(x.dia)}: ${x.n}"><i style="height:${x.n ? Math.max(5, (x.n / tope) * 100) : 0}%">${
        d.dias === 7 ? `<em>${x.n}</em>` : ''}</i>${d.dias === 7 ? `<u>${fecha(x.dia)}</u>` : ''}</span>`).join('')}</div>` +
      (d.dias === 7 ? '' : `<p class="yt-chico">Del ${fecha(d.desde)} al ${fecha(d.hasta)}.</p>`);

    const bDias = bloque('📈 Cada día', 'Páginas abiertas cada día. <b>No son personas</b>: si alguien lee tres entradas, suma tres.',
      barras + traductor(
        d.visitas === 0 ? 'En este periodo no ha entrado nadie que se haya podido contar.'
          : `El mejor día fue el ${fecha(mejor.dia)}, con ${veces(mejor.n, 'visita', 'visitas')}.`,
        pocas ? 'Con tan pocas visitas, un día alto o bajo no dice nada. No cambies nada por esto.'
          : 'Si hay un pico, piensa qué publicaste ese día y repítelo.'));

    // ---- qué leen ----
    const pags = d.paginas.filter((p) => p.visitas > 0 || p.test > 0);
    const topeP = Math.max(1, ...pags.map((p) => p.visitas));
    const lista = pags.map((p) => fila('', nombre(p.ruta),
      p.test ? `🥗 ${veces(p.test, 'clic', 'clics')} en el test` : '', p.visitas, topeP));
    const entradas = pags.filter((p) => p.ruta.startsWith('/blog/'));
    const conTest = pags.filter((p) => p.test).sort((a, b) => b.test - a.test)[0];
    const bLeen = bloque('📖 Qué leen', 'De la más abierta a la menos.',
      (lista.length ? lista.slice(0, 6).join('') +
        (lista.length > 6 ? `<details class="bl-mas"><summary>Ver ${lista.length - 6} más</summary>${lista.slice(6).join('')}</details>` : '')
        : '<p class="sinnada">Aún no hay visitas en este periodo.</p>') +
      traductor(
        entradas.length ? `La entrada que más se abre es «${nombre(entradas[0].ruta)}».` : 'Todavía no se ha abierto ninguna entrada.',
        pocas ? 'Aún no cambies nada: son pocas visitas para saber qué tema gusta.'
          : conTest ? `Desde «${nombre(conTest.ruta)}» es desde donde más van al test. Enlázala desde otras entradas.`
            : 'Enlaza la entrada más leída desde la descripción de tus vídeos.'));

    // ---- de dónde llegan ----
    const conMarca = {};
    const sinMarca = {};
    for (const e of d.entradas) {
      if (e.marca) conMarca[e.marca] = (conMarca[e.marca] || 0) + e.n;
      else sinMarca[e.de] = (sinMarca[e.de] || 0) + e.n;
    }
    const marcas = Object.entries(conMarca).sort((a, b) => b[1] - a[1]);
    const webs = Object.entries(sinMarca).sort((a, b) => b[1] - a[1]);
    const totalE = d.entradas.reduce((s, e) => s + e.n, 0);
    const topeE = Math.max(1, ...marcas.map((x) => x[1]), ...webs.map((x) => x[1]));
    const delVideo = marcas.reduce((s, x) => s + x[1], 0);
    const llegan = totalE
      ? '<p class="bl-sub">🎬 Por tus enlaces marcados de YouTube</p>' +
        (marcas.length ? marcas.map(([m, n]) => fila('', nombre('/blog/' + m), `enlace ?v=${m}`, n, topeE)).join('')
          : '<p class="sinnada">Nadie todavía.</p>') +
        '<p class="bl-sub">🚪 Por otros sitios</p>' +
        (webs.length ? webs.map(([k, n]) => {
          const o = ORIGEN[k] || ORIGEN.otra;
          return fila(o[0], o[1], o[2] || '', n, topeE);
        }).join('') : '<p class="sinnada">Nadie todavía.</p>')
      : '<p class="sinnada">Todavía no hay datos. Se apuntan desde que se publicó esta pestaña.</p>';
    const bDonde = bloque('🧭 De dónde llegan', `Cada vez que alguien <b>entra desde fuera</b> en la web${parcial}.`,
      llegan + traductor(
        !totalE ? 'En cuanto entre alguien, aquí se verá por dónde.'
          : `De ${veces(totalE, 'entrada', 'entradas')}, ${nf(delVideo)} ${delVideo === 1 ? 'vino' : 'vinieron'} de un enlace marcado de tus vídeos.`,
        !totalE ? 'Nada. Esperar.'
          : delVideo === 0 ? 'Comprueba que la primera línea de cada vídeo sea el enlace con ?v=.'
            : sinMarca.google ? 'Google ya te manda gente. Sigue publicando entradas.'
              : 'Pon siempre el enlace marcado en la primera línea de cada vídeo.'));

    // ---- qué pulsan ----
    const b = d.botones;
    const topeB = Math.max(1, b.test, b.guia, b.video, b.canal);
    const bPulsan = bloque('👆 Qué pulsan', `Botones y enlaces pulsados en la portada y el blog${parcial}.`,
      (sinNuevo ? '<p class="sinnada">Todavía no hay datos.</p>'
        : fila('🥗', 'El test', '', b.test, topeB) + fila('📗', 'La guía', '', b.guia, topeB) +
          fila('▶️', 'Un vídeo concreto', '', b.video, topeB) + fila('📺', 'Tu canal', '', b.canal, topeB)) +
      traductor(
        'Un clic es que pulsaron. No quiere decir que terminaran el test ni que compraran.',
        pocas || sinNuevo || deCien == null ? 'Nada todavía. Deja que se junten al menos 50 visitas.'
          : deCien < 3 ? 'Pocas pulsan el test: prueba a decirlo con otras palabras en la entrada más leída.'
            : 'El test se está pulsando. No toques los botones.'));

    // ---- lo que no se sabe ----
    const bNo = `<details><summary>🙈 Lo que aquí no se puede saber <span class="flecha">▾</span></summary><div class="cuerpo">
      <ul class="bl-no">
        <li><b>La app de YouTube no dice de dónde viene la gente.</b> Solo se reconoce lo que entra con tu enlace marcado (?v=).</li>
        <li><b>Si terminan el test.</b> Está en Systeme: desde aquí solo se ve el clic.</li>
        <li><b>Qué buscaron en Google.</b> Eso se mira en <a href="https://search.google.com/search-console" target="_blank" rel="noopener">Search Console</a>.</li>
        <li><b>Cuántas personas distintas son.</b> No hay cookies: se cuentan páginas abiertas.</li>
      </ul>
      <p class="yt-chico">Se descartan los robots que se identifican como tales. Tus visitas no cuentan en los aparatos donde abras este panel.${
        d.primerDia ? ` Hay visitas contadas desde el ${fecha(d.primerDia)}; las de los primeros días pueden incluir pruebas nuestras.` : ''}</p>
    </div></details>`;

    // Al refrescar solo, no se le cierra ni se le abre nada.
    const clave = (x) => x.classList.contains('bl-mas') ? 'mas' : x.querySelector('summary').textContent.trim();
    const antes = new Map([...el('blContenido').querySelectorAll('details')].map((x) => [clave(x), x.open]));
    el('blContenido').innerHTML = vistazo + bDias + bLeen + bDonde + bPulsan + bNo;
    el('blContenido').querySelectorAll('details').forEach((x) => { if (antes.has(clave(x))) x.open = antes.get(clave(x)); });
  }

  async function cargar() {
    const pedidos = dias;
    try {
      const [r] = await Promise.all([fetch(`/api/panel/blog?dias=${pedidos}`, { cache: 'no-store' }), leerTitulos()]);
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) throw new Error(r.status);
      const nuevo = await r.json();
      if (pedidos !== dias) return;
      D = nuevo;
      el('blEstado').textContent = `Del ${fecha(D.desde)} al ${fecha(D.hasta)} · se actualiza solo`;
      pintar();
    } catch (e) {
      el('blEstado').textContent = 'No he podido leer los datos. Vuelvo a intentarlo en un minuto.';
    }
  }

  function construir() {
    raiz.innerHTML = `<p class="sub" id="blEstado">Cargando…</p>
      <div class="periodos" id="blPeriodos">
        <button type="button" data-dias="7" aria-pressed="true">7 días</button>
        <button type="button" data-dias="30" aria-pressed="false">30 días</button>
        <button type="button" data-dias="90" aria-pressed="false">3 meses</button>
      </div><div id="blContenido"></div>`;
    el('blPeriodos').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      el('blPeriodos').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dias = Number(b.dataset.dias);
      cargar();
    });
  }

  document.addEventListener('vista-panel', (e) => {
    activo = e.detail === 'blog';
    if (!activo) return;
    if (!el('blContenido')) construir();
    cargar();
  });
  setInterval(() => { if (activo && !document.hidden) cargar(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (activo && !document.hidden) cargar(); });
})();
