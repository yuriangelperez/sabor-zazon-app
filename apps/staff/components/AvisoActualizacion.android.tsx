import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { Button, colors, radii, spacing, Text } from '@sabor/ui';

const CADA = 30 * 60_000;

// La app baja sola la versión nueva y la usa al abrirse otra vez. Como en el
// local queda abierta todo el día, también la busca al volver a la app y
// ofrece pasar a la nueva en el momento.
export function AvisoActualizacion() {
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();
  const [cerrado, setCerrado] = useState(false);
  const ultima = useRef(Date.now());

  useEffect(() => {
    if (!Updates.isEnabled) return;
    const buscar = async () => {
      if (Date.now() - ultima.current < CADA) return;
      ultima.current = Date.now();
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // Sin internet: se vuelve a probar más tarde.
      }
    };
    const vuelta = AppState.addEventListener('change', (estado) => estado === 'active' && void buscar());
    const reloj = setInterval(() => void buscar(), CADA);
    return () => {
      vuelta.remove();
      clearInterval(reloj);
    };
  }, []);

  if (!isUpdatePending || cerrado) return null;
  return (
    <View style={[styles.aviso, { bottom: insets.bottom + 74 }]}>
      <Text style={styles.texto}>Hay una versión nueva del panel.</Text>
      <View style={styles.botones}>
        <Button label="Después" variante="contorno" onPress={() => setCerrado(true)} style={styles.boton} />
        <Button label="Actualizar" onPress={() => void Updates.reloadAsync()} style={styles.boton} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  aviso: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    maxWidth: 480,
    alignSelf: 'center',
    padding: spacing.md,
    gap: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  texto: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  botones: { flexDirection: 'row', gap: 10 },
  boton: { flex: 1 },
});
