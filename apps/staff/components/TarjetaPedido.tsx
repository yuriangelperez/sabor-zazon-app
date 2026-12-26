import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ESTADOS_ACTIVOS, type EstadoPedido, type ItemPedido, type Pedido } from '@sabor/types';
import { acentoAlpha, Button, calleConAltura, colors, direccionExactaPedido, radii, spacing, Text, ubicacionConAltura, VerEnMapa } from '@sabor/ui';
import {
  enlaceWhatsApp,
  faltaConfirmarTransferencia,
  ETIQUETA_PAGO,
  ETIQUETA_PAGO_ESTADO,
  formatPrice,
  horaCorta,
  numeroPedido,
  textoUso,
  tiempoTranscurrido,
  usoDelPedido,
} from '@sabor/utils';

import { avisarCliente, avisarDelivery, compartirConDelivery, consultaMapaPedido } from '../services/compartirDelivery';
import { useRepartidorStore } from '../stores/useRepartidorStore';
import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';
import { useRellenosStore } from '../stores/useRellenosStore';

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
      return { label: 'Pedido listo', estado: 'listo' };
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
  const [abierta, setAbierta] = useState(pedido.estado === 'por_aceptar');
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const numeroRepartidor = useRepartidorStore((s) => s.whatsapp);
  // Paso de la doble confirmación de la acción principal:
  // 0 = sin confirmar (se ve el botón), 1 = primer "Sí", 2 = segundo "Sí".
  // Solo aplica a "listo" y "entregado"; "Aceptar" es un toque simple.
  const [pasoAccion, setPasoAccion] = useState<0 | 1 | 2>(0);

  // Si el estado cambia en vivo (realtime) mientras hay una confirmación en
  // curso, se reinicia el paso: evita avanzar al estado siguiente sin querer
  // (ej. el pedido pasó a "listo" en otro dispositivo mientras el staff
  // confirmaba "listo", y al confirmar saltaría a "entregado").
  useEffect(() => {
    setPasoAccion(0);
  }, [pedido.estado]);

  const cantidadProductos = pedido.items.reduce((acc, i) => acc + i.cantidad, 0);
  const minutos = (Date.now() - new Date(pedido.creadoEn).getTime()) / 60_000;
  const demorado = pedido.estado === 'por_aceptar' && minutos >= DEMORA_ALERTA_MIN;
  const accion = accionPrincipal(pedido);
  const { rellenos, rendimientos } = useRellenosStore();
  // Lo que se descuenta de los rellenos al aceptarlo.
  const uso = pedido.estado === 'por_aceptar' ? textoUso(usoDelPedido(pedido.items, rellenos, rendimientos), rellenos) : '';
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
  const esAccionDoble = accion?.estado === 'listo' || accion?.estado === 'entregado';

  // Mensaje del primer paso de la doble confirmación, según la acción.
  const mensajePaso1 =
    accion?.estado === 'listo'
      ? '¿Confirmar que el pedido está listo?'
      : accion?.estado === 'entregado' && pedido.metodoEntrega === 'retiro_local'
        ? '¿Confirmar que el pedido fue retirado?'
        : '¿Confirmar que el pedido fue entregado?';
  const mensajePaso2 = '¿Estás seguro? Esta acción avisa al cliente y no se puede deshacer.';

  // Expandir/colapsar: al colapsar se cancela la confirmación en curso para
  // que no quede estado obsoleto al volver a abrir la tarjeta.
  const alternarAbierta = () => {
    if (abierta) setPasoAccion(0);
    setAbierta((a) => !a);
  };

  return (
    <View style={[styles.tarjeta, pedido.estado === 'por_aceptar' && styles.tarjetaNueva, demorado && styles.tarjetaDemorada]}>
      <Pressable onPress={alternarAbierta} accessibilityRole="button" accessibilityLabel={`Pedido ${numeroPedido(pedido.numero)}`}>
        <View style={[styles.fila, styles.filaTitulo]}>
          <Text style={styles.numero}>{numeroPedido(pedido.numero)}</Text>
          <View style={[styles.badge, esDelivery ? styles.badgeDelivery : styles.badgeRetiro]}>
            <Ionicons name={esDelivery ? 'bicycle' : 'storefront'} size={12} color={colors.textPrimary} />
            <Text style={styles.badgeTexto}>{esDelivery ? 'Delivery' : 'Retiro'}</Text>
          </View>
          {pedido.pagoEstado === 'aprobado' || pedido.transferencia === 'confirmada' ? (
            <View style={[styles.badge, styles.badgePagado]}>
              <Ionicons name="checkmark-circle" size={12} color={colors.textPrimary} />
              <Text style={styles.badgeTexto}>Pagado</Text>
            </View>
          ) : pedido.pagoEstado === 'reembolsado' ? (
            <View style={[styles.badge, styles.badgeReembolsado]}>
              <Text style={styles.badgeTexto}>Reembolsado</Text>
            </View>
          ) : sinTransferir ? (
            <View style={[styles.badge, styles.badgeTransferencia]}>
              <Text style={[styles.badgeTexto, { color: colors.acento }]}>
                {pedido.transferencia === 'avisada' ? 'Revisar pago' : 'Sin pagar'}
              </Text>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Text style={styles.total}>{formatPrice(pedido.total)}</Text>
        </View>
        <View style={styles.fila}>
          <Text style={[styles.meta, demorado && styles.metaDemorada]}>
            {horaCorta(pedido.creadoEn)} · {tiempoTranscurrido(pedido.creadoEn)}
          </Text>
          <View style={{ flex: 1 }} />
          <Text style={styles.meta}>
            {cantidadProductos} {cantidadProductos === 1 ? 'producto' : 'productos'}
          </Text>
          <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
        </View>
        <View style={styles.fila}>
          <Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>
            {pedido.nombreCliente}
          </Text>
          <Text style={styles.meta}>{pedido.clienteId ? 'Tiene la app' : 'Sin la app'}</Text>
        </View>
      </Pressable>

      {abierta ? (
        <View style={styles.detalle}>
          <View style={styles.cliente}>
            <Ionicons name="person-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.clienteNombre}>{pedido.nombreCliente}</Text>
            <Pressable
              onPress={() => Linking.openURL(enlaceWhatsApp(pedido.celularCliente))}
              hitSlop={6}
            >
              <Text style={styles.enlace}>{pedido.celularCliente}</Text>
            </Pressable>
          </View>
          {esDelivery ? (
            <View>
            <View style={styles.cliente}>
              <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
              <View style={{ flex: 1, gap: 2 }}>
                {/* La dirección limpia (calle, altura y localidad) y aparte las indicaciones del cliente. */}
                <Text style={styles.direccion}>
                  {pedido.ubicacionMarcada ? (pedido.direccionEntrega ?? '').split(' — ')[0] : direccionExactaPedido(pedido)}
                  {pedido.distanciaEnvioKm != null ? ` · ${String(pedido.distanciaEnvioKm).replace('.', ',')} km` : ''}
                </Text>
                {indicaciones ? <Text style={styles.direccionMapa}>Indicaciones: {indicaciones}</Text> : null}
                {/* Dónde quedó el punto: si el cliente movió el pin, puede ser otra calle. */}
                {pedido.direccionMapa ? (
                  <Text style={[styles.direccionMapa, pedido.ubicacionMarcada && styles.direccionMarcada]}>
                    {pedido.ubicacionMarcada ? '📍 Marcó en el mapa: ' : 'En el mapa: '}
                    {pedido.direccionMapa.replace(' (marcado en el mapa)', '')}
                  </Text>
                ) : null}
              </View>
            </View>
            <VerEnMapa
              direccion={consultaMapaPedido(pedido)}
              coordenadas={coordenadasConfiables ? coordenadasGuardadas : null}
              coordenadasRespaldo={coordenadasGuardadas}
              direccionGoogle={consultaMapaPedido(pedido)}
            />
            <Pressable onPress={() => void compartirConDelivery(pedido)} style={styles.compartir} accessibilityRole="button">
              <Ionicons name="share-social-outline" size={16} color={colors.acento} />
              <Text style={styles.compartirTexto}>Compartir con delivery</Text>
            </Pressable>
            </View>
          ) : null}

          <View style={styles.items}>
            {pedido.items.map((item) => (
              <LineaItem key={item.id} item={item} />
            ))}
          </View>

          {pedido.observaciones ? (
            <View style={styles.observaciones}>
              <Ionicons name="alert-circle" size={18} color={colors.acento} />
              <Text style={styles.observacionesTexto}>{pedido.observaciones}</Text>
            </View>
          ) : null}

          <View style={styles.totales}>
            <LineaTotal etiqueta="Subtotal" valor={formatPrice(pedido.subtotal)} />
            {pedido.costoEnvio > 0 ? <LineaTotal etiqueta="Envío" valor={formatPrice(pedido.costoEnvio)} /> : null}
            {pedido.descuento > 0 ? <LineaTotal etiqueta="Cupón de sellos" valor={`−${formatPrice(pedido.descuento)}`} /> : null}
            {pedido.propina > 0 ? <LineaTotal etiqueta="Propina" valor={formatPrice(pedido.propina)} /> : null}
            {pedido.recargo > 0 ? <LineaTotal etiqueta="Recargo Mercado Pago" valor={formatPrice(pedido.recargo)} /> : null}
            <LineaTotal
              etiqueta="Pago"
              valor={
                pedido.pagoEstado === 'no_aplica'
                  ? `${ETIQUETA_PAGO[pedido.metodoPago]}${pedido.transferencia === 'confirmada' ? ' · Pagado' : ''}`
                  : `${ETIQUETA_PAGO[pedido.metodoPago]} · ${ETIQUETA_PAGO_ESTADO[pedido.pagoEstado]}`
              }
            />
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
              <Pressable onPress={() => { setConfirmarRechazo(true); setPasoAccion(0); }} style={styles.rechazar} hitSlop={6}>
                <Text style={styles.rechazarTexto}>Rechazar pedido</Text>
              </Pressable>
            )
          ) : null}
        </View>
      ) : null}

      {sinTransferir && !confirmarRechazo ? (
        <View style={styles.transferencia}>
          <View style={styles.fila}>
            <Ionicons name="swap-horizontal-outline" size={20} color={colors.acento} />
            <Text style={styles.transferenciaTexto}>
              {pedido.transferencia === 'avisada'
                ? `Dice que ya transfirió ${formatPrice(pedido.total)}. Revisá tu cuenta antes de confirmar.`
                : pedido.transferencia === 'no_llego'
                  ? 'Le avisamos que el pago todavía no llegó.'
                  : `Todavía no avisó que transfirió ${formatPrice(pedido.total)}.`}
            </Text>
          </View>
          <View style={styles.fila}>
            <Button
              label="Llegó el pago"
              onPress={() => void responderTransferencia(pedido.id, 'confirmada')}
              style={[styles.accion, styles.botonTransferencia]}
            />
            {pedido.transferencia === 'avisada' ? (
              <Button
                label="Todavía no"
                variante="contorno"
                onPress={() => void responderTransferencia(pedido.id, 'no_llego')}
                style={[styles.accion, styles.botonTransferencia]}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {accion && !confirmarRechazo && !sinTransferir ? (
        esAccionDoble && pasoAccion > 0 ? (
          <View style={styles.confirmar}>
            <Text style={styles.confirmarTexto}>{pasoAccion === 1 ? mensajePaso1 : mensajePaso2}</Text>
            <View style={styles.acciones}>
              <Button label="No" variante="contorno" onPress={() => setPasoAccion(0)} style={styles.accion} />
              <Button
                label={pasoAccion === 1 ? 'Sí, continuar' : 'Sí, confirmar'}
                variante="primario"
                onPress={() => {
                  if (pasoAccion === 1) {
                    setPasoAccion(2);
                  } else {
                    setPasoAccion(0);
                    void cambiarEstado(pedido.id, accion.estado);
                  }
                }}
                style={styles.accion}
              />
            </View>
          </View>
        ) : (
          <Button
            label={accion.label}
            onPress={() => (esAccionDoble ? setPasoAccion(1) : void cambiarEstado(pedido.id, accion.estado))}
            style={styles.botonPrincipal}
          />
        )
      ) : null}

      {enCurso && !confirmarRechazo ? (
        <View style={styles.avisos}>
          {pedido.estado === 'listo' ? (
            <Text style={styles.avisosTitulo}>
              {pedido.clienteId ? 'Pidió desde la app. Si querés, avisale también por WhatsApp.' : 'No tiene la app: avisale por WhatsApp.'}
            </Text>
          ) : null}
          <View style={styles.fila}>
            <Button
              label="Avisar al cliente"
              variante="contorno"
              onPress={() => void avisarCliente(pedido)}
              icono={<Ionicons name="logo-whatsapp" size={16} color={colors.acento} />}
              style={[styles.accion, styles.botonTransferencia]}
            />
            {esDelivery && pedido.estado !== 'por_aceptar' ? (
              <Button
                label="Avisar al delivery"
                variante="contorno"
                onPress={() => void avisarDelivery(pedido, numeroRepartidor)}
                icono={<Ionicons name="bicycle" size={16} color={colors.acento} />}
                style={[styles.accion, styles.botonTransferencia]}
              />
            ) : null}
          </View>
          {uso ? <Text style={styles.avisosTitulo}>Usa {uso}.</Text> : null}
        </View>
      ) : null}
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
      <View style={styles.fila}>
        <Text style={styles.itemCantidad}>{item.cantidad}×</Text>
        <Text style={styles.itemNombre}>{item.nombre}</Text>
        <Text style={styles.itemPrecio}>{item.precioUnitario > 0 ? formatPrice(item.precioUnitario * item.cantidad) : 'Gratis'}</Text>
      </View>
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
  tarjeta: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  tarjetaNueva: { borderLeftWidth: 3, borderLeftColor: colors.acento },
  tarjetaDemorada: { borderColor: colors.danger, borderLeftColor: colors.danger },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  numero: { color: colors.acento, fontSize: 22, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeDelivery: { backgroundColor: colors.azul },
  badgeRetiro: { backgroundColor: colors.surfaceAlt },
  filaTitulo: { flexWrap: 'wrap', rowGap: 4 },
  badgeTransferencia: { borderWidth: 1, borderColor: colors.acento },
  transferencia: {
    gap: spacing.sm,
    padding: spacing.sm + 4,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: acentoAlpha(0.45),
    backgroundColor: acentoAlpha(0.08),
  },
  transferenciaTexto: { flex: 1, color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  botonTransferencia: { paddingHorizontal: spacing.sm, minHeight: 44 },
  badgePagado: { backgroundColor: colors.success },
  badgeReembolsado: { backgroundColor: colors.cerrado },
  badgeTexto: { color: colors.textPrimary, fontSize: 11, fontWeight: '600' },
  total: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontSize: 13 },
  metaDemorada: { color: colors.danger, fontWeight: '700' },

  detalle: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  cliente: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  clienteNombre: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  compartir: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, alignSelf: 'flex-start', paddingVertical: spacing.xs },
  compartirTexto: { color: colors.acento, fontSize: 14, fontWeight: '700' },
  enlace: { color: colors.whatsapp, fontSize: 14, fontWeight: '600' },
  direccion: { color: colors.textPrimary, fontSize: 14, flex: 1 },
  direccionMapa: { color: colors.textSecondary, fontSize: 13 },
  direccionMarcada: { color: colors.acento, fontWeight: '600' },

  items: { gap: spacing.sm, marginTop: spacing.xs },
  item: { gap: 2 },
  itemCantidad: { color: colors.acento, fontSize: 15, fontWeight: '700', minWidth: 28 },
  itemNombre: { color: colors.textPrimary, fontSize: 15, fontWeight: '600', flex: 1 },
  itemPrecio: { color: colors.textSecondary, fontSize: 14 },
  itemOpcion: { color: colors.textSecondary, fontSize: 13, marginLeft: 36 },
  itemOpcionGrupo: { color: colors.textPrimary, fontWeight: '600' },

  observaciones: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: acentoAlpha(0.1),
    borderWidth: 1,
    borderColor: acentoAlpha(0.35),
  },
  observacionesTexto: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },

  totales: { gap: 2 },
  totalEtiqueta: { color: colors.textMuted, fontSize: 13 },
  totalValor: { color: colors.textSecondary, fontSize: 13 },

  rechazar: { alignSelf: 'flex-start' },
  rechazarTexto: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  confirmar: { gap: spacing.sm },
  confirmarTexto: { color: colors.textPrimary, fontSize: 13 },
  acciones: { flexDirection: 'row', gap: spacing.sm },
  accion: { flex: 1, paddingVertical: 10 },
  avisos: { gap: spacing.sm, paddingTop: spacing.sm },
  avisosTitulo: { color: colors.textSecondary, fontSize: 13 },
  botonPrincipal: { paddingVertical: 12 },
});
