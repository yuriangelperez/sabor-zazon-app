import { Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, spacing, Text } from '@sabor/ui';

const VENTAJAS: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [
  { icono: 'ribbon-outline', texto: 'Cada pedido suma un sello. Con 8, una arepa gratis.' },
  { icono: 'notifications-outline', texto: 'Te avisa cuando tu pedido está listo.' },
  { icono: 'pricetag-outline', texto: 'Las promociones te llegan primero.' },
];

// Invitación a instalar la app, en la página web.
export function LaApp({ ancho }: { ancho: boolean }) {
  return (
    <View style={[styles.seccion, ancho && styles.enFila]}>
      <View style={[styles.sellos, ancho && { flex: 1 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Image source={require('../../assets/images/dibujos/sello-arepa.png')} style={[styles.sello, styles.selloChico]} />
        <Image source={require('../../assets/images/dibujos/sello-arepa.png')} style={styles.sello} />
        <Image source={require('../../assets/images/dibujos/sello-arepa.png')} style={[styles.sello, styles.selloChico]} />
      </View>
      <View style={[{ gap: spacing.md }, ancho && { flex: 1 }]}>
        <Text accessibilityRole="header" style={styles.titulo}>
          Promociones y sellos, en la app
        </Text>
        {VENTAJAS.map((v) => (
          <View key={v.texto} style={styles.ventaja}>
            <Ionicons name={v.icono} size={24} color={colors.acento} />
            <Text style={styles.texto}>{v.texto}</Text>
          </View>
        ))}
        <Button
          label="Instalar la app"
          icono={<Ionicons name="download-outline" size={20} color={colors.sobreAcento} />}
          onPress={() => router.push('/instalar')}
          style={styles.boton}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  seccion: { gap: spacing.xl },
  enFila: { flexDirection: 'row', alignItems: 'center', gap: 48 },
  sellos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  sello: { width: 132, height: 132 },
  selloChico: { width: 84, height: 84, opacity: 0.55 },
  titulo: { color: colors.textPrimary, fontSize: 27, lineHeight: 36, fontWeight: '700' },
  ventaja: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  texto: { flex: 1, color: colors.textSecondary, fontSize: 16, lineHeight: 24 },
  boton: { alignSelf: 'flex-start', minHeight: 52, marginTop: spacing.sm },
});
