import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, radii, spacing, Text, useInstalacion } from '@sabor/ui';

const TEXTOS = {
  carrito: {
    titulo: 'Pedí desde la app y sumá un sello',
    detalle: 'Con 8 sellos te llevás una arepa gratis. Además tenés promociones y te avisamos cómo va tu pedido.',
  },
  pedido: {
    titulo: 'El próximo, pedilo desde la app',
    detalle: 'Sumás sellos para una arepa gratis, tenés promociones y te avisamos cuando tu pedido está listo.',
  },
} as const;

// En la página web, recomienda la app al armar el pedido y al terminarlo. Es
// una sugerencia: se puede pedir igual sin instalarla.
export function InvitarApp({ momento }: { momento: keyof typeof TEXTOS }) {
  const { instalada, puedeInstalar, instalar } = useInstalacion();
  if (instalada) return null;
  const { titulo, detalle } = TEXTOS[momento];

  return (
    <View style={styles.tarjeta}>
      <View style={styles.fila}>
        <Ionicons name="phone-portrait-outline" size={26} color={colors.acento} />
        <View style={styles.textos}>
          <Text style={styles.titulo}>{titulo}</Text>
          <Text style={styles.detalle}>{detalle}</Text>
        </View>
      </View>
      {/* Si el navegador no ofrece instalarla, la otra pantalla explica cómo hacerlo a mano. */}
      <Button
        label="Descargar la app"
        variante="contorno"
        icono={<Ionicons name="download-outline" size={20} color={colors.acento} />}
        onPress={() => (puedeInstalar ? void instalar() : router.push('/instalar'))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  textos: { flex: 1, gap: 4 },
  titulo: { color: colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  detalle: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
});
