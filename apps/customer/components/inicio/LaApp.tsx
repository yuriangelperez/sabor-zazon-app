import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, radii, Text } from '@sabor/ui';

import { useInstalacion, type Equipo } from '../../hooks/useInstalacion';
import { Opcion } from '../Opcion';
import { SellosDePrueba } from './SellosDePrueba';

const EQUIPOS: { id: Equipo; label: string; icono: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'android', label: 'Android', icono: 'logo-android' },
  { id: 'iphone', label: 'iPhone', icono: 'logo-apple' },
  { id: 'compu', label: 'Computadora', icono: 'desktop-outline' },
];

const PASOS: Record<Equipo, string[]> = {
  android: ['Tocá “Descargar la app”.', 'Confirmá con “Instalar”.', 'Abrila desde tu pantalla de inicio y activá los avisos.'],
  iphone: [
    'Abrí esta página en Safari y tocá Compartir.',
    'Elegí “Agregar a inicio”.',
    'Abrila desde ese ícono y activá los avisos.',
  ],
  compu: [
    'Entrá con Chrome o Edge y tocá “Descargar la app”.',
    'Confirmá con “Instalar”.',
    'Queda como un programa más, con su ventana.',
  ],
};

// Invitación a instalar la app, en la página web: la tarjeta de sellos para
// probar y cómo se instala en cada equipo.
export function LaApp({ ancho, tamanoTitulo }: { ancho: boolean; tamanoTitulo: number }) {
  return (
    <View>
      <View style={styles.presentacion}>
        <Text accessibilityRole="header" style={[styles.titulo, { fontSize: tamanoTitulo, lineHeight: tamanoTitulo * 1.2 }]}>
          Promociones y sellos, en la app
        </Text>
        <Text style={styles.bajada}>
          Para pedir no te hace falta. Pero si la instalás, aprovechás las promociones, juntás sellos y te avisamos cómo va tu
          pedido.
        </Text>
      </View>
      <View style={[styles.tarjetas, ancho && { flexDirection: 'row' }]}>
        <View style={[styles.tarjeta, ancho && styles.mitad]}>
          <SellosDePrueba />
        </View>
        <View style={[styles.tarjeta, ancho && styles.mitad]}>
          <ComoSeInstala />
        </View>
      </View>
    </View>
  );
}

function ComoSeInstala() {
  const { equipo: detectado, puedeInstalar, instalar } = useInstalacion();
  const [equipo, setEquipo] = useState<Equipo>(detectado);

  return (
    <>
      <View>
        <View style={styles.encabezado}>
          <Ionicons name="phone-portrait-outline" size={22} color={colors.acento} />
          <Text accessibilityRole="header" style={styles.subtitulo}>
            Se instala desde esta página
          </Text>
        </View>
        <Text style={styles.nota}>No pasa por ninguna tienda.</Text>
      </View>
      <View style={styles.equipos}>
        {EQUIPOS.map((e) => (
          <Opcion
            key={e.id}
            etiqueta={e.label}
            elegida={e.id === equipo}
            onPress={() => setEquipo(e.id)}
            icono={(color) => <Ionicons name={e.icono} size={18} color={color} />}
          />
        ))}
      </View>
      <View style={styles.pasos} accessibilityLiveRegion="polite">
        {PASOS[equipo].map((paso, i) => (
          <View key={paso} style={styles.paso}>
            <View style={styles.numero}>
              <Text style={styles.numeroTexto}>{i + 1}</Text>
            </View>
            <Text style={styles.pasoTexto}>{paso}</Text>
          </View>
        ))}
      </View>
      {/* Si el navegador no ofrece instalarla, la otra pantalla explica cómo hacerlo a mano. */}
      <Button
        label="Descargar la app"
        icono={<Ionicons name="download-outline" size={20} color={colors.sobreAcento} />}
        onPress={() => (puedeInstalar ? void instalar() : router.push('/instalar'))}
        style={styles.boton}
      />
    </>
  );
}

const styles = StyleSheet.create({
  presentacion: { maxWidth: 640, gap: 10, marginBottom: 32 },
  titulo: { color: colors.acento, fontWeight: '700' },
  bajada: { color: colors.textSecondary, fontSize: 17, lineHeight: 27 },
  tarjetas: { gap: 16 },
  mitad: { flex: 1, minWidth: 0 },
  tarjeta: {
    gap: 20,
    padding: 24,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subtitulo: { flexShrink: 1, color: colors.textPrimary, fontSize: 19, lineHeight: 24, fontWeight: '700' },
  nota: { color: colors.textSecondary, fontSize: 15, lineHeight: 24, marginTop: 6 },
  equipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pasos: { gap: 14 },
  paso: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  numero: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroTexto: { color: colors.acento, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  pasoTexto: { flex: 1, color: colors.textPrimary, fontSize: 15, lineHeight: 24 },
  boton: { alignSelf: 'flex-start', marginTop: 'auto' },
});
