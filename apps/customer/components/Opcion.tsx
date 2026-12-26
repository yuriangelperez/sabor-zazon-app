import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { acentoAlpha, colors, radii, Text } from '@sabor/ui';

interface OpcionProps {
  etiqueta: string;
  elegida: boolean;
  onPress: () => void;
  /** Recibe el color que corresponde según esté elegida o no. */
  icono?: (color: string) => ReactNode;
}

// Botón para elegir una opción entre varias.
export function Opcion({ etiqueta, elegida, onPress, icono }: OpcionProps) {
  const color = elegida ? colors.acento : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: elegida }}
      onPress={onPress}
      style={[styles.opcion, elegida && styles.elegida]}
    >
      {icono?.(color)}
      <Text style={[styles.texto, { color }]}>{etiqueta}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  opcion: {
    minHeight: 46,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#3f3f46',
    backgroundColor: colors.background,
  },
  elegida: { borderColor: colors.acento, backgroundColor: acentoAlpha(0.12) },
  texto: { fontSize: 14, fontWeight: '600' },
});
