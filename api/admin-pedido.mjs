// Función de Vercel: el panel /admin guarda aquí los cambios de un pedido (estado, seguimiento, notas)
// y, si se pide, avisa al cliente por correo del nuevo estado.
//
// Solo para administradores: el panel manda la sesión de Supabase (Authorization: Bearer …), aquí se comprueba
// que es un usuario válido y que su correo está en la tabla «administradores».
import { ESTADOS, supabase, claveSupabase, enviarCorreo, correoEstado, CORREO_TIENDA } from './_lib/pedidos.mjs';

const texto = (s, max) => { const t = String(s == null ? '' : s).trim().slice(0, max); return t || null; };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false }); }
  if (!claveSupabase()) return res.status(500).json({ ok: false, error: 'not-configured' });

  // ¿quién es?
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ ok: false, error: 'sesion' });
  const u = await supabase('/auth/v1/user', { token });
  const email = u.ok && u.datos && String(u.datos.email || '').toLowerCase();
  if (!email) return res.status(401).json({ ok: false, error: 'sesion' });
  const adm = await supabase(`/rest/v1/administradores?select=email&email=eq.${encodeURIComponent(email)}`);
  if (!adm.ok || !adm.datos.length) return res.status(403).json({ ok: false, error: 'no-admin' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};

  const id = String(body.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ ok: false, error: 'id' });
  if (!ESTADOS[body.estado]) return res.status(400).json({ ok: false, error: 'estado' });

  const leido = await supabase(`/rest/v1/pedidos?select=*&id=eq.${id}`);
  if (!leido.ok || !leido.datos.length) return res.status(404).json({ ok: false, error: 'no-existe' });
  const antes = leido.datos[0];

  const mensaje = texto(body.mensaje, 2000);
  const seguimiento = texto(body.seguimiento, 120);
  const cambiaEstado = body.estado !== antes.estado;
  const cambiaSeguimiento = (seguimiento || null) !== (antes.seguimiento || null);
  const avisar = body.avisar === true && (cambiaEstado || cambiaSeguimiento || !!mensaje);

  const historial = Array.isArray(antes.historial) ? antes.historial.slice() : [];
  if (cambiaEstado || (avisar && mensaje)) {
    historial.push({ estado: body.estado, fecha: new Date().toISOString(), por: email, mensaje, avisado: avisar ? null : false });
  }

  const cambios = { estado: body.estado, seguimiento, notas_internas: texto(body.notas_internas, 4000), historial };
  const guardado = await supabase(`/rest/v1/pedidos?id=eq.${id}`, { method: 'PATCH', body: cambios, prefer: 'return=representation' });
  if (!guardado.ok || !guardado.datos.length) {
    console.error('No se pudo guardar el pedido', id, guardado.status, guardado.datos);
    return res.status(502).json({ ok: false, error: 'guardar' });
  }
  let pedido = guardado.datos[0];

  // correo al cliente
  let aviso = 'no';
  if (avisar) {
    let r = null;
    try {
      const c = correoEstado(pedido, mensaje);
      r = await enviarCorreo({ to: [pedido.correo], reply_to: CORREO_TIENDA, subject: c.subject, html: c.html, text: c.text });
    } catch { r = null; }
    aviso = r && r.ok ? 'enviado' : (r && r.status === 403 ? 'dominio' : 'fallo');
    // apunta en el historial si el correo salió
    const h = pedido.historial.slice();
    const ultimo = h[h.length - 1];
    if (ultimo && ultimo.avisado === null) {
      ultimo.avisado = aviso === 'enviado';
      const otra = await supabase(`/rest/v1/pedidos?id=eq.${id}`, { method: 'PATCH', body: { historial: h }, prefer: 'return=representation' });
      if (otra.ok && otra.datos.length) pedido = otra.datos[0];
    }
  }

  return res.status(200).json({ ok: true, pedido, aviso });
}
