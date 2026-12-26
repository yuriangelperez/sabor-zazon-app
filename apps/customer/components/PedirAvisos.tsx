import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, radii, spacing, Text } from '@sabor/ui';

import { useAvisos } from '../hooks/useAvisos';

// Al seguir un pedido desde la app, ofrece avisar cada cambio.
export function PedirAvisos() {
  const { estado, ocupado, error, prender } = useAvisos();
  const [ahoraNo, setAhoraNo] = useState(false);
  if (estado !== 'apagados' || ahoraNo) return null;

  return (
    <View style={styles.tarjeta}>
      <View style={styles.fila}>
        <Ionicons name="notifications-outline" size={26} color={colors.acento} />
        <Text style={styles.titulo}>¿Te avisamos cómo va tu pedido?</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.fila}>
        <Button label="Ahora no" variante="contorno" onPress={() => setAhoraNo(true)} style={styles.boton} />
        <Button label={ocupado ? 'Activando…' : 'Activar avisos'} onPress={() => void prender()} disabled={ocupado} style={styles.boton} />
      </View>
    </View>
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
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  boton: { flex: 1, paddingHorizontal: spacing.sm },
  error: { color: '#f2a29a', fontSize: 14 },
});
