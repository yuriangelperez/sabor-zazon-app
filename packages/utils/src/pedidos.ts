import type { EstadoPedido, EstadoTransferencia, MetodoEntrega, MetodoPago, PagoEstado } from '@sabor/types';

// "#0042": así se muestra el número de orden en todas las apps.
export function numeroPedido(numero: number): string {
  return `#${String(numero).padStart(4, '0')}`;
}

export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  por_aceptar: 'Por aceptar',
  en_preparacion: 'En preparación',
  listo: 'Listo',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  rechazado: 'Rechazado',
};

export const ETIQUETA_ENTREGA: Record<MetodoEntrega, string> = {
  delivery: 'Delivery',
  retiro_local: 'Retiro en el local',
};

export const ETIQUETA_PAGO: Record<MetodoPago, string> = {
  tarjeta: 'Tarjeta (Mercado Pago)',
  billetera_virtual_checkout: 'Mercado Pago',
  billetera_virtual_alias: 'Transferencia',
  efectivo: 'Efectivo',
};

export const ETIQUETA_PAGO_ESTADO: Record<PagoEstado, string> = {
  no_aplica: '',
  pendiente: 'Falta pagar',
  aprobado: 'Pagado',
  rechazado: 'Pago rechazado',
  reembolsado: 'Reembolsado',
};

// Transferencia que el local todavía no confirmó. Si ya aceptó el pedido, da
// por bueno el pago.
export function faltaConfirmarTransferencia(
  estado: EstadoPedido,
  transferencia: EstadoTransferencia | null | undefined
): boolean {
  return estado === 'por_aceptar' && transferencia != null && transferencia !== 'confirmada';
}

// Lo que ve el cliente: mientras no pague, el pedido está "Falta pagar".
export function etiquetaSeguimiento(
  estado: EstadoPedido,
  pagoEstado: PagoEstado,
  transferencia?: EstadoTransferencia | null
): string {
  if (faltaConfirmarTransferencia(estado, transferencia)) {
    return transferencia === 'avisada' ? 'Revisando tu pago' : 'Falta transferir';
  }
  if ((pagoEstado === 'pendiente' || pagoEstado === 'rechazado') && estado === 'por_aceptar') {
    return ETIQUETA_PAGO_ESTADO[pagoEstado];
  }
  return ETIQUETA_ESTADO[estado];
}

// Si el cliente puede cancelar y cuánto se le devuelve. Son las mismas reglas
// que aplica la base (saborsazon.cancelar_pedido, 0017_cancelar_pedido.sql).
export function cancelacionPedido(p: {
  estado: EstadoPedido;
  pagoEstado: PagoEstado;
  metodoPago: MetodoPago;
  transferencia?: EstadoTransferencia | null;
  total: number;
}): { puede: boolean; devolver: number } {
  const pagado =
    p.pagoEstado === 'aprobado' ||
    (p.metodoPago === 'billetera_virtual_alias' &&
      (p.estado !== 'por_aceptar' || p.transferencia === 'avisada' || p.transferencia === 'confirmada'));
  // Sin pagar (efectivo), una vez aceptado decide el local.
  const puede =
    !faltaPagar(p.pagoEstado) && (p.estado === 'por_aceptar' || (pagado && (p.estado === 'en_preparacion' || p.estado === 'listo')));
  return { puede, devolver: !pagado ? 0 : p.estado === 'listo' ? Math.round(p.total * 0.7) : p.total };
}

export function faltaPagar(pagoEstado: PagoEstado): boolean {
  return pagoEstado === 'pendiente' || pagoEstado === 'rechazado';
}

// "hace 5 min", "hace 1 h 10 min": antigüedad de un pedido en el tablero.
export function tiempoTranscurrido(desdeIso: string, ahora: Date = new Date()): string {
  const minutos = Math.max(0, Math.floor((ahora.getTime() - new Date(desdeIso).getTime()) / 60_000));
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `hace ${horas} h ${resto} min` : `hace ${horas} h`;
}

export function horaCorta(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
