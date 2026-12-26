import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, Text } from '@sabor/ui';

// Tarjeta con título de las pantallas del panel.
export function Caja({
  titulo,
  icono,
  derecha,
  children,
  style,
}: {
  titulo: string;
  icono: ComponentProps<typeof Ionicons>['name'];
  derecha?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.caja, style]}>
      <View style={styles.cabeza}>
        <Ionicons name={icono} size={20} color={colors.acento} />
        <Text style={styles.titulo} accessibilityRole="header">
          {titulo}
        </Text>
        {derecha}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    gap: 14,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
});
