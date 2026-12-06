// Contador de visitas propio. Suma una visita al día de hoy para esta página,
// y si la visitante ha llegado por un enlace con marca (?v=sibo), la apunta
// para saber qué vídeo trae gente.
//
// No usa cookies ni guarda nada en el navegador, no manda la IP ni el
// referente, y no identifica a nadie: solo suma uno a un contador.
// Por eso no necesita banner de consentimiento.
(function () {
  try {
    var marca = new URLSearchParams(location.search).get('v') || '';
    var destino =
      '/api/visita?s=web&r=' +
      encodeURIComponent(location.pathname) +
      (marca ? '&v=' + encodeURIComponent(marca.slice(0, 40)) : '');

    if (navigator.sendBeacon) navigator.sendBeacon(destino);
    else fetch(destino, { method: 'POST', keepalive: true });

    // Si viene de un vídeo, la marca viaja con ella por los enlaces de Abby (otras entradas,
    // la guía, el test), para saber qué vídeo acaba trayendo el correo o la compra.
    // Sigue sin guardarse nada en el navegador: solo se añade ?v= a los enlaces.
    if (marca) {
      var limpia = marca.slice(0, 40);
      var enlaces = document.querySelectorAll('a[href]');
      for (var i = 0; i < enlaces.length; i++) {
        var u;
        try { u = new URL(enlaces[i].getAttribute('href'), location.href); } catch (e) { continue; }
        if (!/^(www.)?abigailpni.com$/.test(u.hostname) || u.protocol.indexOf('http') !== 0) continue;
        if (u.searchParams.has('v')) continue;
        u.searchParams.set('v', limpia);
        enlaces[i].setAttribute('href', u.href);
      }
    }
  } catch (e) {
    /* si falla, la página sigue funcionando igual */
  }
})();
