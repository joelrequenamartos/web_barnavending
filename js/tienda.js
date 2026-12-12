// Tienda online: pinta el catálogo de datos/productos.json, gestiona la cesta y manda el pedido a /api/pedido.
// También lo cargan las páginas de /cajas-misteriosas: allí no hay catálogo, solo botones con «data-accion».
// No hay pago en la web: el pedido llega por correo y se cobra después por Bizum o transferencia.
(function () {
  'use strict';

  var CATALOGO_URL = '/datos/productos.json';
  var CLAVE_CESTA = 'bv-cesta';
  var INSTAGRAM = 'https://ig.me/m/tcgbarnavending';

  var JUEGOS = {
    pokemon:    { nombre: 'Pokémon',     icono: '⚡' },
    onepiece:   { nombre: 'One Piece',   icono: '🏴‍☠️' },
    dragonball: { nombre: 'Dragon Ball', icono: '🐉' },
    misteriosa: { nombre: 'Caja Misteriosa', icono: '🎁' }
  };
  var IDIOMAS = { ES: '🇪🇸 Español', JP: '🇯🇵 Japonés', KR: '🇰🇷 Coreano', CN: '🇨🇳 Chino', EN: '🇬🇧 Inglés' };
  // pestañas de categoría, en este orden
  var CATEGORIAS = [
    { id: 'todo', nombre: 'Todo', icono: '✨' },
    { id: 'misteriosa', nombre: 'Cajas Misteriosas', icono: '🎁' },
    { id: 'pokemon', nombre: 'Pokémon', icono: '⚡' },
    { id: 'onepiece', nombre: 'One Piece', icono: '🏴‍☠️' },
    { id: 'dragonball', nombre: 'Dragon Ball', icono: '🐉' }
  ];
  // secciones del catálogo (vista «Recomendado» sin búsqueda), en este orden
  var SECCIONES = [
    { juego: 'misteriosa', titulo: 'Cajas Misteriosas', id: 'cajas',
      sub: 'Sobres y cartas Art Rare japonesas por sorpresa. Siempre recibes más valor del que pagas, y valen como pedido por sí solas.' },
    { juego: 'pokemon', idioma: 'JP', titulo: 'Pokémon en japonés' },
    { juego: 'pokemon', idioma: 'KR', titulo: 'Pokémon en coreano' },
    { juego: 'pokemon', idioma: 'ES', titulo: 'Pokémon en español' },
    { juego: 'pokemon', idioma: 'CN', titulo: 'Pokémon en chino' },
    { juego: 'onepiece', idioma: 'JP', titulo: 'One Piece en japonés' },
    { juego: 'dragonball', idioma: 'JP', titulo: 'Dragon Ball en japonés' }
  ];
  var VARIANTES = { sobre: 'Sobre', caja: 'Caja', bundle: 'Bundle' };
  var LINEAS_CAJA = { pokemon: 'Pokémon', variada: 'Variada' };
  var TAMANOS_CAJA = { basica: 'Básica', media: 'Media', premium: 'Premium' };

  var $ = function (id) { return document.getElementById(id); };
  var catalogoEl = $('catalogo'); // solo en tienda.html
  if (!$('cesta')) return;

  var datos = null;          // contenido de productos.json
  var porId = {};            // id → producto
  var colecciones = [];      // [{ grupo, items: [sobre, caja…] }] en el orden del archivo
  var porGrupo = {};         // grupo → colección
  var elegida = {};          // grupo → id de la variante que se ve en la tarjeta
  var cesta = leerCesta();   // id → cantidad
  // filtros del catálogo
  var POR_SECCION = 8;        // colecciones que se ven en cada sección antes de «Ver todo»
  var abiertas = {};         // secciones desplegadas con «Ver todo»
  var estado = { cat: 'todo', idioma: 'todo', formato: 'todo', q: '', disponibles: false, orden: 'destacado' };
  var ESTADO_INICIAL = JSON.stringify(estado);
  var maxPorProducto = 20;

  // ── utilidades ─────────────────────────────────────
  function centimos(p) { return Math.round(Number(p) * 100); }
  function euros(c) { return (c / 100).toFixed(2).replace('.', ',') + ' €'; }
  function eurosCorto(c) { return c % 100 ? euros(c) : (c / 100) + ' €'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // rutas de foto absolutas: la cesta también se ve desde /cajas-misteriosas/…
  function rutaFoto(f) { return /^(https?:|\/)/.test(f) ? f : '/' + f; }
  function leerCesta() {
    try { return JSON.parse(localStorage.getItem(CLAVE_CESTA)) || {}; } catch (e) { return {}; }
  }
  function guardarCesta() {
    try { localStorage.setItem(CLAVE_CESTA, JSON.stringify(cesta)); } catch (e) { /* modo privado */ }
  }
  function lineas() {
    return Object.keys(cesta).filter(function (id) { return porId[id] && cesta[id] > 0; }).map(function (id) {
      var p = porId[id];
      return { p: p, cantidad: cesta[id], total: centimos(p.precio) * cesta[id] };
    });
  }
  // Envío: precio fijo por debajo de «gratisDesde» y gratis a partir de ahí.
  // Pedido mínimo: «minimoSobres» sobres en total (una caja cuenta todos sus sobres), o «minimoSobresAniversario» de 30 Aniversario.
  function totales() {
    var ls = lineas();
    var unidades = 0, subtotal = 0, sobres = 0, aniversario = 0;
    ls.forEach(function (l) {
      unidades += l.cantidad; subtotal += l.total;
      var n = l.cantidad * (Number(l.p.sobres) || 1);
      sobres += n;
      if (l.p.aniversario) aniversario += n;
    });
    var e = datos.envio || {};
    var gratisDesde = centimos(e.gratisDesde || 0);
    var envio = ls.length && subtotal < gratisDesde ? centimos(e.precio || 0) : 0;
    var minimo = Number(datos.minimoSobres) || 0, minimoAniv = Number(datos.minimoSobresAniversario) || minimo;
    var exento = ls.some(function (l) { return l.p.exentoMinimo; }); // las cajas misteriosas valen solas
    var minimoOk = !ls.length || exento || sobres >= minimo || aniversario >= minimoAniv;
    return { lineas: ls, unidades: unidades, subtotal: subtotal, envio: envio, total: subtotal + envio,
      sobres: sobres, aniversario: aniversario, minimoOk: minimoOk, faltaGratis: Math.max(0, gratisDesde - subtotal) };
  }
  function nombreLinea(p) {
    if (p.variante === 'misteriosa') return p.nombre;
    var nv = novedad(p);
    return p.nombre + ' · ' + (p.variante === 'sobre' ? 'sobre' : p.detalle.toLowerCase()) + (p.idioma ? ' (' + p.idioma + ')' : '') +
      (nv && nv.tipo === 'preventa' ? ' · preventa, sale el ' + fechaCorta(nv.fecha) : '');
  }

  // ── novedades y preventas ──
  // En productos.json: «nuevo»: "2026-12-10" (cuándo llegó; sale «Nuevo» durante DIAS_NUEVO días)
  //                    «preventa»: "2027-01-15" (fecha de salida; hasta entonces sale «Preventa», luego «Nuevo»)
  // Apagado por ahora (el usuario lo pidió el 11/12/2026): pon true para que vuelvan las etiquetas,
  // la sección «Novedades y preventas» y las novedades del escaparate.
  var NOVEDADES_ACTIVAS = false;
  var DIAS_NUEVO = 30;
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function aFecha(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
  function fechaCorta(f) { return f.getDate() + ' ' + MESES[f.getMonth()]; }
  function novedad(p) {
    if (!NOVEDADES_ACTIVAS) return null;
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var sale = aFecha(p.preventa);
    if (sale && sale > hoy) return { tipo: 'preventa', fecha: sale };
    var desde = sale || aFecha(p.nuevo);
    if (desde && (hoy - desde) / 864e5 <= DIAS_NUEVO) return { tipo: 'nuevo', fecha: desde };
    return null;
  }
  // la de la colección: si alguna variante está en preventa, manda la preventa
  function novedadColeccion(col) {
    var nv = null;
    col.items.forEach(function (p) { var n = novedad(p); if (n && (!nv || n.tipo === 'preventa')) nv = n; });
    return nv;
  }
  function insigniasHTML(col, p) {
    var nv = novedadColeccion(col), h = '';
    if (nv && nv.tipo === 'preventa') h += '<span class="prod-insignia prod-insignia--preventa">Preventa · ' + fechaCorta(nv.fecha) + '</span>';
    else if (nv) h += '<span class="prod-insignia prod-insignia--nuevo">Nuevo</span>';
    if (p.etiqueta) h += '<span class="prod-insignia">' + esc(p.etiqueta) + '</span>';
    return h ? '<div class="prod-insignias">' + h + '</div>' : '';
  }

  // ficha de cada colección (la generan scripts/generar-fichas.mjs); las cajas misteriosas tienen la suya
  function urlFicha(p) { return p.juego === 'misteriosa' ? urlCaja(p) : '/tienda/' + encodeURIComponent(p.grupo || p.id) + '/'; }
  // miniatura cuadrada (scripts/generar-miniaturas.py); si no existe, la foto original
  function rutaMini(f) {
    if (!/^\/?imagenes\//.test(f)) return rutaFoto(f);
    return '/imagenes/mini/' + f.replace(/^\/?imagenes\//, '').replace(/\.[a-z]+$/i, '.webp');
  }

  // ── catálogo ───────────────────────────────────────
  function fotoHTML(p, mini) {
    var j = JUEGOS[p.juego] || JUEGOS.pokemon;
    if (p.foto && mini) {
      return '<img src="' + esc(rutaMini(p.foto)) + '" alt="' + esc(p.nombre) + '" loading="lazy" decoding="async" width="600" height="600"' +
        ' onerror="this.onerror=null;this.src=\'' + esc(rutaFoto(p.foto)) + '\'" />';
    }
    if (p.foto) return '<img src="' + esc(rutaFoto(p.foto)) + '" alt="' + esc(p.nombre) + '" loading="lazy" />';
    return '<div class="prod-sinfoto prod-sinfoto--' + esc(p.juego) + '">' +
      '<span class="prod-sinfoto-icono" aria-hidden="true">' + j.icono + '</span>' +
      '<span class="prod-sinfoto-txt">Foto próximamente</span></div>';
  }

  function accionHTML(p, texto) {
    if (!p.disponible) return '<span class="prod-agotado">Agotado</span>';
    // sin precio en la web: se pregunta por Instagram
    if (p.consultar) return '<a class="prod-add prod-consultar" href="' + INSTAGRAM + '" target="_blank" rel="noopener">Consultar</a>';
    var n = cesta[p.id] || 0;
    if (!n) return '<button type="button" class="prod-add" data-add="' + esc(p.id) + '">' + esc(texto || 'Añadir') + '</button>';
    return '<div class="prod-stepper" role="group" aria-label="Cantidad de ' + esc(nombreLinea(p)) + '">' +
      '<button type="button" data-menos="' + esc(p.id) + '" aria-label="Quitar uno">−</button>' +
      '<span aria-live="polite">' + n + '</span>' +
      '<button type="button" data-mas="' + esc(p.id) + '" aria-label="Añadir uno"' + (n >= maxPorProducto ? ' disabled' : '') + '>+</button></div>';
  }

  // Variante que se ve: la elegida, o la del formato filtrado, o la primera que se pueda comprar.
  function encajaFormato(p) {
    if (estado.formato === 'todo') return true;
    return estado.formato === 'sobre' ? p.variante === 'sobre' : p.variante !== 'sobre';
  }
  function variante(col) {
    var id = elegida[col.grupo];
    if (id && porId[id] && encajaFormato(porId[id])) return porId[id];
    var opciones = col.items.filter(encajaFormato);
    if (!opciones.length) opciones = col.items;
    return opciones.filter(function (p) { return p.disponible; })[0] || opciones[0];
  }

  function urlCaja(p) { return '/cajas-misteriosas/' + p.linea + '-' + p.tamano + '/'; }

  // Tarjeta de una Caja Misteriosa: valor, ahorro y enlace a su ficha.
  function cajaHTML(p, destacada) {
    var cuantos = cesta[p.id] ? ' <span class="prod-encesta">' + cesta[p.id] + ' en la cesta</span>' : '';
    var cartas = (p.contenido || []).some(function (c) { return c.tipo === 'carta-ar'; });
    return '<article class="prod caja-m' + (destacada ? ' prod--destacado' : '') + (p.disponible ? '' : ' is-agotado') +
      '" data-grupo="' + esc(p.grupo) + '" data-juego="misteriosa" data-linea="' + esc(p.linea) + '">' +
      '<a class="prod-foto caja-m-foto' + (window.CajaAnimada ? ' caja-m-foto--animada' : '') + '" href="' + urlCaja(p) + '" tabindex="-1" aria-hidden="true">' +
        (window.CajaAnimada ? window.CajaAnimada.html(p, (datos.cajasMisteriosas || {}).tipos, destacada ? 'destacados' : 'catalogo') : fotoHTML(p)) +
        (p.etiqueta ? '<span class="prod-etiqueta">' + esc(p.etiqueta) + '</span>' : '') + '</a>' +
      '<div class="prod-cuerpo">' +
        '<div class="prod-tags"><span class="prod-tag">🎁 ' + esc(LINEAS_CAJA[p.linea] || '') + '</span>' +
          '<span class="prod-idioma">' + esc(TAMANOS_CAJA[p.tamano] || '') + '</span></div>' +
        '<h3 class="prod-nombre"><a href="' + urlCaja(p) + '">' + esc(p.nombre) + '</a></h3>' +
        '<p class="prod-detalle">' + p.sobres + (cartas ? ' sobres y cartas' : ' sobres') + cuantos + '</p>' +
        '<p class="caja-m-valor">Valor ' + eurosCorto(centimos(p.valor)) + ' <span>· te ahorras ' + eurosCorto(centimos(p.valor - p.precio)) + '</span></p>' +
        '<a class="caja-m-ver" href="' + urlCaja(p) + '">Ver qué trae →</a>' +
        '<p class="ca-aviso">Imagen orientativa: los sobres pueden no ser los que te lleguen.</p>' +
        '<div class="prod-pie"><span class="prod-precio">' + euros(centimos(p.precio)) + '</span>' +
        '<div class="prod-accion">' + accionHTML(p) + '</div></div>' +
      '</div></article>';
  }

  function tarjetaHTML(col, destacada) {
    var p = variante(col);
    if (p.juego === 'misteriosa') return cajaHTML(p, destacada);
    var agotada = !col.items.some(function (q) { return q.disponible; });
    var url = urlFicha(p);
    var bandera = p.idioma ? '<span class="prod-bandera" title="' + esc(IDIOMAS[p.idioma] || p.idioma) + '">' + esc((IDIOMAS[p.idioma] || '').split(' ')[0] + ' ' + p.idioma) + '</span>' : '';
    // selector Sobre / Caja (sin precios: el precio sale una vez, abajo)
    var opciones = col.items.length > 1
      ? '<div class="prod-variantes" role="radiogroup" aria-label="Formato de ' + esc(p.nombre) + '">' +
        col.items.map(function (q) {
          var on = q.id === p.id;
          return '<button type="button" role="radio" aria-checked="' + on + '" class="prod-variante' + (on ? ' is-on' : '') +
            (q.disponible ? '' : ' is-agotada') + '" data-variante="' + esc(q.id) + '"' + (q.disponible ? '' : ' title="Agotado"') + '>' +
            esc(q.formato || (VARIANTES[q.variante] + (q.variante === 'sobre' ? '' : ' · ' + q.sobres))) + '</button>';
        }).join('') + '</div>'
      : '';
    var porSobre = p.variante !== 'sobre' && !p.consultar && p.sobres > 1 ? euros(Math.round(centimos(p.precio) / p.sobres)) + '/sobre' : '';
    var cuantos = cesta[p.id] ? '<span class="prod-encesta">' + cesta[p.id] + ' en la cesta</span>' : '';
    return '<article class="prod' + (destacada ? ' prod--destacado' : '') + (agotada ? ' is-agotado' : '') + (p.disponible ? '' : ' is-variante-agotada') +
      '" data-grupo="' + esc(col.grupo) + '" data-juego="' + esc(p.juego) + '">' +
      '<a class="prod-foto" href="' + url + '" tabindex="-1" aria-hidden="true">' + fotoHTML(p, true) + insigniasHTML(col, p) + bandera + '</a>' +
      '<div class="prod-cuerpo">' +
        '<h3 class="prod-nombre"><a href="' + url + '">' + esc(p.nombre) + '</a>' + (p.codigo ? ' <small>' + esc(p.codigo) + '</small>' : '') + '</h3>' +
        '<p class="prod-detalle">' + esc(p.detalle) + '</p>' +
        opciones +
        '<div class="prod-pie">' +
          '<div class="prod-precios">' + (p.consultar ? '<span class="prod-precio prod-precio--consultar">Precio a consultar</span>'
            : '<span class="prod-precio">' + euros(centimos(p.precio)) + '</span>' + (porSobre ? '<span class="prod-porsobre">' + porSobre + '</span>' : '')) +
            cuantos + '</div>' +
          '<div class="prod-accion">' + accionHTML(p) + '</div></div>' +
      '</div></article>';
  }

  // ── búsqueda y filtros ─────────────────────────────
  function normal(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  // texto en el que se busca: nombre, código, juego, idioma, formato y, en las cajas, lo que pueden traer
  function textoColeccion(col) {
    if (col.texto) return col.texto;
    var tipos = (datos.cajasMisteriosas && datos.cajasMisteriosas.tipos) || {};
    var partes = [];
    col.items.forEach(function (p) {
      var j = JUEGOS[p.juego] || {};
      partes.push(p.nombre, p.codigo, p.detalle, j.nombre, IDIOMAS[p.idioma], p.idioma, VARIANTES[p.variante]);
      if (p.juego === 'misteriosa') {
        partes.push('caja misteriosa sorpresa', LINEAS_CAJA[p.linea], TAMANOS_CAJA[p.tamano]);
        (p.contenido || []).forEach(function (c) { var t = tipos[c.tipo]; if (t) partes.push(t.varios, t.puede); });
      }
      if (p.aniversario) partes.push('30 aniversario 30th celebration');
    });
    col.texto = normal(partes.filter(Boolean).join(' '));
    return col.texto;
  }
  function pasaFiltros(col, sinCategoria) {
    var p0 = col.items[0];
    if (!sinCategoria && estado.cat !== 'todo' && p0.juego !== estado.cat) return false;
    if (estado.idioma !== 'todo' && p0.idioma !== estado.idioma) return false;
    if (estado.formato !== 'todo' && (p0.juego === 'misteriosa' || !col.items.some(encajaFormato))) return false;
    if (estado.disponibles && !col.items.some(function (p) { return p.disponible && encajaFormato(p); })) return false;
    if (estado.q) {
      var texto = textoColeccion(col);
      var palabras = normal(estado.q).split(/\s+/).filter(Boolean);
      if (!palabras.every(function (w) { return texto.indexOf(w) !== -1; })) return false;
    }
    return true;
  }
  function ordenar(cols) {
    var precio = function (c) { var p = variante(c); return p.consultar ? Infinity : centimos(p.precio); }; // «consultar» al final
    var copia = cols.slice();
    if (estado.orden === 'precio-asc') copia.sort(function (a, b) { return precio(a) - precio(b); });
    else if (estado.orden === 'precio-desc') copia.sort(function (a, b) { return precio(b) - precio(a); });
    else if (estado.orden === 'nombre') copia.sort(function (a, b) { return variante(a).nombre.localeCompare(variante(b).nombre, 'es'); });
    return copia;
  }
  function numFiltros() {
    return (estado.idioma !== 'todo') + (estado.formato !== 'todo') + (estado.disponibles ? 1 : 0) + (estado.orden !== 'destacado');
  }

  function pintarCategorias() {
    var el = $('categorias');
    if (!el) return;
    el.innerHTML = CATEGORIAS.map(function (c) {
      var n = colecciones.filter(function (col) {
        return pasaFiltros(col, true) && (c.id === 'todo' || col.items[0].juego === c.id);
      }).length;
      var on = estado.cat === c.id;
      return '<button type="button" class="tienda-cat' + (on ? ' is-active' : '') + (c.id === 'misteriosa' ? ' tienda-cat--cajas' : '') +
        '" data-cat="' + c.id + '" aria-pressed="' + on + '"' + (n || on ? '' : ' disabled') + '>' +
        '<span aria-hidden="true">' + c.icono + '</span> ' + c.nombre + ' <small>' + n + '</small></button>';
    }).join('');
  }

  function pintarCatalogo() {
    if (!catalogoEl) return;
    var cols = colecciones.filter(function (c) { return pasaFiltros(c); });
    var agrupar = !estado.q && estado.orden === 'destacado';
    var html = '';
    if (!cols.length) {
      html = '<div class="tienda-vacio"><span aria-hidden="true">🔍</span><p>No encontramos nada' +
        (estado.q ? ' para «' + esc(estado.q) + '»' : ' con estos filtros') + '.</p>' +
        '<button type="button" class="btn-primary" data-limpiar>Quitar filtros</button></div>';
    } else if (agrupar) {
      SECCIONES.forEach(function (s) {
        var del = cols.filter(function (c) { return c.items[0].juego === s.juego && (!s.idioma || c.items[0].idioma === s.idioma); });
        if (!del.length) return;
        // con muchas colecciones se ven las primeras y un botón «Ver todo» (salvo si ya se filtra por idioma)
        var clave = s.juego + '-' + (s.idioma || ''), resto = 0;
        var plegar = s.juego !== 'misteriosa' && estado.idioma === 'todo' && del.length > POR_SECCION;
        if (plegar && !abiertas[clave]) { resto = del.length - POR_SECCION; del = del.slice(0, POR_SECCION); }
        html += '<section class="tienda-grupo' + (s.juego === 'misteriosa' ? ' tienda-grupo--cajas' : '') + '"' + ' id="' + (s.id || 'sec-' + clave) + '">' +
          '<h2 class="tienda-grupo-titulo">' + (s.idioma ? '<i class="tgt-bandera" aria-hidden="true">' + (IDIOMAS[s.idioma] || '').split(' ')[0] + '</i>' : '') +
            '<b>' + s.titulo + '</b><span>' + (del.length + resto) + ' ' + (del.length + resto === 1 ? 'producto' : 'productos') + '</span></h2>' +
          (s.sub ? '<p class="tienda-grupo-sub">' + s.sub + '</p>' : '') +
          '<div class="tienda-grid">' + del.map(function (c) { return tarjetaHTML(c); }).join('') + '</div>' +
          (plegar ? '<div class="tienda-ver-todo"><button type="button" class="tienda-ver-todo-btn" data-ver-todo="' + clave + '" aria-expanded="' + !resto + '">' +
            (resto ? 'Ver todo <small>(+' + resto + ')</small>' : 'Ver menos') +
            '</button></div>' : '') + '</section>';
      });
    } else {
      html = '<section class="tienda-grupo"><div class="tienda-grid">' + ordenar(cols).map(function (c) { return tarjetaHTML(c); }).join('') + '</div></section>';
    }
    catalogoEl.innerHTML = html;

    var resumen = $('resumen');
    if (resumen) {
      var filtrado = JSON.stringify(estado) !== ESTADO_INICIAL;
      resumen.innerHTML = filtrado
        ? '<strong>' + cols.length + '</strong> ' + (cols.length === 1 ? 'producto' : 'productos') +
          (estado.q ? ' para «' + esc(estado.q) + '»' : '') + ' · <button type="button" class="tienda-limpiar" data-limpiar>Quitar filtros</button>'
        : '';
    }
    if ($('filtrosVer')) $('filtrosVer').textContent = cols.length + (cols.length === 1 ? ' producto' : ' productos');
    var nf = numFiltros(), num = $('filtrosNum');
    if (num) { num.textContent = nf; num.hidden = !nf; }
    pintarCategorias();
  }

  // Destacados: lista «destacados» de productos.json (grupos), en ese orden; no les afectan los filtros.
  function pintarDestacados() {
    var carril = $('destacados');
    if (!carril) return;
    // las Cajas Misteriosas ya tienen su banner justo debajo: aquí no se repiten
    var cols = (datos.destacados || []).map(function (g) { return porGrupo[g]; })
      .filter(function (c) { return c && c.items[0].juego !== 'misteriosa'; });
    $('destacadosWrap').hidden = !cols.length;
    carril.innerHTML = cols.map(function (c) { return tarjetaHTML(c, true); }).join('');
  }

  // Novedades y preventas: colecciones con «nuevo» o «preventa» vigentes (preventas primero, por fecha de salida).
  function listaNovedades() {
    return colecciones.map(function (c) { return { c: c, nv: novedadColeccion(c) }; })
      .filter(function (x) { return x.nv; })
      .sort(function (a, b) {
        if (a.nv.tipo !== b.nv.tipo) return a.nv.tipo === 'preventa' ? -1 : 1;
        return a.nv.tipo === 'preventa' ? a.nv.fecha - b.nv.fecha : b.nv.fecha - a.nv.fecha;
      }).map(function (x) { return x.c; });
  }
  function pintarNovedades() {
    var carril = $('novedades');
    if (!carril) return;
    var cols = listaNovedades();
    $('novedadesWrap').hidden = !cols.length;
    carril.innerHTML = cols.map(function (c) { return tarjetaHTML(c, true); }).join('');
  }

  // Escaparate de la cabecera: novedades y destacados, uno a uno.
  var escaparateTimer = null;
  function pintarEscaparate() {
    var el = $('escaparate');
    if (!el) return;
    var vistos = {}, cols = [];
    listaNovedades().concat((datos.destacados || []).map(function (g) { return porGrupo[g]; })).forEach(function (c) {
      if (c && !vistos[c.grupo] && cols.length < 6) { vistos[c.grupo] = 1; cols.push(c); }
    });
    if (!cols.length) { el.hidden = true; return; }
    var slides = cols.map(function (c, i) {
      var p = variante(c), nv = novedadColeccion(c);
      var desde = c.items.filter(function (q) { return !q.consultar && q.precio != null; })
        .reduce(function (m, q) { return Math.min(m, centimos(q.precio)); }, Infinity);
      var sello = nv && nv.tipo === 'preventa' ? 'Preventa · sale el ' + fechaCorta(nv.fecha) : nv ? 'Novedad' : 'Destacado';
      var visual = p.juego === 'misteriosa' && window.CajaAnimada
        ? '<div class="esc-caja">' + window.CajaAnimada.html(p, (datos.cajasMisteriosas || {}).tipos, 'escaparate') + '</div>'
        : '<img src="' + esc(p.foto ? rutaMini(p.foto) : '') + '" alt="" ' + (i ? 'loading="lazy" ' : '') + 'onerror="this.onerror=null;this.src=\'' + esc(p.foto ? rutaFoto(p.foto) : '') + '\'" />';
      var sub = p.juego === 'misteriosa' ? p.sobres + ' sobres y cartas' : [(IDIOMAS[p.idioma] || ''), c.items.length > 1 ? 'Sobre y caja' : p.detalle].filter(Boolean).join(' · ');
      return '<a class="esc-slide" href="' + urlFicha(p) + '" role="group" aria-roledescription="diapositiva" aria-label="' + (i + 1) + ' de ' + cols.length + '">' +
        '<div class="esc-visual">' + visual + '</div>' +
        '<div class="esc-info"><span class="esc-sello' + (nv ? ' esc-sello--' + nv.tipo : '') + '">' + sello + '</span>' +
          '<strong class="esc-nombre">' + esc(p.nombre) + '</strong>' +
          '<span class="esc-sub">' + esc(sub) + '</span>' +
          '<span class="esc-precio">' + (desde < Infinity ? (c.items.length > 1 ? 'desde ' : '') + euros(desde) : 'Precio a consultar') + '</span>' +
          '<span class="esc-ver">Ver producto →</span></div></a>';
    }).join('');
    el.innerHTML = '<div class="esc-pista" id="escPista">' + slides + '</div>' +
      (cols.length > 1 ? '<div class="esc-puntos" role="tablist" aria-label="Elegir producto">' + cols.map(function (c, i) {
        return '<button type="button" role="tab" aria-label="Producto ' + (i + 1) + '" data-esc="' + i + '"' + (i ? '' : ' aria-selected="true"') + '></button>';
      }).join('') + '</div>' : '');
    el.hidden = false;
    var pista = $('escPista');
    var actual = function () { return Math.round(pista.scrollLeft / pista.clientWidth); };
    var ir = function (i) { pista.scrollTo({ left: i * pista.clientWidth, behavior: 'smooth' }); };
    pista.addEventListener('scroll', function () {
      var i = actual();
      el.querySelectorAll('[data-esc]').forEach(function (b) { b.setAttribute('aria-selected', String(+b.getAttribute('data-esc') === i)); });
    }, { passive: true });
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-esc]'); if (b) { ir(+b.getAttribute('data-esc')); parar(); } });
    var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function parar() { clearInterval(escaparateTimer); escaparateTimer = null; }
    function seguir() {
      if (quieto || cols.length < 2 || escaparateTimer) return;
      escaparateTimer = setInterval(function () { if (!document.hidden) ir((actual() + 1) % cols.length); }, 5000);
    }
    el.addEventListener('mouseenter', parar);
    el.addEventListener('mouseleave', seguir);
    el.addEventListener('focusin', parar);
    pista.addEventListener('touchstart', parar, { passive: true });
    seguir();
  }

  // ── ficha de producto (/tienda/<grupo>/, la genera scripts/generar-fichas.mjs) ──
  var fichaEl = document.querySelector('[data-ficha]');
  function pintarFicha(id) {
    if (!fichaEl) return;
    var col = porGrupo[fichaEl.getAttribute('data-ficha')];
    if (!col) return;
    var p = (id && porId[id]) || variante(col);
    elegida[col.grupo] = p.id;
    fichaEl.querySelectorAll('[data-ficha-variante]').forEach(function (b) {
      var q = porId[b.getAttribute('data-ficha-variante')];
      var on = q && q.id === p.id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
      if (q) {
        b.classList.toggle('is-agotada', !q.disponible);
        var pr = b.querySelector('[data-precio]');
        if (pr) pr.textContent = !q.disponible ? 'Agotado' : q.consultar ? 'Consultar' : euros(centimos(q.precio));
      }
    });
    var set = function (sel, v) { var e = fichaEl.querySelector(sel); if (e) e.innerHTML = v; };
    set('[data-ficha-precio]', p.consultar ? 'Precio a consultar' : euros(centimos(p.precio)));
    set('[data-ficha-detalle]', esc(p.detalle) + (p.variante !== 'sobre' && !p.consultar && p.sobres > 1 ? ' · <strong>' + euros(Math.round(centimos(p.precio) / p.sobres)) + '/sobre</strong>' : ''));
    set('[data-ficha-stock]', !p.disponible ? '<span class="ficha-stock ficha-stock--no">Agotado</span>'
      : novedad(p) && novedad(p).tipo === 'preventa' ? '<span class="ficha-stock ficha-stock--pre">Preventa · sale el ' + fechaCorta(novedad(p).fecha) + '</span>'
      : '<span class="ficha-stock">En stock</span>');
    var ins = fichaEl.querySelector('[data-ficha-insignias]');
    if (ins) ins.innerHTML = insigniasHTML(col, p).replace(/^<div class="prod-insignias">|<\/div>$/g, '');
    var acc = fichaEl.querySelector('[data-ficha-accion]');
    if (acc) { acc.setAttribute('data-accion', p.id); pintarSueltas(p.id); }
    var foto = fichaEl.querySelector('[data-ficha-foto]');
    if (foto && p.foto && foto.getAttribute('src') !== rutaMini(p.foto)) {
      foto.onerror = function () { this.onerror = null; this.src = rutaFoto(p.foto); };
      foto.setAttribute('src', rutaMini(p.foto));
    }
    fichaEl.querySelectorAll('[data-ficha-mini]').forEach(function (m) { m.classList.toggle('is-on', m.getAttribute('data-ficha-mini') === p.id); });
    fichaEl.classList.toggle('is-agotado', !col.items.some(function (q) { return q.disponible; }));
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ficha-variante],[data-ficha-mini]');
    if (b && fichaEl) pintarFicha(b.getAttribute('data-ficha-variante') || b.getAttribute('data-ficha-mini'));
  });
  // «También te puede gustar»: misma línea (juego + idioma), con stock primero
  function pintarRelacionados() {
    var el = document.querySelector('[data-relacionados]');
    if (!el) return;
    var col = porGrupo[el.getAttribute('data-relacionados')];
    if (!col) return;
    var p0 = col.items[0];
    var otras = colecciones.filter(function (c) {
      return c !== col && c.items[0].juego === p0.juego && c.items[0].idioma === p0.idioma && c.items.some(function (q) { return q.disponible; });
    }).slice(0, 8);
    el.closest('section').hidden = !otras.length;
    el.innerHTML = otras.map(function (c) { return tarjetaHTML(c); }).join('');
  }

  // vuelve a pintar solo la tarjeta de una colección (al cambiar de variante o de cantidad)
  // (puede estar dos veces: en Destacados y en el catálogo)
  function pintarTarjeta(grupo) {
    if (!porGrupo[grupo]) return;
    document.querySelectorAll('.prod[data-grupo="' + CSS.escape(grupo) + '"]').forEach(function (el) {
      el.outerHTML = tarjetaHTML(porGrupo[grupo], el.classList.contains('prod--destacado'));
    });
  }
  function pintarAccion(id) { if (porId[id]) pintarTarjeta(porId[id].grupo); pintarSueltas(id); }
  function zonaDe(el) { return el.closest('#destacados,#novedades,#catalogo,[data-relacionados]') || catalogoEl; }

  // Botones sueltos (páginas de cajas misteriosas): <div data-accion="id" data-texto="Añadir al carrito">
  function pintarSueltas(id) {
    document.querySelectorAll(id ? '[data-accion="' + CSS.escape(id) + '"]' : '[data-accion]').forEach(function (el) {
      var p = porId[el.getAttribute('data-accion')];
      if (!p) return;
      el.innerHTML = accionHTML(p, el.getAttribute('data-texto'));
      var caja = el.closest('[data-producto]');
      if (caja) caja.classList.toggle('is-agotado', !p.disponible);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.prod [data-variante]');
    if (!b) return;
    var id = b.getAttribute('data-variante'), p = porId[id];
    if (!p) return;
    var zona = zonaDe(b);
    elegida[p.grupo] = id;
    pintarTarjeta(p.grupo);
    var nuevo = zona && zona.querySelector('[data-variante="' + CSS.escape(id) + '"]');
    if (nuevo) nuevo.focus();
  });

  // «Ver todo» / «Ver menos» de cada sección del catálogo
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ver-todo]');
    if (!b) return;
    var clave = b.getAttribute('data-ver-todo'), cerrando = !!abiertas[clave];
    abiertas[clave] = !cerrando;
    pintarCatalogo();
    var sec = $('sec-' + clave), nuevo = sec && sec.querySelector('[data-ver-todo]');
    if (cerrando && sec) { // vuelve al título de la sección, dejando sitio a la barra fija de arriba
      var barra = document.querySelector('.tienda-barra'), alto = barra ? barra.getBoundingClientRect().bottom : 0;
      window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - alto - 24, behavior: 'instant' });
    }
    if (nuevo) nuevo.focus({ preventScroll: true });
  });

  // ── cesta ──────────────────────────────────────────
  function cambiar(id, delta) {
    var p = porId[id];
    if (!p || !p.disponible || p.consultar) return;
    var n = Math.max(0, Math.min(maxPorProducto, (cesta[id] || 0) + delta));
    if (n) cesta[id] = n; else delete cesta[id];
    guardarCesta();
    pintarAccion(id);
    pintarCesta();
    if (delta > 0) latido();
  }

  var fab = $('cestaFab');
  function latido() {
    fab.classList.remove('is-latido');
    void fab.offsetWidth; // reinicia la animación
    fab.classList.add('is-latido');
  }

  function pintarCesta() {
    var t = totales();
    fab.hidden = !t.unidades;
    $('cestaFabNum').textContent = t.unidades;
    $('cestaFabTotal').textContent = euros(t.total);

    $('cestaLineas').innerHTML = t.lineas.map(function (l) {
      var p = l.p;
      var foto = p.foto
        ? '<img src="' + esc(rutaFoto(p.foto)) + '" alt="" />'
        : '<span class="cesta-thumb-icono" aria-hidden="true">' + (JUEGOS[p.juego] || JUEGOS.pokemon).icono + '</span>';
      return '<li class="cesta-linea">' +
        '<div class="cesta-thumb">' + foto + '</div>' +
        '<div class="cesta-linea-info"><strong>' + esc(nombreLinea(p)) + '</strong>' +
          '<span>' + euros(centimos(p.precio)) + ' / ud.</span>' +
          '<div class="prod-stepper prod-stepper--sm" role="group" aria-label="Cantidad de ' + esc(p.nombre) + '">' +
            '<button type="button" data-menos="' + esc(p.id) + '" aria-label="Quitar uno">−</button>' +
            '<span>' + l.cantidad + '</span>' +
            '<button type="button" data-mas="' + esc(p.id) + '" aria-label="Añadir uno"' + (l.cantidad >= maxPorProducto ? ' disabled' : '') + '>+</button>' +
          '</div></div>' +
        '<div class="cesta-linea-der"><strong>' + euros(l.total) + '</strong>' +
          '<button type="button" class="cesta-quitar" data-quitar="' + esc(p.id) + '">Quitar</button></div>' +
        '</li>';
    }).join('');

    var vacia = !t.lineas.length;
    $('cestaVacia').hidden = !vacia;
    $('cestaPie').hidden = vacia;
    $('cestaSubtotal').textContent = euros(t.subtotal);
    $('cestaEnvio').textContent = t.envio ? euros(t.envio) : 'Gratis';
    var notas = [];
    if (!t.minimoOk) {
      notas.push('<span class="is-error">El pedido mínimo es de ' + datos.minimoSobres + ' sobres (o ' + datos.minimoSobresAniversario +
        ' de 30 Aniversario). Llevas ' + t.sobres + (t.sobres === 1 ? ' sobre' : ' sobres') + '.</span>');
    }
    if (t.envio && t.faltaGratis) notas.push('Te faltan <strong>' + euros(t.faltaGratis) + '</strong> para el envío gratis.');
    $('cestaNota').innerHTML = notas.join('<br>');
    $('cestaNota').hidden = !notas.length;
    $('cestaContinuar').disabled = !t.minimoOk;
    $('cestaTotal').textContent = euros(t.total);
    $('formTotal').textContent = euros(t.total);
    // si se vacía la cesta estando en el formulario, volvemos a la lista
    if ((vacia || !t.minimoOk) && pasoActual === 'envio') irPaso('cesta');
  }

  // ── panel lateral ──────────────────────────────────
  var panel = $('cesta');
  var velo = $('cestaVelo');
  var pasoActual = 'cesta';
  var ultimoFoco = null;

  function abrir() {
    ultimoFoco = document.activeElement;
    velo.hidden = false;
    panel.removeAttribute('inert');
    panel.setAttribute('aria-hidden', 'false');
    fab.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(function () {
      velo.classList.add('is-abierto');
      panel.classList.add('is-abierto');
    });
    document.body.classList.add('cesta-abierta');
    setTimeout(function () { $('cestaCerrar').focus(); }, 50);
  }
  function cerrar() {
    velo.classList.remove('is-abierto');
    panel.classList.remove('is-abierto');
    panel.setAttribute('inert', '');
    panel.setAttribute('aria-hidden', 'true');
    fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('cesta-abierta');
    setTimeout(function () { velo.hidden = true; }, 300);
    if (pasoActual === 'hecho') irPaso('cesta');
    if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
  }
  function irPaso(paso) {
    pasoActual = paso;
    panel.querySelectorAll('.cesta-paso').forEach(function (s) { s.hidden = s.getAttribute('data-paso') !== paso; });
    $('cestaAtras').hidden = paso !== 'envio';
    $('cestaTitulo').textContent = paso === 'envio' ? 'Datos de envío' : paso === 'hecho' ? 'Pedido enviado' : 'Tu cesta';
    panel.scrollTop = 0;
    var cuerpo = panel.querySelector('.cesta-paso:not([hidden])');
    if (cuerpo) cuerpo.scrollTop = 0;
  }

  fab.addEventListener('click', abrir);
  velo.addEventListener('click', cerrar);
  $('cestaCerrar').addEventListener('click', cerrar);
  $('cestaAtras').addEventListener('click', function () { irPaso('cesta'); });
  $('cestaContinuar').addEventListener('click', function () {
    irPaso('envio');
    pedirToken();
    setTimeout(function () { $('pedidoForm').elements.nombre.focus(); }, 50);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel.classList.contains('is-abierto')) cerrar();
  });

  // clics en + / − / Añadir / Quitar, tanto en el catálogo como en la cesta
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add],[data-mas],[data-menos],[data-quitar],[data-cerrar]');
    if (!b) return;
    if (b.hasAttribute('data-cerrar')) { cerrar(); return; }
    var id = b.getAttribute('data-add') || b.getAttribute('data-mas') || b.getAttribute('data-menos') || b.getAttribute('data-quitar');
    if (b.hasAttribute('data-quitar')) { cambiar(id, -(cesta[id] || 0)); return; }
    var enCatalogo = !!b.closest('.prod-accion');
    var zonaFoco = zonaDe(b);
    var suelta = b.closest('[data-accion]');
    cambiar(id, b.hasAttribute('data-menos') ? -1 : 1);
    if (suelta) {
      var f = suelta.querySelector(b.hasAttribute('data-menos') ? '[data-menos]' : '[data-mas]') || suelta.querySelector('button');
      if (f) f.focus();
    }
    // tras pulsar en el catálogo, el foco vuelve al control que ha sustituido al botón
    if (enCatalogo && zonaFoco && porId[id]) {
      var acc = zonaFoco.querySelector('.prod[data-grupo="' + CSS.escape(porId[id].grupo) + '"] .prod-accion');
      var foco = acc && (acc.querySelector(b.hasAttribute('data-menos') ? '[data-menos]' : '[data-mas]') || acc.querySelector('button'));
      if (foco) foco.focus();
    }
  });

  // ── controles de búsqueda y filtros ────────────────
  function guardarEnUrl() {
    var u = new URLSearchParams();
    if (estado.cat !== 'todo') u.set('cat', estado.cat);
    if (estado.q) u.set('q', estado.q);
    if (estado.idioma !== 'todo') u.set('idioma', estado.idioma);
    if (estado.formato !== 'todo') u.set('formato', estado.formato);
    if (estado.disponibles) u.set('stock', '1');
    if (estado.orden !== 'destacado') u.set('orden', estado.orden);
    var s = u.toString();
    try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) { /* file:// */ }
  }
  function leerDeUrl() {
    var u = new URLSearchParams(location.search);
    if (u.get('cat')) estado.cat = u.get('cat');
    if (location.hash === '#cajas') estado.cat = 'misteriosa';
    estado.q = u.get('q') || '';
    estado.idioma = u.get('idioma') || 'todo';
    estado.formato = u.get('formato') || 'todo';
    estado.disponibles = u.get('stock') === '1';
    estado.orden = u.get('orden') || 'destacado';
  }
  function sincronizarControles() {
    var q = $('buscar'); if (q && q.value !== estado.q) q.value = estado.q;
    if ($('buscarBorrar')) $('buscarBorrar').hidden = !estado.q;
    document.querySelectorAll('[data-idioma]').forEach(function (c) {
      var on = c.getAttribute('data-idioma') === estado.idioma;
      c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', on);
    });
    document.querySelectorAll('[data-formato]').forEach(function (c) {
      var on = c.getAttribute('data-formato') === estado.formato;
      c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', on);
    });
    if ($('soloDisponibles')) $('soloDisponibles').checked = estado.disponibles;
    if ($('orden')) $('orden').value = estado.orden;
  }
  function aplicar(cambios, subir) {
    Object.keys(cambios).forEach(function (k) { estado[k] = cambios[k]; });
    sincronizarControles();
    pintarCatalogo();
    guardarEnUrl();
    if (subir) irAlCatalogo();
  }
  function irAlCatalogo() {
    var barra = document.querySelector('.tienda-barra');
    if (!barra) return;
    var y = barra.getBoundingClientRect().top + window.pageYOffset - 76;
    if (window.pageYOffset > y + 4 || window.pageYOffset < y - 4) window.scrollTo({ top: y, behavior: 'smooth' });
  }

  if (catalogoEl) {
    var temporizador;
    $('buscar').addEventListener('input', function (e) {
      clearTimeout(temporizador);
      var v = e.target.value;
      $('buscarBorrar').hidden = !v;
      temporizador = setTimeout(function () { aplicar({ q: v.trim() }); }, 150);
    });
    $('buscar').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); clearTimeout(temporizador); aplicar({ q: e.target.value.trim() }, true); e.target.blur(); }
      if (e.key === 'Escape' && e.target.value) { e.preventDefault(); aplicar({ q: '' }); }
    });
    $('buscarBorrar').addEventListener('click', function () { aplicar({ q: '' }); $('buscar').focus(); });
    $('soloDisponibles').addEventListener('change', function (e) { aplicar({ disponibles: e.target.checked }); });
    $('orden').addEventListener('change', function (e) { aplicar({ orden: e.target.value }); });
    // Filtros: en ordenador van en un menú lateral fijo; en el móvil y la tableta suben como una hoja desde abajo.
    var barraEl = document.querySelector('.tienda-barra');
    var movil = window.matchMedia('(max-width: 1023px)');
    // las categorías van en la barra en el móvil y arriba del menú lateral en ordenador
    function colocarCategorias() {
      var cats = $('categorias'), destino = movil.matches ? barraEl : $('catsLateral');
      if (cats && destino && cats.parentNode !== destino) destino.appendChild(cats);
    }
    colocarCategorias();
    movil.addEventListener('change', colocarCategorias);
    function filtros(abrir) {
      barraEl.classList.toggle('is-filtros', abrir);
      $('filtrosBtn').setAttribute('aria-expanded', String(abrir));
      var hoja = abrir && movil.matches;
      document.body.classList.toggle('filtros-hoja', hoja);
      $('filtrosVelo').hidden = !hoja;
      if (hoja) setTimeout(function () { var c = $('filtrosPanel').querySelector('.tfp-cerrar'); if (c) c.focus(); }, 60);
    }
    $('filtrosBtn').addEventListener('click', function () { filtros(!barraEl.classList.contains('is-filtros')); });
    $('filtrosVelo').addEventListener('click', function () { filtros(false); });
    document.addEventListener('click', function (e) { if (e.target.closest('[data-filtros-cerrar]')) { filtros(false); if (movil.matches) irAlCatalogo(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('filtros-hoja')) { filtros(false); $('filtrosBtn').focus(); } });
    movil.addEventListener('change', function () { if (barraEl.classList.contains('is-filtros')) filtros(true); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat],[data-idioma],[data-formato],[data-limpiar],[data-ir-cat],[data-desplazar]');
      if (!b) return;
      if (b.hasAttribute('data-cat')) aplicar({ cat: b.getAttribute('data-cat') });
      else if (b.hasAttribute('data-idioma')) aplicar({ idioma: b.getAttribute('data-idioma') });
      else if (b.hasAttribute('data-formato')) aplicar({ formato: b.getAttribute('data-formato') });
      else if (b.hasAttribute('data-limpiar')) {
        if (b.hasAttribute('data-solo-filtros')) aplicar({ idioma: 'todo', formato: 'todo', disponibles: false, orden: 'destacado' });
        else aplicar(JSON.parse(ESTADO_INICIAL), true);
      }
      else if (b.hasAttribute('data-ir-cat')) {
        e.preventDefault();
        var vacio = JSON.parse(ESTADO_INICIAL); vacio.cat = b.getAttribute('data-ir-cat');
        aplicar(vacio, true);
      } else if (b.hasAttribute('data-desplazar')) {
        var carril = b.closest('section').querySelector('.tienda-carril');
        carril.scrollBy({ left: Number(b.getAttribute('data-desplazar')) * carril.clientWidth * 0.85, behavior: 'smooth' });
      }
    });
  }

  // ── pedir por Instagram: copia el resumen y abre el chat ──
  function resumenTexto() {
    var t = totales();
    return '¡Hola! Quiero hacer este pedido desde la web:\n' +
      t.lineas.map(function (l) { return '• ' + l.cantidad + ' × ' + nombreLinea(l.p) + ' — ' + euros(l.total); }).join('\n') +
      '\nEnvío: ' + (t.envio ? euros(t.envio) : 'gratis') + '\nTotal: ' + euros(t.total);
  }
  // Copia en el momento (antes de abrir la otra pestaña, que quita el foco y hace fallar el portapapeles).
  function copiar(texto) {
    var ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).catch(function () {});
      ok = true;
    }
    return ok;
  }
  $('cestaIg').addEventListener('click', function () {
    var copiado = copiar(resumenTexto());
    var win = window.open(INSTAGRAM, '_blank');
    if (win) win.opener = null;
    $('cestaIgNota').textContent = copiado
      ? 'Pedido copiado. Pégalo en el chat de Instagram' + (win ? ' que se ha abierto.' : ': búscanos como @tcgbarnavending.')
      : 'Escríbenos por Instagram a @tcgbarnavending con lo que quieres.';
  });

  // ── formulario de envío ────────────────────────────
  var form = $('pedidoForm');
  var status = $('pedidoStatus');
  var endpoint = form.getAttribute('data-endpoint');
  var token = '';
  var tokenPedido = false;

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'sug-status' + (kind ? ' is-' + kind : '');
  }
  function pedirToken(forzar) {
    if (!endpoint || (tokenPedido && !forzar)) return;
    tokenPedido = true;
    fetch(endpoint, { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) { token = (d && d.token) || ''; })
      .catch(function () {});
  }

  var REGLAS = {
    correo: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); },
    telefono: function (v) { return /^\+?[\d\s().-]{9,20}$/.test(v); },
    cp: function (v) { return /^\d{5}$/.test(v); }
  };

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var el = form.elements;
    var primero = null;
    form.querySelectorAll('.sug-field').forEach(function (field) {
      var input = field.querySelector('input, textarea');
      if (!input.required) return;
      var v = input.value.trim();
      var mal = !v || (REGLAS[input.name] && !REGLAS[input.name](v));
      field.classList.toggle('is-invalid', mal);
      if (mal && !primero) primero = input;
    });
    var acepta = el.acepto.checked;
    $('aceptoWrap').classList.toggle('is-invalid', !acepta);
    if (primero || !acepta) {
      setStatus(primero ? 'Revisa los campos marcados.' : 'Tienes que aceptar las condiciones de venta.', 'error');
      (primero || el.acepto).focus();
      return;
    }
    if (el.web.value) return; // campo trampa

    var t = totales();
    if (!t.lineas.length || !t.minimoOk) { irPaso('cesta'); return; }

    var boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    setStatus('Enviando pedido…');

    var payload = {
      nombre: el.nombre.value.trim(), correo: el.correo.value.trim(), telefono: el.telefono.value.trim(),
      direccion: el.direccion.value.trim(), cp: el.cp.value.trim(), ciudad: el.ciudad.value.trim(),
      provincia: el.provincia.value.trim(), notas: el.notas.value.trim(), acepto: true,
      items: t.lineas.map(function (l) { return { id: l.p.id, cantidad: l.cantidad }; }),
      web: el.web.value, token: token
    };

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok || !d.ok) { var err = new Error('pedido'); err.code = d.error || ('http-' + res.status); err.producto = d.producto; throw err; }
        return d;
      });
    }).then(function (d) {
      cesta = {};
      guardarCesta();
      pintarCatalogo();
      pintarDestacados();
      pintarNovedades();
      pintarRelacionados();
      pintarSueltas();
      pintarCesta();
      form.reset();
      setStatus('');
      $('hechoNumero').textContent = 'Nº ' + d.numero;
      $('hechoTexto').textContent = d.confirmacion
        ? 'Te hemos mandado un correo con el resumen. En menos de 24 horas te escribimos con el total y los datos para el pago (Bizum o transferencia).'
        : 'Te escribimos en menos de 24 horas al correo que nos has dado con el total y los datos para el pago (Bizum o transferencia).';
      var enl = $('hechoEnlace');
      if (enl) { enl.hidden = !d.enlace; if (d.enlace) enl.href = d.enlace; }
      irPaso('hecho');
      fab.hidden = true;
      tokenPedido = false;
    }).catch(function (err) {
      var code = err && err.code;
      if (code === 'too-fast') { setStatus('Un momento… vuelve a pulsar «Enviar pedido» en unos segundos.', 'error'); return; }
      if (code === 'token') { pedirToken(true); setStatus('La página llevaba mucho rato abierta. Vuelve a pulsar «Enviar pedido».', 'error'); return; }
      if (code === 'minimo') { irPaso('cesta'); setStatus(''); return; }
      if (code === 'agotado') { setStatus((err.producto || 'Un producto') + ' se acaba de agotar. Quítalo de la cesta y vuelve a intentarlo.', 'error'); return; }
      setStatus('No se ha podido enviar el pedido. Escríbenos a tcgbarnavending@gmail.com o por Instagram.' + (code ? ' (' + code + ')' : ''), 'error');
    }).finally(function () { boton.disabled = false; });
  });

  form.addEventListener('input', function (e) {
    var f = e.target.closest('.sug-field, .cesta-acepto');
    if (f) f.classList.remove('is-invalid');
  });

  // ── arranque ───────────────────────────────────────
  fetch(CATALOGO_URL, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      datos = d;
      maxPorProducto = Number(d.maxPorProducto) || 20;
      d.productos.forEach(function (p) {
        porId[p.id] = p;
        var g = p.grupo || p.id;
        if (!porGrupo[g]) { porGrupo[g] = { grupo: g, items: [] }; colecciones.push(porGrupo[g]); }
        porGrupo[g].items.push(p);
      });
      // fuera de la cesta lo que ya no existe o se ha agotado
      Object.keys(cesta).forEach(function (id) {
        if (!porId[id] || !porId[id].disponible || porId[id].consultar) delete cesta[id];
        else cesta[id] = Math.min(maxPorProducto, Math.max(1, parseInt(cesta[id], 10) || 1));
      });
      guardarCesta();
      if (d.aviso) { var a = $('tiendaAviso'); a.textContent = d.aviso; a.hidden = false; }
      if (catalogoEl) {
        leerDeUrl();
        sincronizarControles();
        pintarDestacados();
        pintarNovedades();
        pintarEscaparate();
      }
      pintarFicha();
      pintarRelacionados();
      pintarCatalogo();
      if (catalogoEl && (location.hash === '#cajas' || location.search)) setTimeout(irAlCatalogo, 60);
      pintarSueltas();
      pintarCesta();
    })
    .catch(function () {
      if (catalogoEl) catalogoEl.innerHTML = '<p class="tienda-cargando">No se han podido cargar los productos. Recarga la página o escríbenos por <a href="' + INSTAGRAM + '">Instagram</a>.</p>';
    });
})();
