import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, Text } from '@sabor/ui';

import { selectCantidadTotal, useCarritoStore } from '../stores/useCarritoStore';

// Acceso al pedido desde el encabezado; en celular va sin el texto.
export function BotonPedido({ conTexto = false }: { conTexto?: boolean }) {
  const cantidad = useCarritoStore(selectCantidadTotal);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mi pedido, ${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}`}
      onPress={() => router.push('/carrito')}
      style={({ pressed }) => [styles.boton, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name="bag-handle-outline" size={20} color={colors.background} />
      {conTexto ? <Text style={styles.texto}>Mi pedido</Text> : null}
      <View style={styles.cantidad}>
        <Text style={styles.cantidadTexto}>{cantidad > 99 ? '99+' : cantidad}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.acento,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  texto: { color: colors.background, fontSize: 15, fontWeight: '700' },
  cantidad: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cantidadTexto: { color: colors.acento, fontSize: 13, lineHeight: 18, fontWeight: '700' },
});
