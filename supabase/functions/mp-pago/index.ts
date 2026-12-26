// POST { accion: 'crear' | 'verificar' | 'cancelar', id, codigo }
// - crear: arma el pago en Mercado Pago (Checkout Pro) y devuelve { url }
//   para mandar al cliente a pagar.
// - verificar: consulta en Mercado Pago si el pedido ya se pagó y devuelve
//   { pagoEstado }. Se usa al volver de Mercado Pago y con "Ya pagué".
// - cancelar: el cliente cancela un pedido que todavía no pagó. Antes se
//   confirma con Mercado Pago que no se haya pagado y se vence el link.
// El cliente se identifica con el id y el código de seguimiento del pedido.
// Deploy: npx supabase functions deploy mp-pago --no-verify-jwt

import { cors, db, ErrorMP, fechaMP, mp, respuesta, secreto, sincronizarPedido } from '../_shared/mercadopago.ts';

interface Pedido {
  id: string;
  numero: number;
  total: number;
  nombre_cliente: string;
  codigo_seguimiento: string;
  metodo_pago: string;
  pago_estado: string;
  estado: string;
  mp_preferencia_id: string | null;
}

// A dónde vuelve el cliente después de pagar: la página desde la que pidió, si
// es nuestra (el dominio o una vista previa de Vercel). Si no, APP_URL.
const PAGINAS = /^https:\/\/((www\.)?saborysazon\.xyz|saborysazon-[a-z0-9-]+-yuriperez15\.vercel\.app)$/;

function urlDeVuelta(req: Request): string {
  const origen = req.headers.get('origin') ?? '';
  if (PAGINAS.test(origen)) return origen;
  return (Deno.env.get('APP_URL') ?? 'https://saborysazon.xyz').replace(/\/$/, '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return respuesta({ error: 'Método no permitido.' }, 405);

  try {
    const { accion, id, codigo } = await req.json().catch(() => ({}));
    if (typeof id !== 'string' || typeof codigo !== 'string' || !id || !codigo) {
      return respuesta({ error: 'Pedido inválido.' }, 400);
    }

    const { data: pedido } = await db
      .from('pedidos')
      .select('id, numero, total, nombre_cliente, codigo_seguimiento, metodo_pago, pago_estado, estado, mp_preferencia_id')
      .eq('id', id)
      .eq('codigo_seguimiento', codigo)
      .maybeSingle<Pedido>();
    if (!pedido) return respuesta({ error: 'No encontramos este pedido.' }, 404);
    if (pedido.pago_estado === 'no_aplica') {
      return respuesta({ error: 'Este pedido no se paga con Mercado Pago.' }, 400);
    }

    if (accion === 'verificar') {
      if (pedido.pago_estado !== 'aprobado') await sincronizarPedido(pedido.id);
      const { data } = await db.from('pedidos').select('pago_estado').eq('id', pedido.id).single();
      return respuesta({ pagoEstado: data?.pago_estado ?? pedido.pago_estado });
    }

    if (accion === 'cancelar') {
      if (pedido.estado === 'cancelado') return respuesta({ estado: 'cancelado' });
      if (pedido.estado !== 'por_aceptar' || pedido.pago_estado === 'aprobado') {
        return respuesta({ error: 'Este pedido ya está pagado: para cancelarlo escribinos por WhatsApp.' }, 409);
      }
      // Por si pagó y el aviso de Mercado Pago todavía no llegó.
      await sincronizarPedido(pedido.id);
      const { data: actual } = await db.from('pedidos').select('pago_estado').eq('id', pedido.id).single();
      if (actual?.pago_estado === 'aprobado') {
        return respuesta({ error: 'Tu pago ya se aprobó, así que el pedido sigue en curso. Si querés cancelarlo, escribinos por WhatsApp.' }, 409);
      }
      // Vence el link para que no se pueda pagar un pedido cancelado.
      if (pedido.mp_preferencia_id) {
        await mp(`/checkout/preferences/${pedido.mp_preferencia_id}`, {
          method: 'PUT',
          body: JSON.stringify({ expires: true, expiration_date_to: fechaMP(new Date()) }),
        }).catch((err) => console.error('No se pudo vencer la preferencia', err));
      }
      const { error } = await db
        .from('pedidos')
        .update({ estado: 'cancelado' })
        .eq('id', pedido.id)
        .eq('estado', 'por_aceptar')
        .neq('pago_estado', 'aprobado');
      if (error) throw error;
      return respuesta({ estado: 'cancelado' });
    }

    if (accion !== 'crear') return respuesta({ error: 'Acción inválida.' }, 400);
    if (pedido.pago_estado === 'aprobado') return respuesta({ error: 'Este pedido ya está pagado.' }, 409);
    if (pedido.estado !== 'por_aceptar') return respuesta({ error: 'Este pedido fue cancelado.' }, 409);

    const appUrl = urlDeVuelta(req);
    const volver = `${appUrl}/pedido/${pedido.id}?c=${encodeURIComponent(pedido.codigo_seguimiento)}&mp=1`;
    const numero = `#${String(pedido.numero).padStart(4, '0')}`;
    const vence = new Date(Date.now() + 60 * 60 * 1000); // 1 hora para pagar

    const preferencia = await mp<{ id: string; init_point: string }>('/checkout/preferences', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        items: [
          {
            id: pedido.id,
            title: `Pedido ${numero} · Sabor y Sazón`,
            quantity: 1,
            currency_id: 'ARS',
            unit_price: pedido.total,
          },
        ],
        payer: { name: pedido.nombre_cliente },
        external_reference: pedido.id,
        back_urls: { success: volver, pending: volver, failure: volver },
        auto_return: 'approved',
        notification_url: `${secreto('SUPABASE_URL')}/functions/v1/mp-webhook`,
        statement_descriptor: 'SABORYSAZON',
        // Solo aprobado o rechazado al momento (sin pagos "en revisión"),
        // y sin medios en efectivo (Rapipago, Pago Fácil): es comida.
        binary_mode: true,
        payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
        expires: true,
        expiration_date_from: fechaMP(new Date()),
        expiration_date_to: fechaMP(vence),
      }),
    });

    await db.from('pedidos').update({ mp_preferencia_id: preferencia.id }).eq('id', pedido.id);
    return respuesta({ url: preferencia.init_point });
  } catch (err) {
    console.error(err);
    const mensaje = err instanceof ErrorMP ? err.message : 'No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos.';
    return respuesta({ error: mensaje }, 502);
  }
});
