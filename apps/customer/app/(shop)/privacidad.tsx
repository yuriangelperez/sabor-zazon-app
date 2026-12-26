import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, Text } from '@sabor/ui';

import { Contenedor } from '../../components/Contenedor';
import { PRIVACIDAD, PRIVACIDAD_ACTUALIZADA } from '../../constants/privacidad';

// Dirección pública: la pide Google para el ingreso con su cuenta.
export default function Privacidad() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
      <Contenedor style={styles.contenido}>
        <Text accessibilityRole="header" style={styles.titulo}>
          Política de privacidad
        </Text>
        {PRIVACIDAD.map((p) => (
          <View key={p.titulo} style={styles.seccion}>
            <Text style={styles.subtitulo}>{p.titulo}</Text>
            <Text style={styles.texto}>{p.texto}</Text>
          </View>
        ))}
        <Text style={styles.fecha}>Última actualización: {PRIVACIDAD_ACTUALIZADA}</Text>
      </Contenedor>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { maxWidth: 720, gap: spacing.lg, paddingTop: spacing.lg },
  titulo: { color: colors.textPrimary, fontSize: 24, fontWeight: '700' },
  seccion: { gap: 4 },
  subtitulo: { color: colors.acento, fontSize: 16, fontWeight: '600' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 23 },
  fecha: { color: colors.textMuted, fontSize: 13 },
});
