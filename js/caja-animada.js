// Caja Misteriosa animada: caja abierta de la que salen sobres (estilos en css/caja-animada.css).
//
// Se ven 3, 5 o 7 sobres según el tamaño de la caja (es una muestra, no la cantidad real) y el más
// vistoso va en el centro. Las fotos de cada tipo de sobre están en «fotos» de
// datos/productos.json → cajasMisteriosas.tipos (ficheros en imagenes/cajas-misteriosas/sobres/).
//
// Dos formas de usarla:
//   - Desde JS (js/tienda.js):  CajaAnimada.html(producto, tipos, 'lugar')
//   - En HTML estático:         <div data-caja="caja-misteriosa-pokemon-media"></div>
//     (se rellena sola leyendo /datos/productos.json).
// Los sobres suben cuando la caja aparece en pantalla, y solo la primera vez en cada sitio:
// si la tarjeta se vuelve a pintar (por ejemplo al añadir a la cesta) ya sale con los sobres fuera.
(function () {
  'use strict';

  var MUESTRA = { basica: 3, media: 5, premium: 7 };
  var PRESTIGIO = ['aniversario-jp', 'aniversario-kr', 'pokemon-es', 'onepiece-jp', 'dragonball-jp', 'pokemon-jp', 'pokemon-kr', 'carta-ar'];
  var COLORES = { pokemon: ['#E53935', '#A61B1B', '#FF7466'], variada: ['#7B4DFF', '#3E1FA8', '#A88BFF'] };
  var CARPETA = '/imagenes/cajas-misteriosas/sobres/';
  var vistas = {};
  var n = 0;
  var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function caja(linea, parte) {
    var c = COLORES[linea] || COLORES.pokemon;
    var id = 'ca' + (++n);
    if (parte === 'fondo') {
      return '<svg class="ca-fondo" viewBox="0 0 200 170" aria-hidden="true"><defs>' +
        '<radialGradient id="' + id + 'l" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#FFE08A" stop-opacity=".95"/><stop offset=".45" stop-color="#FFB347" stop-opacity=".35"/><stop offset="1" stop-color="#FFB347" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="' + id + 'i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05060C"/><stop offset="1" stop-color="#3A2A10"/></linearGradient></defs>' +
        '<ellipse cx="100" cy="158" rx="84" ry="9" fill="#000" opacity=".45"/>' +
        '<ellipse class="ca-luz" cx="100" cy="40" rx="90" ry="62" fill="url(#' + id + 'l)"/>' +
        '<polygon class="ca-solapa izq" points="30,60 100,35 86,4 18,26" fill="' + c[1] + '"/>' +
        '<polygon class="ca-solapa izq" points="30,60 100,35 86,4 18,26" fill="#000" opacity=".2"/>' +
        '<polygon class="ca-solapa der" points="100,35 170,60 184,28 116,4" fill="' + c[2] + '" opacity=".9"/>' +
        '<polygon points="30,60 100,35 170,60 100,85" fill="url(#' + id + 'i)"/></svg>';
    }
    return '<svg class="ca-frente" viewBox="0 0 200 170" aria-hidden="true"><defs>' +
      '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD700"/><stop offset=".5" stop-color="#FF8C00"/><stop offset="1" stop-color="#FF4444"/></linearGradient></defs>' +
      '<polygon points="30,60 100,85 100,155 30,130" fill="url(#' + id + 'a)"/>' +
      '<polygon points="100,85 170,60 170,130 100,155" fill="' + c[1] + '"/>' +
      '<polygon points="100,85 170,60 170,130 100,155" fill="#000" opacity=".25"/>' +
      '<polygon points="128,75 142,70 142,140 128,145" fill="url(#' + id + 'f)" opacity=".9"/>' +
      '<polygon points="30,60 100,85 95,99 22,73" fill="' + c[2] + '"/>' +
      '<polygon points="100,85 170,60 179,73 105,99" fill="' + c[0] + '"/>' +
      '<polygon points="100,85 170,60 179,73 105,99" fill="#000" opacity=".2"/>' +
      '<text class="ca-interrogante" x="0" y="0" transform="translate(64 136) skewY(19.6)" text-anchor="middle" ' +
      'font-family="Space Grotesk, Arial, sans-serif" font-weight="700" font-size="42" fill="url(#' + id + 'f)" stroke="#07080F" stroke-width="1.5">?</text></svg>';
  }

  // qué sobres se dibujan: uno de cada tipo (del más vistoso al menos) y se repite hasta llegar a la muestra
  function muestra(p, tipos) {
    var quedan = {};
    (p.contenido || []).forEach(function (c) { quedan[c.tipo] = (quedan[c.tipo] || 0) + c.cantidad; });
    var orden = PRESTIGIO.filter(function (t) { return quedan[t]; });
    Object.keys(quedan).forEach(function (t) { if (orden.indexOf(t) === -1) orden.push(t); });
    var max = MUESTRA[p.tamano] || 5, elegidos = [], usadas = {};
    while (elegidos.length < max && orden.some(function (t) { return quedan[t]; })) {
      orden.forEach(function (t) {
        if (!quedan[t] || elegidos.length >= max) return;
        quedan[t]--;
        var fotos = (tipos[t] && tipos[t].fotos) || [];
        usadas[t] = (usadas[t] || 0) + 1;
        elegidos.push(fotos.length ? fotos[(usadas[t] - 1) % fotos.length] : null);
      });
    }
    // el primero (el mejor) en el centro y los demás alternando a los lados
    var fila = [];
    elegidos.forEach(function (f, i) { if (i % 2) fila.unshift(f); else fila.push(f); });
    return fila;
  }

  function html(p, tipos, lugar) {
    var clave = (lugar || '') + '|' + p.id;
    var fila = muestra(p, tipos || {});
    var mitad = (fila.length - 1) / 2;
    var paso = Math.min(15, 52 / Math.max(1, fila.length - 1));
    var sobres = fila.map(function (foto, i) {
      var off = i - mitad;
      var estilo = '--a:' + (off * paso).toFixed(1) + ';--r:' + (40 - Math.abs(off) * 7) + ';--x:' + (off * 13) +
        ';--z:' + (10 - Math.round(Math.abs(off) * 2)) + ';--d:' + (0.15 + i * 0.09).toFixed(2) + 's';
      return '<div class="ca-sobre" style="' + estilo + '">' +
        (foto ? '<img src="' + CARPETA + foto + '.webp" alt="" loading="lazy" decoding="async" />' : '<div class="ca-carta">AR</div>') +
        '</div>';
    }).join('');
    return '<div class="caja-animada' + (vistas[clave] || quieto ? '' : ' ca-espera') + '" data-ca-clave="' + clave + '" aria-hidden="true">' +
      '<div class="ca-capas">' + caja(p.linea, 'fondo') + '<div class="ca-sobres">' + sobres + '</div>' + caja(p.linea, 'frente') + '</div></div>';
  }

  // ── entrada al aparecer en pantalla ──
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      entrar(e.target);
    });
  }, { threshold: 0.35 }) : null;

  function entrar(el) {
    vistas[el.getAttribute('data-ca-clave')] = true;
    el.offsetWidth; // fija la posición de espera antes de soltar los sobres
    el.classList.add('ca-entrando');
    el.classList.remove('ca-espera');
    setTimeout(function () { el.classList.remove('ca-entrando'); }, 1600);
  }

  function vigilar(raiz) {
    (raiz.querySelectorAll ? raiz : document).querySelectorAll('.caja-animada.ca-espera').forEach(function (el) {
      if (el._caVigilada) return;
      el._caVigilada = true;
      if (io) io.observe(el); else entrar(el);
    });
  }

  // ── huecos en HTML estático: <div data-caja="id"> ──
  var datos = null;
  function cargar() {
    if (!datos) datos = fetch('/datos/productos.json').then(function (r) { return r.json(); });
    return datos;
  }
  function rellenar(raiz) {
    var huecos = (raiz || document).querySelectorAll('[data-caja]:not([data-ca-lista])');
    if (!huecos.length) return;
    cargar().then(function (d) {
      var tipos = (d.cajasMisteriosas || {}).tipos || {};
      huecos.forEach(function (h) {
        var p = d.productos.filter(function (q) { return q.id === h.getAttribute('data-caja'); })[0];
        if (!p) return;
        h.setAttribute('data-ca-lista', '');
        h.innerHTML = html(p, tipos, h.getAttribute('data-lugar') || 'pagina');
      });
      vigilar(document);
    }).catch(function () { /* sin datos: se queda la imagen de respaldo si la hay */ });
  }

  // las tarjetas de la tienda se pintan y repintan con innerHTML: vigilar lo que se añada
  if ('MutationObserver' in window) {
    new MutationObserver(function (cambios) {
      for (var i = 0; i < cambios.length; i++) if (cambios[i].addedNodes.length) { vigilar(document); return; }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  function iniciar() { rellenar(document); vigilar(document); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();

  window.CajaAnimada = { html: html, rellenar: rellenar };
})();
