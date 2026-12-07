# TCG Barna Vending — Web

Landing page estática de [TCG Barna Vending](https://tcgbarnavending.com): máquinas vending de trading cards (Pokémon TCG, One Piece TCG, Dragon Ball SCG) en Barcelona.

## Estructura

```
index.html      Página única (landing)
css/            Estilos, un archivo por sección (variables.css define la paleta)
js/             Navbar móvil, carrusel de máquinas y animaciones de scroll
imagenes/       Fotos de colecciones (galería "Últimas llegadas")
maquinas/       Fotos de las máquinas vending (carrusel)
robots.txt      SEO
sitemap.xml     SEO
```

## Tienda online

`tienda.html` es la tienda con envío a casa. No cobra en la web: el cliente manda el pedido, llega un correo a tcgbarnavending@gmail.com (función `api/pedido.mjs`, con Resend, igual que las sugerencias) y se le contesta con el total y el pago por Bizum o transferencia.

- **Catálogo:** `datos/productos.json`, sacado del Excel de pedidos (pestaña «Mr Nono»; PVP por sobre de las pestañas Resumen y Stock; caja = sobres × PVP − 10 %). Cada colección (`grupo`) tiene variantes `sobre`, `caja` o `bundle`, cada una con `precio`, `sobres`, `foto`, `disponible` y `mrnono` (id del producto en mrnonohobbies.com).
- **Envío y mínimo:** `envio` (`precio` por debajo de `gratisDesde`, gratis a partir de ahí) y `minimoSobres` / `minimoSobresAniversario`. La función recalcula precios, envío y mínimo con este mismo archivo, así que no se pueden manipular desde el navegador. `vercel.json` lo incluye en la función.
- **Disponibilidad:** `scripts/actualizar-disponibilidad.mjs` marca como agotado lo que Mr Nono tiene «Fuera de stock» (y vuelve a activar lo que vuelve a haber). Desde el 27/11/2026 Mr Nono bloquea las peticiones automáticas, así que el stock se lee desde Chrome y se pasa con `--desde stock.json`; el workflow `.github/workflows/disponibilidad.yml` ya no tiene cron (solo se lanza a mano). Para probar sin guardar: `--prueba`.
- **Fotos de cajas:** `imagenes/cajas/` (960×720, fondo blanco).
- **Página de la tienda:** cabecera, Destacados (lista `destacados` de `productos.json`, por `grupo`, en ese orden), banner de Cajas Misteriosas y catálogo con buscador, pestañas de categoría, filtros (idioma, formato, solo con stock) y orden por precio. El estado de los filtros se guarda en la URL (`?cat=misteriosa&q=…`); `tienda.html#cajas` abre las cajas.
- **Cajas Misteriosas** (fichas en `/cajas-misteriosas/<linea>-<tamano>/`; el listado está en la tienda y `/cajas-misteriosas/` redirige allí): 6 productos en `datos/productos.json` con `juego: "misteriosa"` (línea `pokemon`/`variada`, tamaño `basica`/`media`/`premium`, `precio`, `valor`, `contenido`). Los textos de cada tipo de sobre y de «¿Qué puede tocar?» están en `cajasMisteriosas.tipos`. Cuentan como pedido válido por sí solas (`exentoMinimo`) y no salen en el catálogo de `tienda.html`. Se agotan como cualquier producto: `"disponible": false`. Las páginas las genera `node scripts/generar-cajas.mjs`: vuelve a lanzarlo si cambias precio, valor, contenido, foto o el menú/pie de `tienda.html`. Las fotos son provisionales (`imagenes/cajas-misteriosas/*.svg`): cámbialas por fotos reales y ajusta `foto`.
- **Textos legales:** `condiciones-venta.html` (envío, pedido mínimo, desistimiento de 14 días y formulario). Hay datos del titular pendientes marcados en rojo.

## Desarrollo

No hay build ni dependencias: es HTML/CSS/JS plano. Abre `index.html` en el navegador o sirve la carpeta con cualquier servidor estático:

```bash
python3 -m http.server 8000
```

## Tareas pendientes

- Añadir el embed de Google Maps en la sección "Dónde encontrarnos" (instrucciones en el comentario del propio `index.html`).
- Rellenar la ubicación real de cada máquina en el carrusel.
- Sección de estadísticas comentada en `index.html` hasta tener datos reales.
