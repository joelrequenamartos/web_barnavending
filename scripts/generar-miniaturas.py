# Miniaturas cuadradas para las tarjetas de la tienda (js/tienda.js → rutaMini).
# Recorta el blanco que sobra alrededor del producto y lo centra en un cuadrado de 600 px con un poco de margen,
# así los sobres no se ven diminutos. La foto original se sigue usando en la ficha de cada producto.
#
# Uso: python3 scripts/generar-miniaturas.py          (solo las que faltan o han cambiado)
#      python3 scripts/generar-miniaturas.py --todas  (todas otra vez)
# Lánzalo cuando añadas o cambies la «foto» de un producto en datos/productos.json.
# Si falta una miniatura, la tienda usa la foto original (no se rompe nada).
import json, os, sys
from PIL import Image, ImageChops

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LADO, MARGEN = 600, 0.07

def mini(origen, destino):
    im = Image.open(origen).convert('RGB')
    fondo = Image.new('RGB', im.size, (255, 255, 255))
    caja = ImageChops.difference(im, fondo).point(lambda x: 255 if x > 18 else 0).getbbox() or (0, 0) + im.size
    im = im.crop(caja)
    util = int(LADO * (1 - 2 * MARGEN))
    escala = min(util / im.width, util / im.height)
    im = im.resize((max(1, round(im.width * escala)), max(1, round(im.height * escala))), Image.LANCZOS)
    lienzo = Image.new('RGB', (LADO, LADO), (255, 255, 255))
    lienzo.paste(im, ((LADO - im.width) // 2, (LADO - im.height) // 2))
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    lienzo.save(destino, 'WEBP', quality=82, method=6)

datos = json.load(open(os.path.join(RAIZ, 'datos/productos.json'), encoding='utf-8'))
todas = '--todas' in sys.argv
hechas = 0
for foto in sorted({p['foto'] for p in datos['productos'] if p.get('foto') and p.get('juego') != 'misteriosa'}):
    origen = os.path.join(RAIZ, foto)
    destino = os.path.join(RAIZ, 'imagenes/mini', os.path.relpath(foto, 'imagenes'))
    destino = os.path.splitext(destino)[0] + '.webp'
    if not os.path.exists(origen):
        print('  falta la foto', foto); continue
    if not todas and os.path.exists(destino) and os.path.getmtime(destino) >= os.path.getmtime(origen):
        continue
    mini(origen, destino); hechas += 1
print(f'{hechas} miniaturas generadas en imagenes/mini/')
