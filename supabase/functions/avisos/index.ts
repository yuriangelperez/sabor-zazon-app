// Avisos a los clientes con la app instalada (Web Push).
//
//   { "clave": true }   → clave pública que necesita el navegador para suscribirse
//   { "enviar": true }  → manda los avisos pendientes (la llama la base, 0010)
//
// No recibe textos ni destinatarios: solo despacha lo que ya anotó la base, por
// eso puede ser pública. Las claves se crean solas la primera vez.
//
// Desplegar: npx supabase functions deploy avisos --no-verify-jwt

import webpush from 'npm:web-push@3.6.7';

import { cors, db, respuesta } from '../_shared/comun.ts';

const POR_TANDA = 200;
const VENCE_S = 6 * 60 * 60; // si el celular está apagado más de eso, no llega

interface Pendiente {
  aviso_id: number;
  tipo: string;
  titulo: string;
  texto: string;
  enlace: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface Claves {
  publicKey: string;
  privateKey: string;
}

async function leerClaves(): Promise<Claves | null> {
  const { data, error } = await db.from('interno').select('valor').eq('clave', 'vapid').maybeSingle();
  if (error) throw error;
  return data ? (JSON.parse(data.valor) as Claves) : null;
}

async function claves(): Promise<Claves> {
  const guardadas = await leerClaves();
  if (guardadas) return guardadas;
  // Si dos llamadas llegan juntas gana la primera, y las dos leen la misma.
  const { error } = await db.from('interno').upsert(
    [
      { clave: 'vapid', valor: JSON.stringify(webpush.generateVAPIDKeys()) },
      { clave: 'url', valor: Deno.env.get('SUPABASE_URL')! },
    ],
    { onConflict: 'clave', ignoreDuplicates: true }
  );
  if (error) throw error;
  return (await leerClaves())!;
}

async function mandar(p: Pendiente, vapid: Claves): Promise<void> {
  const { endpoint, headers, body, method } = webpush.generateRequestDetails(
    { endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } },
    JSON.stringify({ titulo: p.titulo, texto: p.texto, enlace: p.enlace, tipo: p.tipo }),
    {
      vapidDetails: {
        subject: Deno.env.get('APP_URL') ?? 'https://saborysazon.xyz',
        publicKey: vapid.publicKey,
        privateKey: vapid.privateKey,
      },
      TTL: VENCE_S,
      urgency: p.tipo === 'pedido' ? 'high' : 'normal',
    }
  );
  const r = await fetch(endpoint, { method, headers: headers as Record<string, string>, body });
  await r.body?.cancel();
  // El cliente desinstaló la app o apagó los avisos.
  if (r.status === 404 || r.status === 410) {
    await db.from('suscripciones_push').delete().eq('endpoint', p.endpoint);
  } else if (!r.ok) {
    console.error(`Aviso ${p.aviso_id}: ${new URL(endpoint).hostname} respondió ${r.status}`);
  }
}

async function enviarPendientes(): Promise<number> {
  const vapid = await claves();
  let enviados = 0;
  for (;;) {
    const { data, error } = await db.rpc('tomar_avisos', { p_cantidad: POR_TANDA });
    if (error) throw error;
    const pendientes = (data ?? []) as Pendiente[];
    if (pendientes.length === 0) return enviados;
    const resultados = await Promise.allSettled(pendientes.map((p) => mandar(p, vapid)));
    resultados.forEach((r, i) => {
      if (r.status === 'rejected') console.error(`Aviso ${pendientes[i].aviso_id}:`, r.reason);
    });
    enviados += pendientes.length;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const cuerpo = (await req.json().catch(() => ({}))) as { clave?: boolean; enviar?: boolean };
    if (cuerpo.clave) return respuesta({ clave: (await claves()).publicKey });
    if (cuerpo.enviar) return respuesta({ enviados: await enviarPendientes() });
    return respuesta({ error: 'Pedido inválido.' }, 400);
  } catch (error) {
    console.error(error);
    return respuesta({ error: 'No se pudieron procesar los avisos.' }, 500);
  }
});
