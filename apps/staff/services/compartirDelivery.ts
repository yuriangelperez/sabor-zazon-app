import { Linking, Platform, Share } from 'react-native';
import type { Pedido } from '@sabor/types';
import { direccionExactaPedido, urlGoogleMaps } from '@sabor/ui';
import { enlaceWhatsApp, faltaConfirmarTransferencia, formatPrice, numeroPedido, textoEmpanadas } from '@sabor/utils';

import { CONTEXTO_MAPA } from '../constants/mapa';

/**
 * Lo que se busca en Google Maps: calle + altura + localidad, sin paréntesis ni
 * indicaciones (ver direccionExactaPedido). Siempre por el nombre que escribió el
 * cliente, aunque haya marcado un pin: el mapa puede llamar distinto a esa calle.
 */
export function consultaMapaPedido(pedido: Pedido) {
  return direccionExactaPedido(pedido, CONTEXTO_MAPA);
}

/** Texto para el repartidor: cliente, celular, dirección escrita, link de Google Maps y observaciones. */
export function mensajeDelivery(pedido: Pedido) {
  const direccion = (pedido.direccionEntrega ?? '').trim();
  const lineas = [
    '🛵 Entrega Sabor y Sazón',
    `Nombre: ${pedido.nombreCliente}`,
    `Celular: ${pedido.celularCliente}`,
    `Dirección: ${direccion}`,
    `Mapa: ${urlGoogleMaps(consultaMapaPedido(pedido))}`,
  ];
  lineas.push(pedido.metodoPago === 'efectivo' ? `Cobrar: ${formatPrice(pedido.total)} en efectivo` : 'Ya está pagado');
  if (pedido.observaciones?.trim()) {
    lineas.push(`Observaciones: ${pedido.observaciones.trim()}`);
  }
  return lineas.join('\n');
}

/** Abre el menú de compartir del celular (WhatsApp, etc.); en web sin soporte, WhatsApp Web. */
export async function compartirConDelivery(pedido: Pedido) {
  const message = mensajeDelivery(pedido);
  try {
    await Share.share({ message });
  } catch {
    if (Platform.OS === 'web') {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
    }
  }
}

// Abre WhatsApp con el mensaje armado; quien lo toca solo tiene que enviarlo.
const urlWhatsapp = (mensaje: string, numero?: string) =>
  `https://wa.me/${numero ?? ''}?text=${encodeURIComponent(mensaje)}`;

// La página de pedidos (el panel está en panel.saborysazon.xyz).
const SITIO = 'https://saborysazon.xyz';

/** El mensaje para el cliente según cómo va el pedido. */
export function mensajeCliente(pedido: Pedido) {
  const numero = numeroPedido(pedido.numero);
  const saludo = `¡Hola ${pedido.nombreCliente}!`;
  if (pedido.estado === 'cancelado') {
    return `${saludo} Vimos que cancelaste tu pedido ${numero}.${pedido.devolver ? ` Te vamos a devolver ${formatPrice(pedido.devolver)}.` : ''}`;
  }
  if (faltaConfirmarTransferencia(pedido.estado, pedido.transferencia)) {
    return `${saludo} Todavía no nos llegó tu transferencia de ${formatPrice(pedido.total)} por el pedido ${numero}. ¿Nos mandás el comprobante?`;
  }
  if (pedido.estado === 'por_aceptar') return `${saludo} Recibimos tu pedido ${numero}. En un ratito te lo confirmamos.`;
  if (pedido.estado === 'en_preparacion') return `${saludo} Ya estamos preparando tu pedido ${numero}.`;
  const detalle =
    pedido.metodoEntrega === 'delivery' ? 'Sale en camino a tu dirección.' : 'Ya podés pasar a retirarlo por el local.';
  const empanadas = textoEmpanadas(pedido.items, SITIO);
  return `${saludo} Tu pedido de Sabor y Sazón está listo 🎉 ${detalle}${empanadas ? `\n\n${empanadas}` : ''}`;
}

export const avisarCliente = (pedido: Pedido) =>
  Linking.openURL(enlaceWhatsApp(pedido.celularCliente, mensajeCliente(pedido)));

/** Avisa al repartidor (con su número guardado, o eligiendo el contacto si no hay). */
export const avisarDelivery = (pedido: Pedido, numeroRepartidor?: string) =>
  Linking.openURL(
    urlWhatsapp(
      `${mensajeDelivery(pedido)}\n\n${pedido.estado === 'listo' ? '✅ El pedido está listo para retirar.' : '⏳ Sale en un rato.'}`,
      numeroRepartidor || undefined
    )
  );
