import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ESTADOS_ACTIVOS, type EstadoPedido, type ItemPedido, type Pedido } from '@sabor/types';
import { acentoAlpha, Button, calleConAltura, colors, direccionExactaPedido, spacing, Text, ubicacionConAltura, VerEnMapa } from '@sabor/ui';
import {
  enlaceWhatsApp,
  faltaConfirmarTransferencia,
  ETIQUETA_PAGO,
  ETIQUETA_PAGO_ESTADO,
  formatPrice,
  horaCorta,
  ingredientesDelUso,
  textoUso,
  tiempoTranscurrido,
  usoDelPedido,
} from '@sabor/utils';

import { LINEA, MAL } from '../constants/panel';
import { avisarCliente, avisarDelivery, compartirConDelivery, consultaMapaPedido } from '../services/compartirDelivery';
import { useRepartidorStore } from '../stores/useRepartidorStore';
import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';
import { useRellenosStore } from '../stores/useRellenosStore';
import { BotonNeutro, Enlace, piezas } from './piezas';

// Minutos sin aceptar a partir de los cuales la tarjeta se marca en rojo.
const DEMORA_ALERTA_MIN = 5;

interface Accion {
  label: string;
  estado: EstadoPedido;
}

// RF-11: la acción principal de cada estado.
function accionPrincipal(pedido: Pedido): Accion | null {
  switch (pedido.estado) {
    case 'por_aceptar':
      return { label: 'Aceptar', estado: 'en_preparacion' };
    case 'en_preparacion':
      return { label: 'Marcar listo', estado: 'listo' };
    case 'listo':
      return {
        label: pedido.metodoEntrega === 'retiro_local' ? 'Pedido retirado' : 'Pedido entregado',
        estado: 'entregado',
      };
    default:
      return null;
  }
}

// RF-10: comanda. Resumida (nº, hora, cantidad de productos, total) y
// desglosada (productos, opciones, observaciones, cliente, pago).
export function TarjetaPedido({ pedido }: { pedido: Pedido }) {
  const cambiarEstado = usePedidosEnVivoStore((s) => s.cambiarEstado);
  const responderTransferencia = usePedidosEnVivoStore((s) => s.responderTransferencia);
  const [abierta, setAbierta] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const numeroRepartidor = useRepartidorStore((s) => s.whatsapp);
  // "Listo" y "entregado" avisan al cliente y no se deshacen: se confirman.
  const [confirmarAccion, setConfirmarAccion] = useState(false);

  // Si el estado cambia en vivo (realtime) mientras hay una confirmación en
  // curso, se cancela: evita avanzar al estado siguiente sin querer
  // (ej. el pedido pasó a "listo" en otro dispositivo mientras el staff
  // confirmaba "listo", y al confirmar saltaría a "entregado").
  useEffect(() => {
    setConfirmarAccion(false);
  }, [pedido.estado]);

  const minutos = (Date.now() - new Date(pedido.creadoEn).getTime()) / 60_000;
  const demorado = pedido.estado === 'por_aceptar' && minutos >= DEMORA_ALERTA_MIN;
  const accion = accionPrincipal(pedido);
  const { rellenos, rendimientos } = useRellenosStore();
  const consumo = usoDelPedido(pedido.items, rellenos, rendimientos);
  // Lo que se descuenta de los rellenos al aceptarlo, y lo que necesita la cocina.
  const uso = pedido.estado === 'por_aceptar' ? textoUso(consumo, rellenos) : '';
  const ingredientes = pedido.estado === 'en_preparacion' ? ingredientesDelUso(consumo, rellenos) : [];
  // Está sonando por este pedido: se puede callar sin aceptarlo.
  const sonando = usePedidosEnVivoStore((s) => s.ultimoNuevo === pedido.numero) && pedido.estado === 'por_aceptar';
  const silenciar = usePedidosEnVivoStore((s) => s.descartarAviso);
  const enCurso = ESTADOS_ACTIVOS.includes(pedido.estado);
  // Con transferencia, primero se confirma el pago y después se acepta.
  const sinTransferir = faltaConfirmarTransferencia(pedido.estado, pedido.transferencia);
  const esDelivery = pedido.metodoEntrega === 'delivery';
  // Lo que el cliente escribió en "piso, depto, lote o timbre" (va después de " — ").
  const indicaciones = (pedido.direccionEntrega ?? '').split(' — ').slice(1).join(' — ').trim();
  // Las coordenadas guardadas sirven si marcó el pin o si el buscador encontró la
  // casa (con altura). Si solo encontró la calle (un punto en el medio) y tenemos
  // la altura, el mapa busca la dirección limpia en vez de usar ese punto.
  const coordenadasGuardadas = pedido.entregaUbicacion
    ? { latitud: pedido.entregaUbicacion.lat, longitud: pedido.entregaUbicacion.lng }
    : null;
  const coordenadasConfiables =
    coordenadasGuardadas != null &&
    (pedido.ubicacionMarcada || ubicacionConAltura(pedido.direccionMapa) || !calleConAltura(direccionExactaPedido(pedido)));
  const seConfirma = accion?.estado === 'listo' || accion?.estado === 'entregado';
  const pagado = pedido.pagoEstado === 'aprobado' || pedido.transferencia === 'confirmada';
  const textoPago = `${ETIQUETA_PAGO[pedido.metodoPago]}${
    pagado ? ', pagado' : pedido.pagoEstado === 'no_aplica' ? '' : `, ${ETIQUETA_PAGO_ESTADO[pedido.pagoEstado].toLowerCase()}`
  }`;

  // Expandir/colapsar: al colapsar se cancela la confirmación en curso para
  // que no quede estado obsoleto al volver a abrir la tarjeta.
  const alternarAbierta = () => {
    if (abierta) setConfirmarAccion(false);
    setAbierta((a) => !a);
  };

  return (
    <View style={[piezas.tarjeta, styles.tarjeta, demorado && { borderColor: colors.danger }]}>
      <View style={styles.fila}>
        <Text style={styles.numero}>#{pedido.numero}</Text>
        <View style={styles.entrega}>
          <Text style={styles.entregaTexto}>{esDelivery ? 'Delivery' : 'Retiro'}</Text>
        </View>
        <Text style={[styles.meta, styles.derecha, demorado && styles.metaDemorada]}>{tiempoTranscurrido(pedido.creadoEn)}</Text>
      </View>
      <View style={[styles.fila, { marginTop: -5 }]}>
        <Text style={[piezas.texto, { flex: 1 }]} numberOfLines={1}>
          {pedido.nombreCliente}
        </Text>
        <Text style={styles.meta}>{pedido.clienteId ? 'Tiene la app' : 'Sin la app'}</Text>
      </View>
      {esDelivery ? (
        <View style={styles.direccionFila}>
          <Ionicons name="location-outline" size={17} color={colors.textSecondary} />
          <Text style={[styles.meta, { flex: 1 }]}>
            {pedido.ubicacionMarcada ? (pedido.direccionEntrega ?? '').split(' — ')[0] : direccionExactaPedido(pedido)}
            {indicaciones ? `. ${indicaciones}` : ''}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: 4 }}>
        {pedido.items.map((item) => (
          <LineaItem key={item.id} item={item} />
        ))}
      </View>

      {ingredientes.length ? (
        <View style={styles.ingredientes}>
          <Text style={styles.ingredientesTitulo}>Para prepararlo</Text>
          {ingredientes.map((i) => (
            <View key={i.id} style={styles.fila}>
              <Text style={[piezas.texto, { flex: 1 }]}>{i.nombre}</Text>
              <Text style={piezas.fuerte}>{i.cantidad}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {pedido.canceladoPorCliente ? (
        <Text style={styles.meta}>
          Lo canceló el cliente{pedido.devolver ? `. A devolver: ${formatPrice(pedido.devolver)}` : ''}.
        </Text>
      ) : null}

      {pedido.observaciones ? (
        <View style={styles.observaciones}>
          <Ionicons name="alert-circle" size={18} color={colors.acento} />
          <Text style={styles.observacionesTexto}>{pedido.observaciones}</Text>
        </View>
      ) : null}

      <View style={styles.pago}>
        <Text style={[piezas.ayuda, { flex: 1 }]}>{textoPago}</Text>
        <Text style={styles.total}>{formatPrice(pedido.total)}</Text>
      </View>

      {abierta ? (
        <View style={styles.detalle}>
          <View style={styles.fila}>
            <Text style={[styles.meta, { flex: 1 }]}>Entró a las {horaCorta(pedido.creadoEn)}</Text>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(enlaceWhatsApp(pedido.celularCliente))} hitSlop={8}>
              <Text style={styles.enlace}>{pedido.celularCliente}</Text>
            </Pressable>
          </View>
          {esDelivery ? (
            <View style={{ gap: 4 }}>
              {pedido.distanciaEnvioKm != null ? (
                <Text style={styles.meta}>A {String(pedido.distanciaEnvioKm).replace('.', ',')} km del local</Text>
              ) : null}
              {/* Dónde quedó el punto: si el cliente movió el pin, puede ser otra calle. */}
              {pedido.direccionMapa ? (
                <Text style={[styles.meta, pedido.ubicacionMarcada && { color: colors.acento }]}>
                  {pedido.ubicacionMarcada ? 'Marcó en el mapa: ' : 'En el mapa: '}
                  {pedido.direccionMapa.replace(' (marcado en el mapa)', '')}
                </Text>
              ) : null}
              <VerEnMapa
                direccion={consultaMapaPedido(pedido)}
                coordenadas={coordenadasConfiables ? coordenadasGuardadas : null}
                coordenadasRespaldo={coordenadasGuardadas}
                direccionGoogle={consultaMapaPedido(pedido)}
              />
              <View style={{ alignItems: 'flex-start', paddingVertical: 6 }}>
                <Enlace icono="share-social-outline" texto="Compartir con otro delivery" onPress={() => void compartirConDelivery(pedido)} />
              </View>
            </View>
          ) : null}

          <View style={styles.totales}>
            <LineaTotal etiqueta="Subtotal" valor={formatPrice(pedido.subtotal)} />
            {pedido.costoEnvio > 0 ? <LineaTotal etiqueta="Envío" valor={formatPrice(pedido.costoEnvio)} /> : null}
            {pedido.descuento > 0 ? <LineaTotal etiqueta="Cupón de sellos" valor={`−${formatPrice(pedido.descuento)}`} /> : null}
            {pedido.propina > 0 ? <LineaTotal etiqueta="Propina" valor={formatPrice(pedido.propina)} /> : null}
            {pedido.recargo > 0 ? <LineaTotal etiqueta="Recargo Mercado Pago" valor={formatPrice(pedido.recargo)} /> : null}
          </View>

          {pedido.estado === 'por_aceptar' ? (
            confirmarRechazo ? (
              <View style={styles.confirmar}>
                <Text style={styles.confirmarTexto}>¿Rechazar el pedido? Avisale al cliente por WhatsApp.</Text>
                <View style={styles.acciones}>
                  <Button label="No" variante="contorno" onPress={() => setConfirmarRechazo(false)} style={styles.accion} />
                  <Button
                    label="Sí, rechazar"
                    variante="secundario"
                    onPress={() => void cambiarEstado(pedido.id, 'rechazado')}
                    style={[styles.accion, { backgroundColor: colors.danger }]}
                  />
                </View>
              </View>
            ) : (
              <Pressable onPress={() => { setConfirmarRechazo(true); setConfirmarAccion(false); }} style={styles.rechazar} hitSlop={6}>
                <Text style={styles.rechazarTexto}>Rechazar pedido</Text>
              </Pressable>
            )
          ) : null}
        </View>
      ) : null}

      {sinTransferir && !confirmarRechazo ? (
        <View style={piezas.recuadro}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Ionicons name="swap-horizontal-outline" size={20} color={colors.acento} />
            <Text style={[piezas.texto, { flex: 1 }]}>
              {pedido.transferencia === 'avisada'
                ? `Dice que ya transfirió ${formatPrice(pedido.total)}. Revisá tu cuenta antes de confirmar.`
                : pedido.transferencia === 'no_llego'
                  ? 'Le avisamos que el pago todavía no llegó.'
                  : `Todavía no avisó que transfirió ${formatPrice(pedido.total)}.`}
            </Text>
          </View>
          <View style={[piezas.dosBotones, { flexWrap: 'wrap' }]}>
            <Button
              label="Llegó el pago"
              chico
              onPress={() => void responderTransferencia(pedido.id, 'confirmada')}
              style={[piezas.medio, { minWidth: 104 }]}
            />
            {pedido.transferencia === 'avisada' ? (
              <Button
                label="Todavía no"
                chico
                variante="contorno"
                onPress={() => void responderTransferencia(pedido.id, 'no_llego')}
                style={[piezas.medio, { minWidth: 104 }]}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {accion && !confirmarRechazo && !sinTransferir ? (
        confirmarAccion ? (
          <View style={piezas.recuadro}>
            <Text style={piezas.texto}>
              {accion.estado === 'listo' ? '¿El pedido está listo?' : esDelivery ? '¿Ya lo entregaron?' : '¿Ya lo retiraron?'} Le avisa al
              cliente y no se puede deshacer.
            </Text>
            <View style={piezas.dosBotones}>
              <Button label="No" variante="contorno" onPress={() => setConfirmarAccion(false)} style={piezas.medio} />
              <Button
                label="Sí"
                onPress={() => {
                  setConfirmarAccion(false);
                  void cambiarEstado(pedido.id, accion.estado);
                }}
                style={piezas.medio}
              />
            </View>
          </View>
        ) : (
          <Button
            label={accion.label}
            variante={accion.estado === 'entregado' ? 'contorno' : 'primario'}
            onPress={() => (seConfirma ? setConfirmarAccion(true) : void cambiarEstado(pedido.id, accion.estado))}
            style={styles.principal}
          />
        )
      ) : null}

      {enCurso && !confirmarRechazo ? (
        <>
          {sonando ? <BotonNeutro icono="volume-mute-outline" texto="Silenciar el aviso" onPress={silenciar} /> : null}
          <BotonNeutro icono="logo-whatsapp" texto="Avisar al cliente" onPress={() => void avisarCliente(pedido)} />
          {esDelivery && pedido.estado !== 'por_aceptar' ? (
            <BotonNeutro icono="bicycle-outline" texto="Avisar al delivery" onPress={() => void avisarDelivery(pedido, numeroRepartidor)} />
          ) : null}
        </>
      ) : null}
      {uso ? <Text style={styles.meta}>Usa {uso}.</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: abierta }} onPress={alternarAbierta} hitSlop={8} style={styles.verDetalle}>
        <Text style={styles.meta}>{abierta ? 'Ocultar detalle' : 'Ver detalle'}</Text>
        <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

// "2× Combo Maracay — Arepa 1: Pelúa, Frita · Arepa 2: Pollo, Asada"
function LineaItem({ item }: { item: ItemPedido }) {
  const grupos = new Map<string, string[]>();
  for (const o of item.opciones) {
    grupos.set(o.grupoNombre, [...(grupos.get(o.grupoNombre) ?? []), o.cantidad > 1 ? `${o.cantidad}× ${o.nombre}` : o.nombre]);
  }

  return (
    <View style={styles.item}>
      <Text style={styles.itemNombre}>
        <Text style={{ fontWeight: '700' }}>{item.cantidad}×</Text> {item.nombre}
        {item.precioUnitario > 0 ? '' : ' (gratis)'}
      </Text>
      {[...grupos.entries()].map(([grupo, opciones]) => (
        <Text key={grupo} style={styles.itemOpcion}>
          <Text style={styles.itemOpcionGrupo}>{grupo}: </Text>
          {opciones.join(', ')}
        </Text>
      ))}
      {item.acompañamientos.length > 0 ? (
        <Text style={styles.itemOpcion}>
          <Text style={styles.itemOpcionGrupo}>Incluye: </Text>
          {item.acompañamientos.join(', ')}
        </Text>
      ) : null}
    </View>
  );
}

function LineaTotal({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={styles.fila}>
      <Text style={styles.totalEtiqueta}>{etiqueta}</Text>
      <View style={{ flex: 1 }} />
      <Text style={styles.totalValor}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { padding: 14, gap: 11 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numero: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  entrega: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: LINEA },
  entregaTexto: { color: colors.textPrimary, fontSize: 12, lineHeight: 18, fontWeight: '600' },
  derecha: { flex: 1, textAlign: 'right' },
  meta: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  metaDemorada: { color: colors.danger, fontWeight: '700' },
  direccionFila: { flexDirection: 'row', gap: 7, marginTop: -5 },
  pago: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: LINEA },
  total: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
  principal: { minHeight: 48, paddingVertical: 8 },
  verDetalle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },

  detalle: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 10 },
  enlace: { color: colors.whatsapp, fontSize: 14, fontWeight: '600' },
  item: { gap: 1 },
  itemNombre: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  itemOpcion: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginLeft: 22 },
  itemOpcionGrupo: { color: colors.textPrimary, fontWeight: '600' },
  ingredientes: { gap: 4, padding: 10, borderRadius: 8, backgroundColor: LINEA },
  ingredientesTitulo: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  observaciones: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: acentoAlpha(0.35),
    backgroundColor: acentoAlpha(0.1),
  },
  observacionesTexto: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },

  totales: { gap: 2 },
  totalEtiqueta: { color: colors.textSecondary, fontSize: 13 },
  totalValor: { color: colors.textPrimary, fontSize: 13 },
  rechazar: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  rechazarTexto: { color: MAL, fontSize: 14, fontWeight: '600' },
  confirmar: { gap: spacing.sm },
  confirmarTexto: { color: colors.textPrimary, fontSize: 14 },
  acciones: { flexDirection: 'row', gap: spacing.sm },
  accion: { flex: 1, paddingVertical: 10 },
});
