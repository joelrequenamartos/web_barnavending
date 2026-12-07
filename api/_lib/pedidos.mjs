// Lo que comparten las funciones de pedidos (api/pedido.mjs, api/admin-pedido.mjs, api/seguimiento.mjs).
// Va en api/_lib: lo que empieza por «_» no se publica como ruta, y fuera de api/ se serviría como archivo.
//
// Variables de entorno:
//   SUPABASE_SECRET_KEY  clave secreta de Supabase (guardar y leer pedidos)
//   RESEND_API_KEY       clave de Resend (correos)
//   CONTACT_FROM         remitente de los correos; para escribir a los clientes tiene que ser de un dominio
//                        verificado en Resend (p. ej. «TCG Barna Vending <pedidos@tcgbarnavending.es>»)
//   CONTACT_TO           correo de la tienda (por defecto tcgbarnavending@gmail.com)
import { createHmac, timingSafeEqual } from 'node:crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fyocrikoyetibdivzolw.supabase.co';
export const WEB = process.env.SITE_URL || 'https://tcgbarnavending.es';
export const CORREO_TIENDA = process.env.CONTACT_TO || 'tcgbarnavending@gmail.com';
export const GOLD = '#D9A441';

// Estados del pedido, en orden. «cliente» es lo que lee el cliente en el correo y en /pedido.
// (Si cambias los ids, cámbialos también en supabase-pedidos.sql y en js/admin.js.)
export const ESTADOS = {
  'nuevo':          { nombre: 'Recibido',              cliente: 'Hemos recibido tu pedido. Comprobamos que tenemos todo y te escribimos con el total y los datos para el pago.' },
  'pendiente-pago': { nombre: 'Pendiente de pago',     cliente: 'Tu pedido está confirmado y listo para pagar (Bizum o transferencia). En cuanto recibamos el pago, lo preparamos.' },
  'pagado':         { nombre: 'Pago recibido',         cliente: '¡Hemos recibido tu pago, gracias! Ahora preparamos tu pedido.' },
  'preparando':     { nombre: 'Preparando',            cliente: 'Estamos preparando tu pedido para enviarlo.' },
  'enviado':        { nombre: 'Enviado',               cliente: '¡Tu pedido ya está en camino!' },
  'en-reparto':     { nombre: 'En reparto',            cliente: 'Tu pedido ha salido a reparto: llegará muy pronto.' },
  'entregado':      { nombre: 'Entregado',             cliente: 'Tu pedido figura como entregado. ¡Que disfrutes abriendo los sobres! Si algo no está bien, responde a este correo.' },
  'incidencia':     { nombre: 'Incidencia en el envío', cliente: 'Ha habido una incidencia con el envío de tu pedido. Ya estamos en ello y te contamos en cuanto sepamos más.' },
  'cancelado':      { nombre: 'Cancelado',             cliente: 'Tu pedido se ha cancelado. Si no lo esperabas, responde a este correo y lo miramos.' },
  'reembolsado':    { nombre: 'Reembolsado',           cliente: 'Te hemos devuelto el importe de tu pedido. Puede tardar unos días en verse en tu cuenta.' }
};

export const esc = (s) =>
  String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const euros = (cent) => ((Number(cent) || 0) / 100).toFixed(2).replace('.', ',') + ' €';

// ── Supabase (REST con la clave secreta: se salta las reglas, solo en el servidor) ──
export function claveSupabase() { return process.env.SUPABASE_SECRET_KEY || ''; }

export async function supabase(ruta, { method = 'GET', body, prefer, token } = {}) {
  const clave = claveSupabase();
  const h = { apikey: clave, 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;            // sesión de un usuario (para /auth/v1/user)
  else if (clave.startsWith('eyJ')) h.Authorization = `Bearer ${clave}`; // clave antigua (service_role)
  if (prefer) h.Prefer = prefer;
  const r = await fetch(`${SUPABASE_URL}${ruta}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { ok: r.ok, status: r.status, datos };
}

// ── enlace para que el cliente vea su pedido sin escribir nada: /pedido?n=BV-…&t=firma ──
function claveEnlace() { return process.env.SEGUIMIENTO_SECRET || claveSupabase(); }
export function firmaPedido(numero) {
  return createHmac('sha256', claveEnlace()).update(`seguimiento:${numero}`).digest('base64url').slice(0, 22);
}
export function firmaValida(numero, firma) {
  const a = Buffer.from(firmaPedido(numero)), b = Buffer.from(String(firma || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}
export function enlacePedido(numero) {
  return `${WEB}/pedido?n=${encodeURIComponent(numero)}&t=${firmaPedido(numero)}`;
}

// lo que puede ver el cliente de su pedido (sin dirección completa, teléfono ni notas internas)
export function vistaCliente(p) {
  return {
    numero: p.numero,
    creado: p.creado,
    estado: p.estado,
    estadoNombre: (ESTADOS[p.estado] || {}).nombre || p.estado,
    mensajeEstado: (ESTADOS[p.estado] || {}).cliente || '',
    historial: (p.historial || []).map((h) => ({ estado: h.estado, nombre: (ESTADOS[h.estado] || {}).nombre || h.estado, fecha: h.fecha, mensaje: h.mensaje || null })),
    nombre: String(p.nombre || '').split(' ')[0],
    ciudad: p.ciudad,
    lineas: (p.lineas || []).map((l) => ({ nombre: l.nombre, cantidad: l.cantidad, total: l.total })),
    subtotal: p.subtotal, descuento: p.descuento, envio: p.envio, total: p.total,
    seguimiento: p.seguimiento || null
  };
}

// ── correos ──
export async function enviarCorreo(datos) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.CONTACT_FROM || 'TCG Barna Vending <onboarding@resend.dev>', ...datos })
  });
  if (!r.ok) console.warn('Resend no envió el correo', r.status, await r.text().catch(() => ''));
  return r;
}

// botón dorado para los correos
export const botonCorreo = (url, texto) =>
  `<p style="margin:22px 0;"><a href="${esc(url)}" style="display:inline-block;background:${GOLD};color:#1a0e00;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;">${esc(texto)}</a></p>`;

// correo al cliente cuando cambia el estado de su pedido
export function correoEstado(p, mensaje) {
  const e = ESTADOS[p.estado] || { nombre: p.estado, cliente: '' };
  const enlace = enlacePedido(p.numero);
  const nombre = String(p.nombre || '').split(' ')[0];
  const seguimiento = p.seguimiento && ['enviado', 'en-reparto', 'incidencia', 'entregado'].includes(p.estado);
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#222;max-width:560px;">
  <p>¡Hola, ${esc(nombre)}!</p>
  <p style="margin:18px 0 6px;color:#777;font-size:14px;">Tu pedido <strong>${esc(p.numero)}</strong></p>
  <p style="margin:0 0 14px;font-size:22px;font-weight:bold;color:#1a0e00;"><span style="border-bottom:3px solid ${GOLD};">${esc(e.nombre)}</span></p>
  <p>${esc(e.cliente)}</p>
  ${mensaje ? `<div style="white-space:pre-wrap;background:#faf5ea;border-left:3px solid ${GOLD};padding:12px 14px;margin:16px 0;">${esc(mensaje)}</div>` : ''}
  ${seguimiento ? `<p>Número de seguimiento: <strong>${esc(p.seguimiento)}</strong></p>` : ''}
  ${botonCorreo(enlace, 'Ver mi pedido')}
  <p style="color:#555;">Si tienes cualquier duda, responde a este correo.</p>
  <p>TCG Barna Vending</p>
</div>`;
  const text = `¡Hola, ${nombre}!\n\nTu pedido ${p.numero}: ${e.nombre.toUpperCase()}\n\n${e.cliente}\n` +
    (mensaje ? `\n${mensaje}\n` : '') +
    (seguimiento ? `\nNúmero de seguimiento: ${p.seguimiento}\n` : '') +
    `\nVer tu pedido: ${enlace}\n\nSi tienes cualquier duda, responde a este correo.\n\nTCG Barna Vending`;
  return { subject: `Tu pedido ${p.numero}: ${e.nombre}`, html, text };
}
