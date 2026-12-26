import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ConfiguracionLocal } from '@sabor/types';
import { avisarTransferencia, mensajeError, type SeguimientoPedido } from '@sabor/api-client';
import { acentoAlpha, Button, colors, fuenteImagen, radii, spacing, Text } from '@sabor/ui';
import { formatPrice, numeroPedido } from '@sabor/utils';

import { USAR_DRIVER_NATIVO } from '../constants/animacion';
import { LOCAL, whatsappUrl } from '../constants/local';
import { useMovimientoReducido } from '../hooks/useMovimientoReducido';
import { BotonCopiar } from './BotonCopiar';

interface Props {
  pedido: SeguimientoPedido;
  codigo: string;
  config: ConfiguracionLocal | null;
  /** Foto del primer producto (guardada al confirmar). */
  imagen?: string | number | null;
  /** Vuelve a consultar el pedido. */
  onAviso: () => Promise<void>;
}

// Pedido con transferencia sin confirmar: primero los datos para transferir
// y, después de "Ya transferí", la espera hasta que el local ve el pago.
export function PagoTransferencia({ pedido, codigo, config, imagen, onAviso }: Props) {
  const [verDatos, setVerDatos] = useState(false);
  const [avisando, setAvisando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const avisada = pedido.transferencia === 'avisada';

  const avisar = async () => {
    if (avisada) {
      setVerDatos(false);
      return;
    }
    setAvisando(true);
    setError(null);
    try {
      await avisarTransferencia(pedido.id, codigo);
      await onAviso();
      setVerDatos(false);
    } catch (err) {
      setError(mensajeError(err, 'No pudimos avisarle al local. Probá de nuevo.'));
    } finally {
      setAvisando(false);
    }
  };

  const comprobante = (
    <Button
      label="Enviar el comprobante"
      variante="contorno"
      icono={<Ionicons name="logo-whatsapp" size={20} color={colors.acento} />}
      onPress={() =>
        void Linking.openURL(
          whatsappUrl(LOCAL.whatsapps[0].numero, `¡Hola! Te mando el comprobante del pedido ${numeroPedido(pedido.numero)}.`)
        )
      }
    />
  );

  if (avisada && !verDatos) {
    return (
      <View style={styles.espera}>
        <FotoEsperando imagen={imagen} />
        <View accessibilityLiveRegion="polite" style={styles.textos}>
          <Text accessibilityRole="header" style={styles.titulo}>
            Esperando tu pago
          </Text>
          <Text style={styles.texto}>
            El local está revisando que haya llegado tu transferencia de{' '}
            <Text style={styles.fuerte}>{formatPrice(pedido.total)}</Text>. Cuando la confirme, empezamos con tu pedido.
          </Text>
        </View>
        <View style={styles.botones}>
          {comprobante}
          <Button
            label="Ver los datos bancarios"
            variante="contorno"
            icono={<Ionicons name="wallet-outline" size={20} color={colors.acento} />}
            onPress={() => setVerDatos(true)}
          />
        </View>
        <Text style={styles.nota}>Dejá esta página abierta: se actualiza sola.</Text>
      </View>
    );
  }

  return (
    <View style={styles.datos}>
      {pedido.transferencia === 'no_llego' ? (
        <View style={styles.alerta} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={22} color={colors.acento} />
          <Text style={styles.alertaTexto}>
            Tu transferencia todavía no llegó. Revisá los datos y mandanos el comprobante. Si ya la hiciste, avisanos de nuevo.
          </Text>
        </View>
      ) : null}

      <View style={[styles.tarjeta, styles.monto]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.etiquetaMonto}>Transferí este monto</Text>
          <Text style={styles.montoValor} selectable>
            {formatPrice(pedido.total)}
          </Text>
        </View>
        <BotonCopiar valor={String(pedido.total)} etiqueta="el monto" />
      </View>

      <View style={styles.tarjeta}>
        <View style={styles.encabezado}>
          <Ionicons name="wallet-outline" size={20} color={colors.acento} />
          <Text style={styles.subtitulo}>Datos bancarios</Text>
        </View>
        {config?.aliasTransferencia ? <Dato etiqueta="Alias" valor={config.aliasTransferencia} copiar="el alias" /> : null}
        {config?.cvu ? <Dato etiqueta="CVU" valor={config.cvu} copiar="el CVU" /> : null}
        {config?.titularCuenta ? <Dato etiqueta="Titular" valor={config.titularCuenta} /> : null}
        {config && !config.aliasTransferencia && !config.cvu ? (
          <Text style={styles.texto}>Pedinos los datos por WhatsApp.</Text>
        ) : null}
        {!config ? <ActivityIndicator color={colors.acento} /> : null}
      </View>

      <Text style={styles.textoIzquierda}>Hacé la transferencia desde tu banco o billetera y volvé acá para avisarnos.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={avisando ? 'Avisando…' : 'Ya transferí'}
        disabled={avisando}
        onPress={() => void avisar()}
        icono={
          avisando ? (
            <ActivityIndicator color={colors.sobreAcento} />
          ) : (
            <Ionicons name="checkmark-circle-outline" size={20} color={colors.sobreAcento} />
          )
        }
      />
      {pedido.transferencia === 'no_llego' ? comprobante : null}
    </View>
  );
}

function Dato({ etiqueta, valor, copiar }: { etiqueta: string; valor: string; copiar?: string }) {
  return (
    <View style={styles.dato}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.datoEtiqueta}>{etiqueta}</Text>
        <Text style={styles.datoValor} selectable>
          {valor}
        </Text>
      </View>
      {copiar ? <BotonCopiar valor={valor} etiqueta={copiar} /> : null}
    </View>
  );
}

// La foto cuadrada del pedido con un borde dorado que late mientras se espera.
function FotoEsperando({ imagen }: { imagen?: string | number | null }) {
  const quieto = useMovimientoReducido();
  const pulso = useRef(new Animated.Value(1)).current;
  const fuente = fuenteImagen(imagen);

  useEffect(() => {
    if (quieto) {
      pulso.setValue(1);
      return;
    }
    const animacion = Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, { toValue: 0.2, duration: 900, useNativeDriver: USAR_DRIVER_NATIVO }),
        Animated.timing(pulso, { toValue: 1, duration: 900, useNativeDriver: USAR_DRIVER_NATIVO }),
      ])
    );
    animacion.start();
    return () => animacion.stop();
  }, [pulso, quieto]);

  return (
    <View style={styles.foto}>
      <Animated.View style={[styles.marco, { opacity: pulso }]} />
      {fuente ? (
        <Image source={fuente} style={styles.imagen} accessibilityIgnoresInvertColors />
      ) : (
        <Ionicons name="time-outline" size={72} color={colors.acento} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  espera: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.md },
  foto: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  marco: { ...StyleSheet.absoluteFill, borderRadius: 24, borderWidth: 4, borderColor: colors.acento },
  imagen: { width: 190, height: 190, borderRadius: 14 },
  textos: { alignItems: 'center', gap: spacing.sm },
  titulo: { color: colors.textPrimary, fontSize: 26, lineHeight: 34, fontWeight: '700', textAlign: 'center' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, textAlign: 'center', maxWidth: 420 },
  textoIzquierda: { color: colors.textSecondary, fontSize: 15, lineHeight: 23 },
  fuerte: { color: colors.textPrimary, fontWeight: '700' },
  botones: { alignSelf: 'center', width: '100%', maxWidth: 400, gap: 10 },
  nota: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },

  datos: { gap: spacing.md },
  alerta: {
    flexDirection: 'row',
    gap: 10,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: acentoAlpha(0.45),
    backgroundColor: acentoAlpha(0.08),
  },
  alertaTexto: { flex: 1, color: colors.textPrimary, fontSize: 14, lineHeight: 21 },
  tarjeta: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  monto: { flexDirection: 'row', alignItems: 'center', borderColor: acentoAlpha(0.45), paddingVertical: 20 },
  etiquetaMonto: { color: colors.textSecondary, fontSize: 14 },
  montoValor: { color: colors.acento, fontSize: 32, lineHeight: 42, fontWeight: '700' },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  subtitulo: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  dato: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  datoEtiqueta: { color: colors.textSecondary, fontSize: 13 },
  datoValor: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
});
