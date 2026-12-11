// Contador propio de la web. Suma visitas, por dónde entran (solo una palabra:
// «google», «youtube», «directo»…) y qué botones se pulsan (test, guía, vídeo).
//
// No usa cookies, no manda la IP ni la dirección de la que vienes, y no
// identifica a nadie: solo suma uno a un contador. Por eso no necesita banner.
//
// Las visitas de Abby no cuentan: al abrir el panel, o una dirección con
// ?nocontar=1, ese navegador queda apuntado como «de casa».
(function () {
  try {
    var parametros = new URLSearchParams(location.search);
    var marca = (parametros.get('v') || '').slice(0, 40);

    var deCasa = !!navigator.webdriver;
    try {
      if (parametros.get('nocontar') === '1') localStorage.setItem('sb_no_contar', '1');
      if (localStorage.getItem('sb_no_contar') === '1') deCasa = true;
    } catch (e) { /* navegador sin almacenamiento: cuenta como una más */ }

    var mandar = function (extra) {
      if (deCasa) return;
      var destino = '/api/visita?s=web&r=' + encodeURIComponent(location.pathname) +
        (marca ? '&v=' + encodeURIComponent(marca) : '') + extra;
      if (navigator.sendBeacon) navigator.sendBeacon(destino);
      else fetch(destino, { method: 'POST', keepalive: true });
    };

    // Por dónde ha entrado. Si viene de otra página de la propia web no es una
    // entrada, y no se apunta nada.
    var procedencia = function (referente) {
      if (!referente) return 'directo';
      var h = '';
      try { h = new URL(referente).hostname.toLowerCase(); } catch (e) { return 'otra'; }
      if (/(^|\.)abigailpni\.com$/.test(h)) return '';
      if (/youtube|youtu\.be/.test(h)) return 'youtube';
      if (/^mail\.|outlook|\.gm$|systeme/.test(h)) return 'correo';
      if (/chatgpt|openai|perplexity|gemini|copilot|claude\.ai/.test(h)) return 'ia';
      if (/(^|\.)google\.|googlequicksearchbox/.test(h)) return 'google';
      if (/bing\.|duckduckgo|ecosia|yahoo|brave/.test(h)) return 'buscador';
      if (/instagram/.test(h)) return 'instagram';
      if (/facebook|fb\.com/.test(h)) return 'facebook';
      if (/tiktok/.test(h)) return 'tiktok';
      if (/pinterest/.test(h)) return 'pinterest';
      return 'otra';
    };
    var de = procedencia(document.referrer);
    mandar(de ? '&de=' + de : '');

    // Qué botón pulsa.
    var haciaDonde = function (u) {
      var h = u.hostname.replace(/^www\./, '');
      if (h === 'abigailpni.com') {
        if (/^\/test(\/|$)/.test(u.pathname)) return 'test';
        if (/^\/guia(\/|$)/.test(u.pathname)) return 'guia';
      }
      if (h === 'youtu.be') return 'video';
      if (h === 'youtube.com') return /^\/(watch|shorts\/)/.test(u.pathname) ? 'video' : 'canal';
      return '';
    };
    var alPulsar = function (e) {
      if (e.type === 'auxclick' && e.button !== 1) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var d = '';
      try { d = haciaDonde(new URL(a.href, location.href)); } catch (err) { return; }
      if (d) mandar('&c=' + d);
    };
    document.addEventListener('click', alPulsar, true);
    document.addEventListener('auxclick', alPulsar, true);

    // Si viene de un vídeo, la marca viaja con ella por los enlaces de Abby (otras entradas,
    // la guía, el test), para saber qué vídeo acaba trayendo el correo o la compra.
    // No se guarda nada suyo en el navegador: solo se añade ?v= a los enlaces.
    if (marca) {
      var enlaces = document.querySelectorAll('a[href]');
      for (var i = 0; i < enlaces.length; i++) {
        var u;
        try { u = new URL(enlaces[i].getAttribute('href'), location.href); } catch (e) { continue; }
        if (!/^(www\.)?abigailpni\.com$/.test(u.hostname) || u.protocol.indexOf('http') !== 0) continue;
        if (u.searchParams.has('v')) continue;
        u.searchParams.set('v', marca);
        enlaces[i].setAttribute('href', u.href);
      }
    }
  } catch (e) {
    /* si falla, la página sigue funcionando igual */
  }
})();
