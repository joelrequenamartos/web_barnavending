// Genera la ficha de cada Caja Misteriosa a partir de datos/productos.json:
//   cajas-misteriosas/<linea>-<tamano>/index.html
// El listado está en la tienda (tienda.html#cajas); /cajas-misteriosas/ redirige allí (vercel.json).
//
// Uso: node scripts/generar-cajas.mjs
// Vuelve a lanzarlo si cambias precio, valor, contenido, «¿Qué puede tocar?», foto o disponibilidad
// de una caja en datos/productos.json, o si cambias el menú, la cesta o el pie de tienda.html
// (se copian de allí para que sean siempre iguales).
//
// La cesta y el botón «Añadir al carrito» los gestiona js/tienda.js, el mismo de la tienda:
// la disponibilidad real se vuelve a leer de productos.json al abrir la página.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOMINIO = 'https://tcgbarnavending.es';
const BASE = '/cajas-misteriosas';
const datos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'datos/productos.json'), 'utf8'));
const tienda = fs.readFileSync(path.join(RAIZ, 'tienda.html'), 'utf8');
const TIPOS = datos.cajasMisteriosas.tipos;
const cajas = datos.productos.filter((p) => p.juego === 'misteriosa');

const LINEAS = {
  pokemon: { nombre: 'Pokémon', icono: '⚡', sub: 'Solo Pokémon: sobres coreanos, japoneses y en español.' },
  variada: { nombre: 'Variada', icono: '🎲', sub: 'Pokémon, One Piece y Dragon Ball en la misma caja.' }
};
const TAMANOS = { basica: 'Básica', media: 'Media', premium: 'Premium' };
const ORDEN_TAMANO = ['basica', 'media', 'premium'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const eur = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')) + ' €';
const slug = (p) => `${p.linea}-${p.tamano}`;
const url = (p) => `${BASE}/${slug(p)}/`;
const unidad = (p) => (p.contenido.some((c) => c.tipo === 'carta-ar') ? 'sobres y cartas' : 'sobres');
const envio = datos.envio;
const envioTexto = (p) =>
  p.precio >= envio.gratisDesde
    ? `<strong>Envío gratis</strong> a España peninsular.`
    : `Envío a España peninsular: <strong>${eur(envio.precio)}</strong>. Gratis si tu pedido llega a ${eur(envio.gratisDesde)} (por ejemplo, con otra caja o unos sobres).`;

// «¿Qué puede tocar?»: una línea por grupo; los 30 Aniversario coreano y japonés se juntan.
function puedeTocar(p) {
  const grupos = new Map();
  for (const c of p.contenido) {
    const t = TIPOS[c.tipo];
    if (!grupos.has(t.grupo)) grupos.set(t.grupo, []);
    grupos.get(t.grupo).push(c.tipo);
  }
  return [...grupos].map(([grupo, tipos]) => {
    if (grupo === '30 Aniversario') {
      const idiomas = tipos.map((k) => (k.endsWith('-kr') ? 'coreano' : 'japonés'));
      return { grupo, texto: `Colección 30 Aniversario en ${idiomas.join(' y ')}` };
    }
    return { grupo, texto: TIPOS[tipos[0]].puede };
  });
}
const contenidoTexto = (c) => `${c.cantidad} ${c.cantidad === 1 ? TIPOS[c.tipo].uno : TIPOS[c.tipo].varios}`;

// ── trozos comunes copiados de tienda.html, con rutas absolutas (las páginas van en subcarpetas) ──
function absolutas(html) {
  return html
    .replace(/(href|src)="(?!https?:|mailto:|tel:|#|\/|data:)([^"]+)"/g, '$1="/$2"');
}
function trozo(desde, hasta) {
  const i = tienda.indexOf(desde), j = tienda.indexOf(hasta, i);
  if (i < 0 || j < 0) throw new Error(`No encuentro «${desde}» … «${hasta}» en tienda.html`);
  return absolutas(tienda.slice(i, j + hasta.length));
}
const NAV = trozo('<!-- NAVBAR -->', '</nav>')
  .replace(' aria-current="page"', '')
  .replace(/<li><a href="\/cajas-misteriosas\/"[^<]*<\/a><\/li>/, '<li><a href="/cajas-misteriosas/" aria-current="page">Cajas Misteriosas</a></li>');
const CESTA = trozo('<!-- BOTÓN FLOTANTE DE LA CESTA -->', '</aside>');
const PIE = trozo('<!-- FOOTER -->', '</footer>');
const VERSION_JS = (tienda.match(/js\/tienda\.js\?v=(\d+)/) || [, '1'])[1];

function pagina({ titulo, descripcion, ruta, imagen, jsonld, main }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <!-- Generado por scripts/generar-cajas.mjs: no lo edites a mano -->
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(titulo)}</title>
  <meta name="description" content="${esc(descripcion)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${DOMINIO}${ruta}" />
  <meta property="og:type" content="${jsonld['@type'] === 'Product' ? 'product' : 'website'}" />
  <meta property="og:url" content="${DOMINIO}${ruta}" />
  <meta property="og:title" content="${esc(titulo)}" />
  <meta property="og:description" content="${esc(descripcion)}" />
  <meta property="og:locale" content="es_ES" />
  <meta property="og:image" content="${DOMINIO}/${imagen}" />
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
  <link rel="stylesheet" href="/css/tienda.css?v=${VERSION_JS}" />
  <link rel="stylesheet" href="/css/cajas.css?v=3" />
  <link rel="stylesheet" href="/css/caja-animada.css?v=1" />
  <script type="application/ld+json">
${JSON.stringify(jsonld, null, 2)}
  </script>
</head>
<body class="pagina-tienda pagina-cajas">

  ${NAV}

${main}

  ${CESTA}

  ${PIE}

  <script src="/js/navbar.js" defer></script>
  <script src="/js/cookie-consent.js" defer></script>
  <script src="/js/caja-animada.js?v=1" defer></script>
  <script src="/js/tienda.js?v=${VERSION_JS}" defer></script>
  <script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
`;
}

const accion = (p, texto) =>
  `<div class="prod-accion" data-accion="${esc(p.id)}" data-texto="${esc(texto)}">${
    p.disponible ? `<button type="button" class="prod-add" data-add="${esc(p.id)}">${esc(texto)}</button>` : '<span class="prod-agotado">Agotado</span>'
  }</div>`;

const ordenadas = (linea) =>
  cajas.filter((p) => p.linea === linea).sort((a, b) => ORDEN_TAMANO.indexOf(a.tamano) - ORDEN_TAMANO.indexOf(b.tamano));

function oferta(p) {
  return {
    '@type': 'Offer',
    url: `${DOMINIO}${url(p)}`,
    price: p.precio.toFixed(2),
    priceCurrency: 'EUR',
    availability: p.disponible ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: 'TCG Barna Vending' }
  };
}
function descripcionCaja(p) {
  const grupos = [...new Set(p.contenido.map((c) => TIPOS[c.tipo].grupo))];
  return `${p.nombre}: ${p.sobres} ${unidad(p)} por ${eur(p.precio)}, con contenido valorado en ${eur(p.valor)}. ` +
    `Incluye ${grupos.join(', ').replace(/, ([^,]*)$/, ' y $1')}. ` +
    (p.precio >= envio.gratisDesde ? 'Envío gratis.' : `Envío gratis desde ${eur(envio.gratisDesde)}.`);
}

// ── listado ──
function tarjeta(p) {
  return `        <article class="prod caja-m${p.disponible ? '' : ' is-agotado'}" data-producto="${esc(p.id)}" data-linea="${esc(p.linea)}">
          <a class="prod-foto caja-m-foto caja-m-foto--animada" href="${url(p)}" tabindex="-1" aria-hidden="true">
            <div data-caja="${esc(p.id)}" data-lugar="lista"><noscript><img src="/${esc(p.foto)}" alt="" width="800" height="600" /></noscript></div>
            ${p.etiqueta ? `<span class="prod-etiqueta">${esc(p.etiqueta)}</span>` : ''}
          </a>
          <div class="prod-cuerpo">
            <div class="prod-tags"><span class="prod-tag">${LINEAS[p.linea].icono} ${LINEAS[p.linea].nombre}</span><span class="prod-idioma">${TAMANOS[p.tamano]}</span></div>
            <h3 class="prod-nombre"><a href="${url(p)}">${esc(p.nombre)}</a></h3>
            <p class="prod-detalle">${p.sobres} ${unidad(p)}</p>
            <p class="caja-m-valor">Valor ${eur(p.valor)} <span>· te ahorras ${eur(p.valor - p.precio)}</span></p>
            <a class="caja-m-ver" href="${url(p)}">Ver qué trae →</a>
            <p class="ca-aviso">Imagen orientativa: los sobres pueden no ser los que te lleguen.</p>
            <div class="prod-pie"><span class="prod-precio">${eur(p.precio)}</span>
              ${accion(p, 'Añadir al carrito')}
            </div>
          </div>
        </article>`;
}

function listado() {
  const bloques = Object.keys(LINEAS).map((linea) => `
    <section class="tienda-grupo caja-m-grupo" id="${linea}">
      <h2 class="tienda-grupo-titulo">${LINEAS[linea].icono} Caja Misteriosa ${LINEAS[linea].nombre}</h2>
      <p class="caja-m-grupo-sub">${LINEAS[linea].sub}</p>
      <div class="tienda-grid caja-m-grid">
${ordenadas(linea).map(tarjeta).join('\n')}
      </div>
    </section>`).join('\n');

  const main = `  <main class="tienda cajas">
    <nav class="caja-migas" aria-label="Estás en"><a href="/tienda.html">Tienda</a> <span aria-hidden="true">›</span> <span>Cajas Misteriosas</span></nav>
    <header class="tienda-hero">
      <span class="section-eyebrow">Cajas Misteriosas</span>
      <h1>Siempre recibes <span class="text-grad">más valor</span> del que pagas</h1>
      <p>Una caja misteriosa es una selección sorpresa de sobres precintados y cartas Art Rare japonesas. No sabes qué sets te van a tocar, pero sí lo que vale: cada caja trae contenido por más de lo que cuesta.</p>
      <ul class="tienda-ventajas">
        <li><span aria-hidden="true">🎁</span> Valen como pedido por sí solas</li>
        <li><span aria-hidden="true">🚚</span> Envío gratis desde ${eur(envio.gratisDesde)}</li>
        <li><span aria-hidden="true">✅</span> 100 % original y precintado</li>
      </ul>
    </header>
${bloques}

    <p class="tienda-legal-nota">Precios con IVA incluido. Producto 100 % original y precintado. Los sets concretos se eligen al azar entre los indicados en cada caja. Envíos a España peninsular: ${eur(envio.precio)} en pedidos de menos de ${eur(envio.gratisDesde)} y gratis desde ${eur(envio.gratisDesde)}. Consulta las <a href="/condiciones-venta.html">condiciones de venta</a> y la <a href="/devoluciones.html">política de devoluciones</a>.</p>
  </main>`;

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Cajas Misteriosas — TCG Barna Vending',
    itemListElement: [...ordenadas('pokemon'), ...ordenadas('variada')].map((p, i) => ({
      '@type': 'ListItem', position: i + 1, url: `${DOMINIO}${url(p)}`, name: p.nombre
    }))
  };
  return pagina({
    titulo: 'Cajas Misteriosas Pokémon, One Piece y Dragon Ball — TCG Barna Vending',
    descripcion: `Cajas misteriosas de sobres y cartas Art Rare japonesas desde ${eur(Math.min(...cajas.map((p) => p.precio)))}. Pokémon o variadas con One Piece y Dragon Ball. Siempre recibes más valor del que pagas.`,
    ruta: `${BASE}/`,
    imagen: cajas.find((p) => p.tamano === 'media').foto,
    jsonld,
    main
  });
}

// ── ficha ──
function ficha(p) {
  const ahorro = p.valor - p.precio;
  const hermanas = ordenadas(p.linea).filter((q) => q.id !== p.id);
  const main = `  <main class="tienda cajas caja-ficha${p.disponible ? '' : ' is-agotado'}" data-producto="${esc(p.id)}">
    <nav class="caja-migas" aria-label="Estás en"><a href="/tienda.html">Tienda</a> <span aria-hidden="true">›</span> <a href="/tienda.html#cajas">Cajas Misteriosas</a> <span aria-hidden="true">›</span> <span>${esc(p.nombre)}</span></nav>
    <div class="caja-ficha-grid">
      <div>
        <div class="caja-ficha-foto caja-ficha-foto--animada" role="img" aria-label="${esc(p.nombre)}">
          <div data-caja="${esc(p.id)}" data-lugar="ficha"><noscript><img src="/${esc(p.foto)}" alt="" width="800" height="600" /></noscript></div>
          ${p.etiqueta ? `<span class="prod-etiqueta">${esc(p.etiqueta)}</span>` : ''}
        </div>
        <p class="ca-aviso caja-ficha-aviso">Imagen orientativa: los sobres que se ven son un ejemplo y pueden no ser los que te lleguen. Lo que trae la caja es lo de la lista.</p>
      </div>
      <div class="caja-ficha-info">
        <div class="prod-tags"><span class="prod-tag">${LINEAS[p.linea].icono} ${LINEAS[p.linea].nombre}</span><span class="prod-idioma">${TAMANOS[p.tamano]}</span></div>
        <h1>${esc(p.nombre)}</h1>
        <p class="caja-ficha-n">${p.sobres} ${unidad(p)}</p>
        <div class="caja-ficha-valor">
          <span>Valor garantizado: <strong>${eur(p.valor)}</strong></span>
          <span>Contenido valorado en ${eur(p.valor)} · Te ahorras ${eur(ahorro)}</span>
        </div>
        <div class="caja-ficha-compra">
          <span class="prod-precio">${eur(p.precio)}</span>
          ${accion(p, 'Añadir al carrito')}
        </div>
        <p class="caja-ficha-envio">🚚 ${envioTexto(p)}</p>

        <h2>Qué trae</h2>
        <ul class="caja-ficha-lista">
${p.contenido.map((c) => `          <li>${esc(contenidoTexto(c))}</li>`).join('\n')}
        </ul>

        <details class="caja-ficha-puede">
          <summary>¿Qué puede tocar?</summary>
          <dl>
${puedeTocar(p).map((g) => `            <div><dt>${esc(g.grupo)}</dt><dd>${esc(g.texto)}</dd></div>`).join('\n')}
          </dl>
        </details>

        <p class="caja-ficha-nota">Producto 100 % original y precintado. Los sets concretos se eligen al azar entre los indicados.</p>
      </div>
    </div>

    <section class="caja-ficha-otras" aria-label="Otras cajas ${esc(LINEAS[p.linea].nombre)}">
      <h2>Otros tamaños</h2>
      <div class="caja-ficha-otras-grid">
${hermanas.map((q) => `        <a href="${url(q)}"><strong>${TAMANOS[q.tamano]}</strong><span>${eur(q.precio)} · ${q.sobres} ${unidad(q)} · valor ${eur(q.valor)}</span></a>`).join('\n')}
        <a href="/tienda.html#cajas"><strong>Ver todas</strong><span>Pokémon y Variada, en la tienda</span></a>
      </div>
    </section>

    <p class="tienda-legal-nota">Precios con IVA incluido. Consulta las <a href="/condiciones-venta.html">condiciones de venta</a> y la <a href="/devoluciones.html">política de devoluciones</a>.</p>
  </main>`;

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.nombre,
    description: descripcionCaja(p),
    image: `${DOMINIO}/${p.foto}`,
    sku: p.id,
    brand: { '@type': 'Brand', name: 'TCG Barna Vending' },
    offers: oferta(p)
  };
  return pagina({
    titulo: `${p.nombre} · ${eur(p.precio)} — TCG Barna Vending`,
    descripcion: descripcionCaja(p),
    ruta: url(p),
    imagen: p.foto,
    jsonld,
    main
  });
}

// ── escribir ──
const escribir = (rel, html) => {
  const f = path.join(RAIZ, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  console.log('  ' + rel);
};
if (cajas.length !== 6) console.warn(`Ojo: hay ${cajas.length} cajas misteriosas en productos.json`);
for (const p of cajas) escribir(`cajas-misteriosas/${slug(p)}/index.html`, ficha(p));
