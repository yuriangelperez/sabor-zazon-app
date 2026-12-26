import { Pressable, StyleSheet, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, Text } from '@sabor/ui';

import { useCuentaStore } from '../stores/useCuentaStore';

const PESTANAS: { ruta: Href & string; label: string; icono: keyof typeof Ionicons.glyphMap }[] = [
  { ruta: '/', label: 'Menú', icono: 'restaurant-outline' },
  { ruta: '/mis-pedidos', label: 'Pedidos', icono: 'receipt-outline' },
  { ruta: '/sellos', label: 'Sellos', icono: 'ribbon-outline' },
  { ruta: '/cuenta', label: 'Cuenta', icono: 'person-outline' },
];

export const RUTAS_CON_BARRA: string[] = PESTANAS.map((p) => p.ruta);

// Pestañas de abajo de la app instalada.
export function BarraApp() {
  const insets = useSafeAreaInsets();
  const actual = usePathname();
  const cupones = useCuentaStore((s) => s.cuenta?.cupones.length ?? 0);

  return (
    <View style={[styles.barra, { paddingBottom: insets.bottom + 8 }]} accessibilityRole="tablist">
      {PESTANAS.map((p) => {
        const activa = actual === p.ruta;
        const color = activa ? colors.acento : colors.textSecondary;
        return (
          <Pressable
            key={p.ruta}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={p.ruta === '/sellos' && cupones > 0 ? 'Sellos, tenés un cupón' : p.label}
            onPress={() => !activa && router.replace(p.ruta)}
            style={styles.pestana}
          >
            <View>
              <Ionicons name={p.icono} size={24} color={color} />
              {p.ruta === '/sellos' && cupones > 0 ? <View style={styles.punto} /> : null}
            </View>
            <Text style={[styles.label, { color }]}>{p.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    paddingTop: 6,
    paddingHorizontal: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
  },
  pestana: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
  punto: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.acento,
  },
  label: { fontSize: 12, fontWeight: '600' },
});
