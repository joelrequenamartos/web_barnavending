// /pedido: el cliente consulta su pedido (api/seguimiento.mjs).
// Con el enlace de los correos (?n=…&t=…) se abre solo; si no, pide nº de pedido y correo.
(function () {
  'use strict';

  // pasos que se ven en la línea de tiempo (los demás estados salen solo en el historial)
  var PASOS = [
    { id: 'nuevo', nombre: 'Recibido', icono: '📝' },
    { id: 'pendiente-pago', nombre: 'Pendiente de pago', icono: '💳' },
    { id: 'pagado', nombre: 'Pago recibido', icono: '✅' },
    { id: 'preparando', nombre: 'Preparando', icono: '📦' },
    { id: 'enviado', nombre: 'Enviado', icono: '🚚' },
    { id: 'en-reparto', nombre: 'En reparto', icono: '📍' },
    { id: 'entregado', nombre: 'Entregado', icono: '🎉' }
  ];
  var FUERA = { incidencia: '⚠️', cancelado: '✖️', reembolsado: '↩️' };

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function euros(c) { return ((Number(c) || 0) / 100).toFixed(2).replace('.', ',') + ' €'; }
  function fecha(iso, hora) {
    return new Date(iso).toLocaleString('es-ES', hora ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function error(t) { var e = $('error'); e.textContent = t || ''; e.hidden = !t; }

  function pintar(p) {
    var actual = PASOS.map(function (s) { return s.id; }).indexOf(p.estado);
    // si está en incidencia, la línea llega hasta el último paso normal por el que pasó
    if (actual === -1) {
      (p.historial || []).forEach(function (h) { var i = PASOS.map(function (s) { return s.id; }).indexOf(h.estado); if (i > actual) actual = i; });
    }
    var fechas = {};
    (p.historial || []).forEach(function (h) { fechas[h.estado] = h.fecha; });
    var fuera = FUERA[p.estado];
    var cancelado = p.estado === 'cancelado' || p.estado === 'reembolsado';

    var linea = cancelado ? '' : '<ol class="pedido-linea">' + PASOS.map(function (s, i) {
      var cls = i < actual ? 'is-hecho' : i === actual && !fuera ? 'is-actual' : i === actual ? 'is-hecho' : '';
      return '<li class="' + cls + '"><span class="pl-icono" aria-hidden="true">' + s.icono + '</span>' +
        '<span class="pl-nombre">' + esc(s.nombre) + '</span>' +
        (fechas[s.id] && i <= actual ? '<span class="pl-fecha">' + esc(fecha(fechas[s.id], true)) + '</span>' : '') + '</li>';
    }).join('') + '</ol>';

    // el mensaje del recuadro es solo el del paso actual (los anteriores siguen en el historial)
    var ultimo = (p.historial || [])[(p.historial || []).length - 1];
    var mensajeActual = ultimo && ultimo.estado === p.estado ? ultimo.mensaje : null;
    var histHTML = (p.historial || []).slice().reverse().map(function (h) {
      return '<li><strong>' + esc(h.nombre) + '</strong><span>' + esc(fecha(h.fecha, true)) + '</span>' +
        (h.mensaje ? '<p>' + esc(h.mensaje) + '</p>' : '') + '</li>';
    }).join('');

    $('ficha').innerHTML =
      '<div class="pf-cab">' +
        '<div><p class="pf-num">Pedido ' + esc(p.numero) + '</p><p class="pf-fecha">Hecho el ' + esc(fecha(p.creado)) + '</p></div>' +
        '<button type="button" class="pf-otro" id="otro">Consultar otro pedido</button>' +
      '</div>' +
      '<div class="pf-estado' + (fuera ? ' pf-estado--' + p.estado : '') + '">' +
        '<span class="pf-estado-icono" aria-hidden="true">' + (fuera || (PASOS[actual] || {}).icono || '📦') + '</span>' +
        '<div><p class="pf-estado-nombre">' + esc(p.estadoNombre) + '</p><p>' + esc(p.mensajeEstado) + '</p>' +
        (p.seguimiento ? '<p class="pf-seg">Número de seguimiento: <strong>' + esc(p.seguimiento) + '</strong></p>' : '') +
        (mensajeActual ? '<p class="pf-msg">' + esc(mensajeActual) + '</p>' : '') +
        '</div>' +
      '</div>' +
      linea +
      '<div class="pf-cols">' +
        '<div class="pf-caja"><h2>Lo que has pedido</h2><table class="pf-lineas">' +
          (p.lineas || []).map(function (l) {
            return '<tr><td>' + l.cantidad + ' ×</td><td>' + esc(l.nombre) + '</td><td>' + euros(l.total) + '</td></tr>';
          }).join('') +
          (p.descuento ? '<tr class="pf-sub"><td></td><td>Descuento</td><td>−' + euros(p.descuento) + '</td></tr>' : '') +
          '<tr class="pf-sub"><td></td><td>Envío</td><td>' + (p.envio ? euros(p.envio) : 'Gratis') + '</td></tr>' +
          '<tr class="pf-total"><td></td><td>Total</td><td>' + euros(p.total) + '</td></tr>' +
        '</table></div>' +
        '<div class="pf-caja"><h2>Historial</h2><ul class="pf-hist">' + histHTML + '</ul>' +
          '<p class="pf-ayuda">¿Alguna duda? Responde al correo del pedido o escríbenos a <a href="mailto:tcgbarnavending@gmail.com">tcgbarnavending@gmail.com</a>.</p></div>' +
      '</div>';

    $('formBuscar').hidden = true;
    $('ficha').hidden = false;
    $('otro').addEventListener('click', function () {
      $('ficha').hidden = true;
      $('formBuscar').hidden = false;
      history.replaceState(null, '', location.pathname);
      $('numero').focus();
    });
  }

  function pedir(opciones) {
    return fetch('/api/seguimiento' + (opciones.query || ''), opciones.body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(opciones.body)
    } : {}).then(function (r) { return r.json().catch(function () { return {}; }); });
  }

  $('formBuscar').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var numero = $('numero').value.trim().toUpperCase().replace(/\s+/g, '');
    var correo = $('correo').value.trim();
    if (!/^BV-\d{4}-[A-Z0-9]{4}$/.test(numero)) { error('El número de pedido tiene esta forma: BV-1207-K7Q2.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { error('Escribe el correo con el que hiciste el pedido.'); return; }
    error('');
    var b = ev.target.querySelector('button');
    b.disabled = true; b.textContent = 'Buscando…';
    pedir({ body: { numero: numero, correo: correo } }).then(function (d) {
      if (d.ok) { pintar(d.pedido); return; }
      error('No encontramos ningún pedido con ese número y ese correo. Revisa que estén bien escritos.');
    }).catch(function () {
      error('No hemos podido conectar. Inténtalo de nuevo en un momento.');
    }).then(function () { b.disabled = false; b.textContent = 'Ver mi pedido'; });
  });

  // enlace de los correos
  var u = new URLSearchParams(location.search);
  if (u.get('n')) $('numero').value = u.get('n');
  if (u.get('n') && u.get('t')) {
    $('formBuscar').classList.add('is-cargando');
    pedir({ query: '?n=' + encodeURIComponent(u.get('n')) + '&t=' + encodeURIComponent(u.get('t')) }).then(function (d) {
      if (d.ok) pintar(d.pedido);
      else error('Este enlace ya no es válido. Escribe tu número de pedido y tu correo.');
    }).catch(function () {
      error('No hemos podido conectar. Inténtalo de nuevo en un momento.');
    }).then(function () { $('formBuscar').classList.remove('is-cargando'); });
  }
})();
