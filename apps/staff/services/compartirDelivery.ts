import { Linking, Platform, Share } from 'react-native';
import type { Pedido } from '@sabor/types';
import { direccionExactaPedido, urlGoogleMaps } from '@sabor/ui';
import { enlaceWhatsApp } from '@sabor/utils';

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

// "Pedido listo": abre WhatsApp con el mensaje armado; quien lo toca solo tiene que enviarlo.
const urlWhatsapp = (mensaje: string, numero?: string) =>
  `https://wa.me/${numero ?? ''}?text=${encodeURIComponent(mensaje)}`;

export function mensajeClienteListo(pedido: Pedido) {
  const detalle =
    pedido.metodoEntrega === 'delivery' ? 'Sale en camino a tu dirección.' : 'Ya podés pasar a retirarlo por el local.';
  return `¡Hola ${pedido.nombreCliente}! Tu pedido de Sabor y Sazón está listo 🎉 ${detalle}`;
}

export const avisarClienteListo = (pedido: Pedido) =>
  Linking.openURL(enlaceWhatsApp(pedido.celularCliente, mensajeClienteListo(pedido)));

/** Avisa al repartidor (con su número guardado, o eligiendo el contacto si no hay). */
export const avisarDeliveryListo = (pedido: Pedido, numeroRepartidor?: string) =>
  Linking.openURL(urlWhatsapp(`${mensajeDelivery(pedido)}\n\n✅ El pedido está listo para retirar.`, numeroRepartidor || undefined));
