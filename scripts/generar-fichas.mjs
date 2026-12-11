// Genera la ficha de cada colección de la tienda a partir de datos/productos.json:
//   tienda/<grupo>/index.html   (p. ej. /tienda/ninja-spinner-jp/)
// Las Cajas Misteriosas tienen las suyas (scripts/generar-cajas.mjs).
//
// Uso: node scripts/generar-fichas.mjs
// Vuelve a lanzarlo si añades o quitas productos, o cambias nombre, código, foto, precio o formatos,
// y si cambias el menú, la cesta o el pie de tienda.html (se copian de allí).
// El stock, las etiquetas «Nuevo»/«Preventa» y los relacionados NO hace falta: js/tienda.js los lee de
// productos.json al abrir la página.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOMINIO = 'https://tcgbarnavending.es';
const datos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'datos/productos.json'), 'utf8'));
const tienda = fs.readFileSync(path.join(RAIZ, 'tienda.html'), 'utf8');

const JUEGOS = { pokemon: { nombre: 'Pokémon', icono: '⚡' }, onepiece: { nombre: 'One Piece', icono: '🏴‍☠️' }, dragonball: { nombre: 'Dragon Ball', icono: '🐉' } };
const IDIOMAS = { ES: ['🇪🇸', 'Español', 'en español'], JP: ['🇯🇵', 'Japonés', 'en japonés'], KR: ['🇰🇷', 'Coreano', 'en coreano'], CN: ['🇨🇳', 'Chino', 'en chino'], EN: ['🇬🇧', 'Inglés', 'en inglés'] };
const VARIANTES = { sobre: 'Sobre suelto', caja: 'Caja', bundle: 'Bundle' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const eur = (n) => n.toFixed(2).replace('.', ',') + ' €';
const eurCorto = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')) + ' €';
const mini = (f) => '/imagenes/mini/' + f.replace(/^imagenes\//, '').replace(/\.[a-z]+$/i, '.webp');

// ── colecciones ──
const colecciones = new Map();
for (const p of datos.productos) {
  if (p.juego === 'misteriosa') continue;
  const g = p.grupo || p.id;
  if (!colecciones.has(g)) colecciones.set(g, []);
  colecciones.get(g).push(p);
}

// ── trozos comunes copiados de tienda.html, con rutas absolutas ──
const absolutas = (html) => html.replace(/(href|src)="(?!https?:|mailto:|tel:|#|\/|data:)([^"]+)"/g, '$1="/$2"');
function trozo(desde, hasta) {
  const i = tienda.indexOf(desde), j = tienda.indexOf(hasta, i);
  if (i < 0 || j < 0) throw new Error(`No encuentro «${desde}» … «${hasta}» en tienda.html`);
  return absolutas(tienda.slice(i, j + hasta.length));
}
const NAV = trozo('<!-- NAVBAR -->', '</nav>').replace(' aria-current="page"', '');
const CESTA = trozo('<!-- BOTÓN FLOTANTE DE LA CESTA -->', '</aside>');
const PIE = trozo('<!-- FOOTER -->', '</footer>');
const V_JS = (tienda.match(/js\/tienda\.js\?v=(\d+)/) || [, '1'])[1];
const V_CSS = (tienda.match(/css\/tienda\.css\?v=(\d+)/) || [, '1'])[1];
const V_CSS2 = (tienda.match(/css\/tienda2\.css\?v=(\d+)/) || [, '1'])[1];

const envio = datos.envio;
const minimo = `${datos.minimoSobres} sobres (o ${datos.minimoSobresAniversario} de 30 Aniversario); una caja cuenta todos sus sobres`;

function formato(p) { return p.formato || (p.variante === 'sobre' ? 'Sobre suelto' : `${VARIANTES[p.variante] || 'Caja'} · ${p.sobres} sobres`); }

function ficha(grupo, items) {
  const p0 = items[0];
  const j = JUEGOS[p0.juego] || JUEGOS.pokemon;
  const [bandera, idioma, enIdioma] = IDIOMAS[p0.idioma] || ['', p0.idioma || '', ''];
  const elegido = items.find((p) => p.disponible) || p0;
  const ruta = `/tienda/${grupo}/`;
  const catUrl = `/tienda.html?cat=${p0.juego}${p0.idioma ? `&idioma=${p0.idioma}` : ''}`;
  const conPrecio = items.filter((p) => !p.consultar && p.precio != null);
  const fotos = [...new Map(items.filter((p) => p.foto).map((p) => [p.foto, p])).values()];
  const titulo = `${p0.nombre}${p0.codigo ? ` (${p0.codigo})` : ''} ${j.nombre} ${enIdioma}`.replace(/\s+/g, ' ').trim();

  const resumenPrecios = conPrecio.map((p) => `${p.variante === 'sobre' ? 'sobre suelto' : formato(p).toLowerCase()} a ${eurCorto(p.precio)}`);
  const descripcion = `${p0.nombre}${p0.codigo ? ` (${p0.codigo})` : ''}, ${j.nombre} ${enIdioma}` +
    (resumenPrecios.length ? `: ${resumenPrecios.join(' y ')}.` : '. Precio a consultar.') +
    ` Producto original y precintado. Envío a España peninsular, gratis desde ${eurCorto(envio.gratisDesde)}.`;

  const variantes = items.length > 1 ? `
        <div class="ficha-variantes" role="radiogroup" aria-label="Formato">
${items.map((p) => `          <button type="button" role="radio" class="ficha-variante${p.id === elegido.id ? ' is-on' : ''}${p.disponible ? '' : ' is-agotada'}" aria-checked="${p.id === elegido.id}" data-ficha-variante="${esc(p.id)}">
            <span>${esc(formato(p))}</span>
            <strong data-precio>${!p.disponible ? 'Agotado' : p.consultar ? 'Consultar' : eur(p.precio)}</strong>
          </button>`).join('\n')}
        </div>` : '';

  const miniaturas = fotos.length > 1 ? `
        <div class="ficha-minis">
${fotos.map((p) => `          <button type="button" class="ficha-mini${p.id === elegido.id ? ' is-on' : ''}" data-ficha-mini="${esc(p.id)}" aria-label="Ver ${esc(formato(p).toLowerCase())}"><img src="${esc(mini(p.foto))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/${esc(p.foto)}'" /></button>`).join('\n')}
        </div>` : '';

  const filasDatos = [
    ['Juego', `${j.icono} ${j.nombre}`],
    ['Idioma', `${bandera} ${idioma}`],
    p0.codigo && ['Código del set', p0.codigo],
    ['Formatos', items.map(formato).join(' · ')],
    ...items.filter((p) => p.variante !== 'sobre' && p.sobres).map((p) => [`Sobres por ${(VARIANTES[p.variante] || 'caja').toLowerCase()}`, String(p.sobres)])
  ].filter(Boolean);

  const main = `  <main class="tienda ficha" data-ficha="${esc(grupo)}">
    <nav class="caja-migas" aria-label="Estás en"><a href="/tienda.html">Tienda</a> <span aria-hidden="true">›</span> <a href="${esc(catUrl)}">${esc(j.nombre)} ${esc(enIdioma)}</a> <span aria-hidden="true">›</span> <span>${esc(p0.nombre)}</span></nav>
    <div class="ficha-grid">
      <div class="ficha-galeria">
        <div class="ficha-foto">
          ${elegido.foto ? `<img data-ficha-foto src="${esc(mini(elegido.foto))}" alt="${esc(titulo)}" width="600" height="600" onerror="this.onerror=null;this.src='/${esc(elegido.foto)}'" />` : `<div class="prod-sinfoto prod-sinfoto--${esc(p0.juego)}"><span class="prod-sinfoto-icono" aria-hidden="true">${j.icono}</span><span class="prod-sinfoto-txt">Foto próximamente</span></div>`}
          <div class="prod-insignias" data-ficha-insignias>${p0.etiqueta ? `<span class="prod-insignia">${esc(p0.etiqueta)}</span>` : ''}</div>
        </div>${miniaturas}
      </div>
      <div class="ficha-info">
        <p class="ficha-linea"><a href="${esc(catUrl)}">${j.icono} ${esc(j.nombre)}</a> <span aria-hidden="true">·</span> ${bandera} ${esc(idioma)}</p>
        <h1>${esc(p0.nombre)}${p0.codigo ? ` <small>${esc(p0.codigo)}</small>` : ''}</h1>
        <div class="ficha-stock-wrap" data-ficha-stock>${elegido.disponible ? '<span class="ficha-stock">En stock</span>' : '<span class="ficha-stock ficha-stock--no">Agotado</span>'}</div>
${variantes}
        <div class="ficha-compra">
          <div>
            <span class="ficha-precio" data-ficha-precio>${elegido.consultar ? 'Precio a consultar' : eur(elegido.precio)}</span>
            <p class="ficha-detalle" data-ficha-detalle>${esc(elegido.detalle)}</p>
          </div>
          <div class="prod-accion ficha-accion" data-accion="${esc(elegido.id)}" data-ficha-accion data-texto="Añadir a la cesta">${
            !elegido.disponible ? '<span class="prod-agotado">Agotado</span>'
            : elegido.consultar ? '<a class="prod-add prod-consultar" href="https://ig.me/m/tcgbarnavending" target="_blank" rel="noopener">Consultar</a>'
            : `<button type="button" class="prod-add" data-add="${esc(elegido.id)}">Añadir a la cesta</button>`}</div>
        </div>
        ${items.some((p) => p.consultar) ? '<p class="ficha-nota">Este producto no tiene precio en la web: pregúntanos por Instagram y te decimos precio y plazo.</p>' : ''}

        <ul class="ficha-ventajas">
          <li><span aria-hidden="true">🚚</span><div><strong>Envío a España peninsular</strong>${eurCorto(envio.precio)}, gratis en pedidos desde ${eurCorto(envio.gratisDesde)}.</div></li>
          <li><span aria-hidden="true">✅</span><div><strong>Original y precintado</strong>Producto oficial, sin abrir.</div></li>
          <li><span aria-hidden="true">📦</span><div><strong>Pedido mínimo</strong>${esc(minimo)}.</div></li>
          <li><span aria-hidden="true">↩️</span><div><strong>14 días para devolver</strong>Sin abrir. <a href="/devoluciones.html">Ver devoluciones</a>.</div></li>
        </ul>

        <h2 class="ficha-h2">Datos del producto</h2>
        <dl class="ficha-datos">
${filasDatos.map(([k, v]) => `          <div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('\n')}
        </dl>
      </div>
    </div>

    <section class="ficha-relacionados" aria-labelledby="relTitulo">
      <h2 class="tienda-grupo-titulo" id="relTitulo">Más ${esc(j.nombre)} ${esc(enIdioma)}</h2>
      <div class="tienda-grid" data-relacionados="${esc(grupo)}"></div>
    </section>

    <p class="tienda-legal-nota">Precios con IVA incluido. Si algún producto no lo tenemos en stock y hay que pedirlo, el envío puede tardar de 15 a 20 días: te lo avisamos antes de que pagues. Consulta las <a href="/condiciones-venta.html">condiciones de venta</a> y la <a href="/devoluciones.html">política de devoluciones</a>.</p>
  </main>`;

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: titulo,
    description: descripcion,
    image: fotos.map((p) => `${DOMINIO}/${p.foto}`),
    sku: grupo,
    ...(p0.codigo ? { mpn: p0.codigo } : {}),
    ...(conPrecio.length ? {
      offers: conPrecio.map((p) => ({
        '@type': 'Offer',
        name: formato(p),
        url: `${DOMINIO}${ruta}`,
        price: p.precio.toFixed(2),
        priceCurrency: 'EUR',
        availability: p.disponible ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@type': 'Organization', name: 'TCG Barna Vending' }
      }))
    } : {})
  };

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <!-- Generado por scripts/generar-fichas.mjs: no lo edites a mano -->
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(titulo)} — TCG Barna Vending</title>
  <meta name="description" content="${esc(descripcion)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${DOMINIO}${ruta}" />
  <meta property="og:type" content="product" />
  <meta property="og:url" content="${DOMINIO}${ruta}" />
  <meta property="og:title" content="${esc(titulo)}" />
  <meta property="og:description" content="${esc(descripcion)}" />
  <meta property="og:locale" content="es_ES" />
  ${elegido.foto ? `<meta property="og:image" content="${DOMINIO}/${esc(elegido.foto)}" />` : ''}
  <meta name="theme-color" content="#0A0B16" />
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M10 50 A40 40 0 0 1 90 50Z' fill='%23E53935'/><path d='M10 50 A40 40 0 0 0 90 50Z' fill='%23fff'/><circle cx='50' cy='50' r='40' fill='none' stroke='%23222' stroke-width='5'/><line x1='10' y1='50' x2='90' y2='50' stroke='%23222' stroke-width='5'/><circle cx='50' cy='50' r='13' fill='%23222'/><circle cx='50' cy='50' r='8' fill='%23fff'/></svg>" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/variables.css" />
  <link rel="stylesheet" href="/css/base.css" />
  <link rel="stylesheet" href="/css/navbar.css" />
  <link rel="stylesheet" href="/css/hero.css" />
  <link rel="stylesheet" href="/css/sections.css" />
  <link rel="stylesheet" href="/css/footer.css" />
  <link rel="stylesheet" href="/css/responsive.css" />
  <link rel="stylesheet" href="/css/cookies.css" />
  <link rel="stylesheet" href="/css/sugerencias.css" />
  <link rel="stylesheet" href="/css/tienda.css?v=${V_CSS}" />
  <link rel="stylesheet" href="/css/cajas.css?v=3" />
  <link rel="stylesheet" href="/css/caja-animada.css?v=1" />
  <link rel="stylesheet" href="/css/tienda2.css?v=${V_CSS2}" />
  <script type="application/ld+json">
${JSON.stringify(jsonld, null, 2)}
  </script>
</head>
<body class="pagina-tienda pagina-ficha">

  ${NAV}

${main}

  ${CESTA}

  ${PIE}

  <script src="/js/navbar.js" defer></script>
  <script src="/js/cookie-consent.js" defer></script>
  <script src="/js/caja-animada.js?v=1" defer></script>
  <script src="/js/tienda.js?v=${V_JS}" defer></script>
  <script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
`;
}

// ── escribir (y borrar las fichas de colecciones que ya no existen) ──
const dir = path.join(RAIZ, 'tienda');
fs.mkdirSync(dir, { recursive: true });
for (const viejo of fs.readdirSync(dir)) {
  if (!colecciones.has(viejo) && fs.existsSync(path.join(dir, viejo, 'index.html'))) {
    fs.rmSync(path.join(dir, viejo), { recursive: true });
    console.log('  borrada tienda/' + viejo + '/');
  }
}
for (const [grupo, items] of colecciones) {
  if (!/^[a-z0-9-]+$/.test(grupo)) { console.warn('  grupo con caracteres raros, me lo salto:', grupo); continue; }
  fs.mkdirSync(path.join(dir, grupo), { recursive: true });
  fs.writeFileSync(path.join(dir, grupo, 'index.html'), ficha(grupo, items));
}
console.log(`${colecciones.size} fichas en tienda/<grupo>/index.html`);

// ── sitemap.xml: las fichas van entre dos marcas y se rehacen cada vez ──
{
  const f = path.join(RAIZ, 'sitemap.xml');
  let xml = fs.readFileSync(f, 'utf8');
  const INI = '  <!-- fichas de la tienda: las genera scripts/generar-fichas.mjs -->', FIN = '  <!-- /fichas de la tienda -->';
  const hoy = new Date().toISOString().slice(0, 10);
  const bloque = [INI, ...[...colecciones.keys()].filter((g) => /^[a-z0-9-]+$/.test(g)).map((g) =>
    `  <url>\n    <loc>${DOMINIO}/tienda/${g}/</loc>\n    <lastmod>${hoy}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`), FIN].join('\n');
  const i = xml.indexOf(INI), j = xml.indexOf(FIN);
  xml = i >= 0 && j > i ? xml.slice(0, i) + bloque + xml.slice(j + FIN.length) : xml.replace('</urlset>', bloque + '\n</urlset>');
  fs.writeFileSync(f, xml);
  console.log('sitemap.xml actualizado');
}
