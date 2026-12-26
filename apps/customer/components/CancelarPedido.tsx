import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { cancelarPedido, mensajeError, type SeguimientoPedido } from '@sabor/api-client';
import { Button, colors, radii, spacing, Text } from '@sabor/ui';
import { cancelacionPedido, formatPrice, numeroPedido } from '@sabor/utils';

// Cancelar un pedido en curso, con lo que se devuelve a la vista antes de confirmar.
export function CancelarPedido({ pedido, codigo, onCambio }: { pedido: SeguimientoPedido; codigo: string; onCambio: () => Promise<void> }) {
  // El estado que tenía al abrir la pregunta: si cambia, hay que preguntar de nuevo.
  const [preguntado, setPreguntado] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { puede, devolver } = cancelacionPedido(pedido);
  if (!puede) {
    // En efectivo, una vez aceptado lo decide el local.
    return pedido.estado === 'en_preparacion' || pedido.estado === 'listo' ? (
      <Text style={styles.nota}>
        {pedido.estado === 'listo' ? 'Tu pedido ya está listo' : 'Tu pedido ya se está preparando'}. Si necesitás cancelarlo, escribinos por WhatsApp.
      </Text>
    ) : null;
  }

  const cancelar = async () => {
    setCancelando(true);
    setError(null);
    try {
      await cancelarPedido(pedido.id, codigo, pedido.estado);
    } catch (err) {
      setError(mensajeError(err, 'No pudimos cancelar el pedido. Probá de nuevo.'));
    }
    setPreguntado(null);
    await onCambio();
    setCancelando(false);
  };

  const detalle = !devolver
    ? pedido.metodoPago === 'billetera_virtual_alias'
      ? 'Si ya hiciste la transferencia, escribinos por WhatsApp para que te la devolvamos.'
      : 'No se te va a cobrar nada.'
    : pedido.estado === 'listo'
      ? `Como ya está listo, te devolvemos el 70%: ${formatPrice(devolver)}.`
      : pedido.transferencia === 'avisada' && pedido.estado === 'por_aceptar'
        ? `Si tu transferencia llegó, el local te devuelve ${formatPrice(devolver)}.`
        : `El local te devuelve todo lo que pagaste: ${formatPrice(devolver)}.`;

  return (
    <View style={{ gap: spacing.sm }}>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {preguntado === pedido.estado ? (
        <View style={styles.caja}>
          <Text style={styles.titulo}>¿Cancelar el pedido {numeroPedido(pedido.numero)}?</Text>
          <Text style={styles.texto}>{detalle}</Text>
          <View style={styles.botones}>
            <Button label="No, volver" variante="contorno" onPress={() => setPreguntado(null)} style={{ flex: 1 }} />
            <Button
              label={cancelando ? 'Cancelando…' : 'Sí, cancelar'}
              onPress={() => void cancelar()}
              disabled={cancelando}
              style={{ flex: 1, backgroundColor: colors.danger }}
            />
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError(null);
            setPreguntado(pedido.estado);
          }}
          style={styles.enlace}
        >
          <Text style={styles.enlaceTexto}>Cancelar pedido</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.md, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surface },
  titulo: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  botones: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  enlace: { minHeight: 44, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  enlaceTexto: { color: colors.textSecondary, fontSize: 15, fontWeight: '600', textDecorationLine: 'underline' },
  nota: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
});
