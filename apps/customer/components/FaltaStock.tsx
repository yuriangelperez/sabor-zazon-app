import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, Text } from '@sabor/ui';

// El carrito tiene más de lo que queda (otra persona pidió antes).
export function FaltaStock({ faltan }: { faltan: { nombre: string; productos: string[] }[] }) {
  if (faltan.length === 0) return null;
  return (
    <View accessibilityRole="alert" style={styles.caja}>
      <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
      <View style={{ flex: 1, gap: 4 }}>
        {faltan.map((f) => (
          <Text key={f.nombre} style={styles.texto}>
            No alcanza el stock de {f.nombre}. Bajá la cantidad de {f.productos.join(' o ')}.
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { flexDirection: 'row', gap: spacing.sm, padding: 12, borderRadius: radii.md, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surface },
  texto: { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
});
