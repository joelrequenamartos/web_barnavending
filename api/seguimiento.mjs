// Función de Vercel: la página /pedido consulta aquí el estado de un pedido.
//   - POST { numero, correo }  → el cliente escribe su nº de pedido y el correo con el que lo hizo
//   - GET  ?n=BV-…&t=firma     → enlace directo de los correos (la firma la da api/_lib/pedidos.mjs)
// Solo devuelve lo que el cliente puede ver (vistaCliente): nada de dirección completa, teléfono ni notas internas.
import { supabase, claveSupabase, firmaValida, vistaCliente } from './_lib/pedidos.mjs';

const NUMERO = /^BV-\d{4}-[A-Z0-9]{4}$/;

async function buscar(numero) {
  const r = await supabase(`/rest/v1/pedidos?select=*&numero=eq.${encodeURIComponent(numero)}`);
  return r.ok && r.datos.length ? r.datos[0] : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!claveSupabase()) return res.status(500).json({ ok: false, error: 'not-configured' });
  const noEncontrado = () => res.status(404).json({ ok: false, error: 'no-encontrado' });

  if (req.method === 'GET') {
    const numero = String(req.query.n || '').trim().toUpperCase();
    if (!NUMERO.test(numero) || !firmaValida(numero, req.query.t)) return noEncontrado();
    const p = await buscar(numero);
    return p ? res.status(200).json({ ok: true, pedido: vistaCliente(p) }) : noEncontrado();
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};
    const numero = String(body.numero || '').trim().toUpperCase().replace(/\s+/g, '');
    const correo = String(body.correo || '').trim().toLowerCase();
    if (!NUMERO.test(numero) || !correo) return noEncontrado();
    const p = await buscar(numero);
    // misma respuesta si no existe o si el correo no coincide: así no se puede saber qué números existen
    if (!p || String(p.correo || '').trim().toLowerCase() !== correo) {
      await new Promise((r) => setTimeout(r, 400)); // frena a quien pruebe números a lo loco
      return noEncontrado();
    }
    return res.status(200).json({ ok: true, pedido: vistaCliente(p) });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ ok: false });
}
