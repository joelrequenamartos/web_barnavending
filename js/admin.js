// Gestión de pedidos (/admin): lista los pedidos guardados por api/pedido.mjs en Supabase
// y deja cambiar su estado, el nº de seguimiento y unas notas internas.
//
// La clave de aquí es la «publishable» de Supabase: es pública a propósito. Lo que protege los pedidos son las
// reglas de la base de datos (supabase-pedidos.sql): solo los correos de la tabla «administradores», con la
// sesión iniciada, pueden leerlos o cambiarlos.
(function () {
  'use strict';

  var SUPABASE_URL = 'https://fyocrikoyetibdivzolw.supabase.co';
  var SUPABASE_CLAVE = 'sb_publishable_pQIiCGOSzJevwWYCUs5NTg_JujyugEA';

  var ESTADOS = [
    // mismos ids que api/_lib/pedidos.mjs (ESTADOS) y supabase-pedidos.sql
    { id: 'nuevo', nombre: 'Recibido', color: '#4CC9FF' },
    { id: 'pendiente-pago', nombre: 'Pendiente de pago', color: '#FFB347' },
    { id: 'pagado', nombre: 'Pago recibido', color: '#D9A441' },
    { id: 'preparando', nombre: 'Preparando', color: '#F4D35E' },
    { id: 'enviado', nombre: 'Enviado', color: '#A88BFF' },
    { id: 'en-reparto', nombre: 'En reparto', color: '#C77DFF' },
    { id: 'entregado', nombre: 'Entregado', color: '#4ADE80' },
    { id: 'incidencia', nombre: 'Incidencia en el envío', color: '#FF7466' },
    { id: 'cancelado', nombre: 'Cancelado', color: '#8A8A93' },
    { id: 'reembolsado', nombre: 'Reembolsado', color: '#6B7280' }
  ];
  var CERRADOS = ['entregado', 'cancelado', 'reembolsado']; // fuera de «Por hacer»
  var porEstado = {};
  ESTADOS.forEach(function (e) { porEstado[e.id] = e; });

  var $ = function (id) { return document.getElementById(id); };
  var pedidos = [];
  var filtro = { estado: 'activos', q: '' };
  var abierto = null; // id del pedido que se ve en el detalle

  if (!window.supabase) { aviso('No se ha podido cargar Supabase. Revisa la conexión y recarga.'); return; }
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE);

  // ── utilidades ──
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function euros(c) { return ((Number(c) || 0) / 100).toFixed(2).replace('.', ',') + ' €'; }
  function fecha(iso, larga) {
    var d = new Date(iso);
    return d.toLocaleString('es-ES', larga
      ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function normal(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function aviso(t) { var a = $('aviso'); a.textContent = t || ''; a.hidden = !t; }
  function etiqueta(estado) {
    var e = porEstado[estado] || { nombre: estado, color: '#8A8A93' };
    return '<span class="gp-estado" style="--c:' + e.color + '">' + esc(e.nombre) + '</span>';
  }

  // ── sesión ──
  function mostrar(vista) {
    $('acceso').hidden = vista !== 'acceso';
    $('panel').hidden = vista !== 'panel';
    $('sesion').hidden = vista !== 'panel';
  }

  async function entrarConSesion(sesion) {
    if (!sesion) { mostrar('acceso'); return; }
    $('usuario').textContent = sesion.user.email;
    // ¿es administrador? (la tabla solo devuelve su fila a quien lo es)
    var r = await sb.from('administradores').select('email').limit(1);
    if (r.error || !r.data.length) {
      await sb.auth.signOut();
      mostrar('acceso');
      var e = $('errorAcceso');
      e.textContent = r.error ? 'No se pudo comprobar el acceso: ' + r.error.message : 'Este usuario no tiene acceso a la gestión de pedidos.';
      e.hidden = false;
      return;
    }
    mostrar('panel');
    cargar();
  }

  $('formAcceso').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var e = $('errorAcceso'), b = ev.target.querySelector('button');
    e.hidden = true; b.disabled = true; b.textContent = 'Entrando…';
    var r = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
    b.disabled = false; b.textContent = 'Entrar';
    if (r.error) {
      e.textContent = /invalid/i.test(r.error.message) ? 'Correo o contraseña incorrectos.' : r.error.message;
      e.hidden = false;
      return;
    }
    $('password').value = '';
    entrarConSesion(r.data.session);
  });

  $('salir').addEventListener('click', async function () {
    await sb.auth.signOut();
    pedidos = [];
    cerrarDetalle();
    mostrar('acceso');
  });

  // ── datos ──
  async function cargar() {
    aviso('');
    $('resumen').textContent = 'Cargando…';
    var r = await sb.from('pedidos').select('*').order('creado', { ascending: false }).limit(2000);
    if (r.error) { aviso('No se pudieron cargar los pedidos: ' + r.error.message); $('resumen').textContent = ''; return; }
    pedidos = r.data;
    pintar();
    // el detalle abierto no se vuelve a pintar, para no perder lo que estés escribiendo en él
    if (abierto && !pedidos.some(function (p) { return p.id === abierto; })) cerrarDetalle();
  }

  function pasa(p) {
    if (filtro.estado === 'activos' && CERRADOS.indexOf(p.estado) !== -1) return false;
    if (filtro.estado !== 'activos' && filtro.estado !== 'todos' && p.estado !== filtro.estado) return false;
    if (filtro.q) {
      var t = normal([p.numero, p.nombre, p.correo, p.telefono, p.ciudad, p.provincia, p.cp, p.seguimiento].join(' '));
      if (!normal(filtro.q).split(/\s+/).every(function (w) { return t.indexOf(w) !== -1; })) return false;
    }
    return true;
  }

  function pintar() {
    var cuenta = { activos: 0, todos: pedidos.length };
    pedidos.forEach(function (p) {
      cuenta[p.estado] = (cuenta[p.estado] || 0) + 1;
      if (CERRADOS.indexOf(p.estado) === -1) cuenta.activos++;
    });
    var chips = [{ id: 'activos', nombre: 'Por hacer' }].concat(ESTADOS, [{ id: 'todos', nombre: 'Todos' }]);
    $('estados').innerHTML = chips.map(function (c) {
      var on = filtro.estado === c.id;
      return '<button type="button" class="gp-chip' + (on ? ' is-on' : '') + '" data-estado="' + c.id + '" aria-pressed="' + on + '"' +
        (c.color ? ' style="--c:' + c.color + '"' : '') + '>' + esc(c.nombre) + ' <small>' + (cuenta[c.id] || 0) + '</small></button>';
    }).join('');

    var lista = pedidos.filter(pasa);
    var suma = lista.reduce(function (s, p) { return p.estado === 'cancelado' || p.estado === 'reembolsado' ? s : s + p.total; }, 0);
    $('resumen').textContent = lista.length + (lista.length === 1 ? ' pedido' : ' pedidos') + (lista.length ? ' · ' + euros(suma) : '');

    if (!pedidos.length) {
      $('lista').innerHTML = '<div class="gp-vacio">📭<p>Todavía no hay pedidos guardados.<br>Los nuevos pedidos de la tienda aparecerán aquí.</p></div>';
      return;
    }
    if (!lista.length) { $('lista').innerHTML = '<div class="gp-vacio">🔍<p>Ningún pedido con este filtro.</p></div>'; return; }

    $('lista').innerHTML = lista.map(function (p) {
      var uds = (p.lineas || []).reduce(function (s, l) { return s + (l.cantidad || 0); }, 0);
      return '<button type="button" class="gp-fila' + (p.id === abierto ? ' is-abierto' : '') + '" data-id="' + p.id + '">' +
        '<span class="gp-f-num">' + esc(p.numero) + '<small>' + esc(fecha(p.creado)) + '</small></span>' +
        '<span class="gp-f-cli">' + esc(p.nombre) + '<small>' + esc(p.ciudad) + ' · ' + uds + (uds === 1 ? ' artículo' : ' artículos') + '</small></span>' +
        '<span class="gp-f-total">' + euros(p.total) + '</span>' +
        '<span class="gp-f-estado">' + etiqueta(p.estado) + (p.notas ? ' <span title="El cliente dejó una nota">💬</span>' : '') + '</span>' +
        '</button>';
    }).join('');
  }

  // ── detalle ──
  function abrir(id) {
    var p = pedidos.filter(function (q) { return q.id === id; })[0];
    if (!p) return;
    abierto = id;
    $('detTitulo').textContent = p.numero;
    $('detFecha').textContent = fecha(p.creado, true);
    var asunto = encodeURIComponent('Tu pedido ' + p.numero + ' — TCG Barna Vending');
    var tel = String(p.telefono || '').replace(/[^\d+]/g, '');
    var wa = tel.replace(/^\+/, ''); if (wa.length === 9) wa = '34' + wa;

    $('detCuerpo').innerHTML =
      '<form id="formEstado" class="gp-bloque">' +
        '<label>Estado <select name="estado">' + ESTADOS.map(function (e) {
          return '<option value="' + e.id + '"' + (p.estado === e.id ? ' selected' : '') + '>' + esc(e.nombre) + '</option>';
        }).join('') + '</select></label>' +
        '<label>Nº de seguimiento <input name="seguimiento" value="' + esc(p.seguimiento || '') + '" placeholder="Correos, SEUR…" /></label>' +
        '<label>Mensaje para el cliente <small>(opcional, va en el correo y en su página del pedido)</small>' +
          '<textarea name="mensaje" rows="3" placeholder="Ej.: Bizum al 6XX XXX XXX con el concepto ' + esc(p.numero) + '"></textarea></label>' +
        '<label class="gp-check"><input type="checkbox" name="avisar" checked /> Avisar al cliente por correo</label>' +
        '<label>Notas internas <textarea name="notas_internas" rows="2" placeholder="Solo las ves tú">' + esc(p.notas_internas || '') + '</textarea></label>' +
        '<div class="gp-acciones"><button type="submit" class="gp-btn">Guardar</button><span class="gp-guardado" id="guardado"></span></div>' +
      '</form>' +
      historialHTML(p) +

      '<section class="gp-bloque"><h3>Cliente</h3>' +
        '<p><strong>' + esc(p.nombre) + '</strong></p>' +
        '<p><a href="mailto:' + esc(p.correo) + '?subject=' + asunto + '">' + esc(p.correo) + '</a></p>' +
        '<p><a href="tel:' + esc(tel) + '">' + esc(p.telefono) + '</a> · <a href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a></p>' +
        '<h3>Envío</h3>' +
        '<p class="gp-dir" id="direccion">' + esc(p.nombre) + '<br>' + esc(p.direccion) + '<br>' + esc(p.cp) + ' ' + esc(p.ciudad) + ' (' + esc(p.provincia) + ')</p>' +
        '<button type="button" class="gp-btn gp-btn--suave gp-btn--peq" id="copiarDir">Copiar dirección</button>' +
        (p.notas ? '<h3>Nota del cliente</h3><p class="gp-nota">' + esc(p.notas) + '</p>' : '') +
      '</section>' +

      '<section class="gp-bloque"><h3>Pedido</h3><table class="gp-lineas">' +
        (p.lineas || []).map(function (l) {
          return '<tr><td>' + l.cantidad + ' ×</td><td>' + esc(l.nombre) + '<small>' + esc([l.juego, l.codigo].filter(Boolean).join(' · ')) +
            ' · ' + euros(l.precio) + '/u</small></td><td>' + euros(l.total) + '</td></tr>';
        }).join('') +
        '<tr class="gp-sub"><td></td><td>Subtotal</td><td>' + euros(p.subtotal) + '</td></tr>' +
        (p.descuento ? '<tr class="gp-sub"><td></td><td>Descuento' + (p.codigo ? ' (' + esc(p.codigo) + ')' : '') + '</td><td>−' + euros(p.descuento) + '</td></tr>' : '') +
        '<tr class="gp-sub"><td></td><td>Envío</td><td>' + (p.envio ? euros(p.envio) : 'Gratis') + '</td></tr>' +
        '<tr class="gp-total"><td></td><td>Total</td><td>' + euros(p.total) + '</td></tr>' +
      '</table></section>' +
      '<p class="gp-muted gp-peq">Última modificación: ' + esc(fecha(p.actualizado, true)) + '</p>';

    $('detalle').hidden = false;
    $('fondo').hidden = false;
    document.body.classList.add('gp-con-detalle');
    document.querySelectorAll('.gp-fila').forEach(function (f) { f.classList.toggle('is-abierto', f.getAttribute('data-id') === id); });

    $('copiarDir').addEventListener('click', function () {
      var t = $('direccion').innerText + '\n' + p.telefono;
      navigator.clipboard.writeText(t).then(function () { $('copiarDir').textContent = 'Copiada ✓'; });
    });
    $('formEstado').addEventListener('submit', guardar);
  }

  function historialHTML(p) {
    var h = (p.historial || []).slice().reverse();
    if (!h.length) return '';
    return '<section class="gp-bloque"><h3>Historial</h3><ul class="gp-hist">' + h.map(function (x) {
      var aviso = x.avisado === true ? '<span class="gp-ok">✉️ avisado</span>' : x.avisado === null ? '<span class="gp-ko">✉️ enviando…</span>' :
        (x.por !== 'web' && x.avisado === false ? '<span class="gp-muted">sin aviso</span>' : '');
      return '<li>' + etiqueta(x.estado) + ' <span class="gp-muted">' + esc(fecha(x.fecha)) + (x.por && x.por !== 'web' ? ' · ' + esc(x.por.split('@')[0]) : '') + '</span> ' + aviso +
        (x.mensaje ? '<p>' + esc(x.mensaje) + '</p>' : '') + '</li>';
    }).join('') + '</ul></section>';
  }

  var AVISOS = {
    enviado: 'Guardado ✓ · correo enviado al cliente',
    no: 'Guardado ✓',
    dominio: 'Guardado ✓, pero el correo NO salió: falta verificar el dominio en Resend',
    fallo: 'Guardado ✓, pero el correo NO salió (mira el log de Vercel)'
  };

  async function guardar(ev) {
    ev.preventDefault();
    var f = ev.target, b = f.querySelector('button'), ok = $('guardado');
    var datos = {
      id: abierto,
      estado: f.estado.value,
      seguimiento: f.seguimiento.value.trim(),
      notas_internas: f.notas_internas.value.trim(),
      mensaje: f.mensaje.value.trim(),
      avisar: f.avisar.checked
    };
    b.disabled = true; ok.textContent = datos.avisar ? 'Guardando y avisando…' : 'Guardando…';
    var s = await sb.auth.getSession();
    var token = s.data.session && s.data.session.access_token;
    var d = {};
    try {
      var r = await fetch('/api/admin-pedido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(datos)
      });
      d = await r.json().catch(function () { return {}; });
    } catch (e) { d = { error: 'red' }; }
    b.disabled = false;
    if (!d.ok) {
      ok.textContent = 'No se ha guardado: ' + ({ sesion: 'la sesión ha caducado, vuelve a entrar', 'no-admin': 'sin permiso', red: 'sin conexión' }[d.error] || d.error || 'error');
      ok.className = 'gp-guardado gp-ko';
      return;
    }
    pedidos = pedidos.map(function (p) { return p.id === d.pedido.id ? d.pedido : p; });
    pintar();
    abrir(d.pedido.id);
    $('guardado').textContent = AVISOS[d.aviso] || 'Guardado ✓';
    $('guardado').className = 'gp-guardado' + (d.aviso === 'dominio' || d.aviso === 'fallo' ? ' gp-ko' : ' gp-ok');
  }

  function cerrarDetalle() {
    abierto = null;
    $('detalle').hidden = true;
    $('fondo').hidden = true;
    document.body.classList.remove('gp-con-detalle');
    document.querySelectorAll('.gp-fila.is-abierto').forEach(function (f) { f.classList.remove('is-abierto'); });
  }

  // ── eventos ──
  document.addEventListener('click', function (ev) {
    var chip = ev.target.closest('[data-estado]');
    if (chip) { filtro.estado = chip.getAttribute('data-estado'); pintar(); return; }
    var fila = ev.target.closest('.gp-fila');
    if (fila) abrir(fila.getAttribute('data-id'));
  });
  $('buscar').addEventListener('input', function (ev) { filtro.q = ev.target.value.trim(); pintar(); });
  $('recargar').addEventListener('click', cargar);
  $('cerrar').addEventListener('click', cerrarDetalle);
  $('fondo').addEventListener('click', cerrarDetalle);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && abierto) cerrarDetalle(); });
  // al volver a la pestaña, trae los pedidos nuevos
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('panel').hidden) cargar(); });

  sb.auth.getSession().then(function (r) { entrarConSesion(r.data.session); });
})();
