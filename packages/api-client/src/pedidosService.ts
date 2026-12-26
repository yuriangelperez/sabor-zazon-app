import type { EstadoPedido, EstadoTransferencia, NuevoPedido, Pedido, PedidoCreado } from '@sabor/types';
import { ESTADOS_ACTIVOS, PAGOS_VISIBLES } from '@sabor/types';

import { pedidoDesdeRow, type PedidoRow } from './mapeos';
import { asegurarConfiguracion, ESQUEMA, supabase, supabaseConfigurado } from './supabaseClient';

// Con * el tablero sigue andando aunque todavía no se haya corrido la última
// migración (pedir por nombre una columna que falta da error).
const COLUMNAS_PEDIDO = `
  *,
  items_pedido ( id, producto_id, nombre, cantidad, precio_unitario, opciones, acompanamientos )
`;

// ---------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------

// RF-06: crea el pedido. La base de datos recalcula precios y valida todo.
export async function crearPedido(pedido: NuevoPedido): Promise<PedidoCreado> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('crear_pedido', { p: { ...pedido, limitarStock: true } });
  if (error) throw error;
  return data as PedidoCreado;
}

export interface SeguimientoPedido {
  id: string;
  numero: number;
  estado: EstadoPedido;
  metodoEntrega: Pedido['metodoEntrega'];
  metodoPago: Pedido['metodoPago'];
  pagoEstado: Pedido['pagoEstado'];
  transferencia?: EstadoTransferencia | null;
  direccionEntrega: string | null;
  subtotal: number;
  costoEnvio: number;
  descuento?: number; // desde la migración 0009
  propina?: number;
  recargo: number;
  total: number;
  canceladoPorCliente?: boolean; // desde la migración 0017
  devolver?: number;
  creadoEn: string;
  items: { nombre: string; cantidad: number; precioUnitario: number; opciones: Pedido['items'][number]['opciones'] }[];
}

// RF-07: estado del pedido para el cliente (con el código que recibió).
export async function verPedido(id: string, codigo: string): Promise<SeguimientoPedido | null> {
  asegurarConfiguracion();
  const { data, error } = await supabase.rpc('ver_pedido', { p_id: id, p_codigo: codigo });
  if (error) throw error;
  if (!data) return null;
  const seguimiento = data as SeguimientoPedido;
  return { ...seguimiento, pagoEstado: seguimiento.pagoEstado ?? 'no_aplica' };
}

// "Ya transferí": avisa al local para que revise su cuenta.
export async function avisarTransferencia(id: string, codigo: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('avisar_transferencia', { p_id: id, p_codigo: codigo });
  if (error) throw error;
}

// El cliente cancela su pedido. `estado` es el que estaba viendo: si cambió, falla.
export async function cancelarPedido(id: string, codigo: string, estado: EstadoPedido): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.rpc('cancelar_pedido', { p_id: id, p_codigo: codigo, p_estado: estado });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Recepción (requiere sesión de staff)
// ---------------------------------------------------------------------------

// RF-09: pedidos en curso (por aceptar, en preparación, listos). Los que
// esperan el pago de Mercado Pago no se muestran hasta que se aprueba.
export async function getPedidosActivos(): Promise<Pedido[]> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('pedidos')
    .select(COLUMNAS_PEDIDO)
    .in('estado', ESTADOS_ACTIVOS)
    .in('pago_estado', PAGOS_VISIBLES)
    .order('creado_en', { ascending: true });
  if (error) throw error;
  return (data as PedidoRow[]).map(pedidoDesdeRow);
}

// Los que canceló el cliente y el local todavía no vio.
export async function getCancelaciones(): Promise<Pedido[]> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('pedidos')
    .select(COLUMNAS_PEDIDO)
    .eq('estado', 'cancelado')
    .eq('cancelado_por_cliente', true)
    .is('cancelacion_vista_en', null)
    .order('cancelado_en', { ascending: true });
  if (error) throw error;
  return (data as PedidoRow[]).map(pedidoDesdeRow);
}

export async function marcarCancelacionVista(id: string): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('pedidos').update({ cancelacion_vista_en: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

// Resumen de pedidos: todos los estados desde una fecha (ej. hoy a las 00:00).
export async function getPedidosDesde(desde: Date): Promise<Pedido[]> {
  asegurarConfiguracion();
  const { data, error } = await supabase
    .from('pedidos')
    .select(COLUMNAS_PEDIDO)
    .gte('creado_en', desde.toISOString())
    .in('pago_estado', PAGOS_VISIBLES)
    .order('creado_en', { ascending: false });
  if (error) throw error;
  return (data as PedidoRow[]).map(pedidoDesdeRow);
}

// Tope explícito de filas para las consultas por rango del resumen. Alto para
// no cortar el uso normal (un mes cargado entra holgado), pero acota la
// consulta y permite detectar truncado: si la respuesta llega a este número,
// el resumen avisa que el período puede estar incompleto y las métricas
// podrían subcontar. Así no dependemos de un tope invisible del servidor.
export const LIMITE_PEDIDOS_RANGO = 5000;
const PAGINA_PEDIDOS = 1000;

// Resumen de pedidos: todos los estados entre dos fechas (el límite superior
// es exclusivo). Para los filtros por día/semana/mes/rango del resumen de
// ventas, que acota la consulta en el servidor en vez de traer todo el
// historial y filtrarlo en la app.
export async function getPedidosEntre(desde: Date, hasta: Date): Promise<Pedido[]> {
  asegurarConfiguracion();
  // Supabase devuelve como mucho 1000 filas por consulta: se piden de a páginas.
  const filas: PedidoRow[] = [];
  while (filas.length < LIMITE_PEDIDOS_RANGO) {
    const { data, error } = await supabase
      .from('pedidos')
      .select(COLUMNAS_PEDIDO)
      .gte('creado_en', desde.toISOString())
      .lt('creado_en', hasta.toISOString())
      .in('pago_estado', PAGOS_VISIBLES)
      .order('creado_en', { ascending: false })
      .order('id')
      .range(filas.length, filas.length + PAGINA_PEDIDOS - 1);
    if (error) throw error;
    filas.push(...(data as PedidoRow[]));
    if (data.length < PAGINA_PEDIDOS) break;
  }
  return filas.map(pedidoDesdeRow);
}

// RF-11: aceptar, marcar listo, entregado/retirado, rechazar. Solo si sigue en
// curso: así no revive un pedido que el cliente acaba de cancelar.
export async function cambiarEstadoPedido(id: string, estado: EstadoPedido): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('pedidos').update({ estado }).eq('id', id).in('estado', ESTADOS_ACTIVOS);
  if (error) throw error;
}

// El local revisó su cuenta: llegó la transferencia o todavía no.
export async function responderTransferencia(id: string, transferencia: 'confirmada' | 'no_llego'): Promise<void> {
  asegurarConfiguracion();
  const { error } = await supabase.from('pedidos').update({ transferencia }).eq('id', id);
  if (error) throw error;
}

// 'pagado': se aprobó el pago de un pedido que todavía no se aceptó; para
// recepción es un pedido nuevo (si no lo tenía ya en pantalla).
export interface EventoPedido {
  tipo: 'nuevo' | 'pagado' | 'actualizado';
  numero: number;
}

type FilaEvento = { numero: number; estado: EstadoPedido; pago_estado?: Pedido['pagoEstado'] };

// RNF-02: escucha los pedidos en tiempo real (WebSocket de Supabase).
export function suscribirPedidos(onEvento: (evento: EventoPedido) => void): () => void {
  if (!supabaseConfigurado) return () => {};
  const canal = supabase
    .channel(`pedidos-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: ESQUEMA, table: 'pedidos' }, (payload) => {
      const fila = payload.new as FilaEvento;
      const visible = PAGOS_VISIBLES.includes(fila.pago_estado ?? 'no_aplica');
      onEvento({ tipo: visible ? 'nuevo' : 'actualizado', numero: fila.numero });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: ESQUEMA, table: 'pedidos' }, (payload) => {
      const fila = payload.new as FilaEvento;
      const pagado = fila.pago_estado === 'aprobado' && fila.estado === 'por_aceptar';
      onEvento({ tipo: pagado ? 'pagado' : 'actualizado', numero: fila.numero });
    })
    .subscribe();
  return () => {
    void supabase.removeChannel(canal);
  };
}
