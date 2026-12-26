import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, Button, colors, radii, spacing, Text, useInstalacion, type Equipo } from '@sabor/ui';

import { useAvisos } from '../hooks/useAvisos';
import { losApago } from '../services/avisos';

const PREGUNTADO = 'sabor-avisos-preguntado'; // último pedido en el que se preguntó

const COMO_PERMITIR: Record<Equipo, string> = {
  android: 'Para activarlas, mantené apretado el ícono de la app, tocá Información y después Notificaciones.',
  iphone: 'Para activarlas, entrá en Ajustes, Notificaciones y elegí Sabor y Sazón.',
  compu: 'Para activarlas, tocá el ícono que está al lado del nombre de la app y permití las notificaciones.',
};

// Al seguir un pedido desde la app, ofrece avisar cada cambio: una vez por
// pedido en una hoja que se abre sola y después en una tarjeta.
export function PedirAvisos({ pedidoId }: { pedidoId: string }) {
  const insets = useSafeAreaInsets();
  const { equipo } = useInstalacion();
  const { estado, ocupado, error, prender } = useAvisos();
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    if ((estado !== 'apagados' && estado !== 'bloqueados') || losApago()) return;
    let vigente = true;
    AsyncStorage.getItem(PREGUNTADO)
      .then((ultimo) => {
        if (!vigente || ultimo === pedidoId) return;
        setAbierta(true);
        return AsyncStorage.setItem(PREGUNTADO, pedidoId);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [estado, pedidoId]);

  if (estado !== 'apagados' && estado !== 'bloqueados') return null;

  const bloqueados = estado === 'bloqueados';
  const icono = bloqueados ? 'notifications-off-outline' : 'notifications-outline';
  const cerrar = () => setAbierta(false);
  const activar = (
    <Button label={ocupado ? 'Activando…' : 'Activar avisos'} onPress={() => void prender()} disabled={ocupado} />
  );

  return (
    <>
      <View style={styles.tarjeta}>
        <View style={styles.fila}>
          <Ionicons name={icono} size={26} color={colors.acento} />
          <View style={styles.textos}>
            <Text style={styles.titulo}>
              {bloqueados ? 'Tenés las notificaciones desactivadas' : '¿Te avisamos cómo va tu pedido?'}
            </Text>
            {bloqueados ? <Text style={styles.detalle}>{COMO_PERMITIR[equipo]}</Text> : null}
          </View>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {bloqueados ? null : activar}
      </View>
      <Modal visible={abierta} transparent animationType="fade" onRequestClose={cerrar}>
        <Pressable style={styles.fondo} onPress={cerrar} accessibilityLabel="Cerrar">
          <Pressable style={[styles.hoja, { paddingBottom: insets.bottom + spacing.lg }]} onPress={() => {}}>
            <View style={styles.circulo}>
              <Ionicons name={icono} size={34} color={colors.acento} />
            </View>
            <Text accessibilityRole="header" style={styles.tituloHoja}>
              {bloqueados ? 'Tenés las notificaciones desactivadas' : '¿Te avisamos cuando esté listo?'}
            </Text>
            <Text style={[styles.detalle, { textAlign: 'center' }]}>
              {bloqueados
                ? `Así no podemos avisarte cuando tu pedido esté listo. ${COMO_PERMITIR[equipo]}`
                : 'Te llega una notificación con cada cambio de tu pedido, aunque cierres la app.'}
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.botones}>
              {bloqueados ? null : activar}
              <Button label={bloqueados ? 'Entendido' : 'Ahora no'} variante={bloqueados ? 'primario' : 'contorno'} onPress={cerrar} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.acento,
    backgroundColor: colors.surface,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  textos: { flex: 1, gap: 4 },
  titulo: { color: colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  detalle: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  error: { color: '#f2a29a', fontSize: 14 },
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderTopWidth: 3,
    borderTopColor: colors.acento,
    backgroundColor: colors.surface,
  },
  circulo: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: acentoAlpha(0.1),
  },
  tituloHoja: { color: colors.textPrimary, fontSize: 21, lineHeight: 28, fontWeight: '700', textAlign: 'center' },
  botones: { alignSelf: 'stretch', gap: 10, marginTop: spacing.sm },
});
