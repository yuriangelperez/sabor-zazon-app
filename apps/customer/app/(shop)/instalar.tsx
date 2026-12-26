import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, Button, colors, radii, spacing, Text } from '@sabor/ui';

import { Contenedor } from '../../components/Contenedor';
import { useInstalacion, type Equipo } from '../../hooks/useInstalacion';

type Icono = keyof typeof Ionicons.glyphMap;

const EQUIPOS: { id: Equipo; label: string; icono: Icono }[] = [
  { id: 'android', label: 'Android', icono: 'logo-android' },
  { id: 'iphone', label: 'iPhone', icono: 'logo-apple' },
  { id: 'compu', label: 'Compu', icono: 'laptop-outline' },
];

const PASOS: Record<Equipo, { icono: Icono; texto: string }[]> = {
  android: [
    { icono: 'ellipsis-vertical', texto: 'Tocá los tres puntos de arriba en Chrome.' },
    { icono: 'phone-portrait-outline', texto: 'Elegí "Instalar app" o "Agregar a la pantalla principal".' },
    { icono: 'checkmark', texto: 'Confirmá con "Instalar".' },
  ],
  iphone: [
    { icono: 'share-outline', texto: 'Tocá "Compartir" en la barra de Safari.' },
    { icono: 'add-circle-outline', texto: 'Elegí "Agregar a inicio".' },
    { icono: 'checkmark', texto: 'Confirmá con "Agregar".' },
  ],
  compu: [
    { icono: 'download-outline', texto: 'En Chrome o Edge, tocá el ícono de instalar al final de la barra de direcciones.' },
    { icono: 'checkmark', texto: 'Confirmá con "Instalar".' },
  ],
};

// Instalar la página como app, sin pasar por ninguna tienda.
export default function Instalar() {
  const insets = useSafeAreaInsets();
  const { instalada, equipo: detectado, puedeInstalar, instalar } = useInstalacion();
  const [equipo, setEquipo] = useState<Equipo>(detectado);
  const conBoton = puedeInstalar && equipo === detectado;

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
      <Contenedor style={styles.contenido}>
        <Image source={require('../../assets/images/icon.png')} style={styles.icono} accessibilityIgnoresInvertColors />
        <Text accessibilityRole="header" style={styles.titulo}>
          {instalada ? 'Ya tenés la app' : 'Instalá la app'}
        </Text>
        <Text style={styles.texto}>
          {instalada
            ? 'Abrila siempre desde el ícono de Sabor y Sazón.'
            : 'Queda con su ícono, como cualquier app. No pasa por ninguna tienda y no ocupa casi lugar.'}
        </Text>

        {instalada ? (
          <Button label="Ver el menú" onPress={() => router.replace('/')} style={styles.boton} />
        ) : (
          <>
            <View style={styles.equipos} accessibilityRole="radiogroup">
              {EQUIPOS.map((e) => {
                const elegido = e.id === equipo;
                return (
                  <Pressable
                    key={e.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: elegido }}
                    onPress={() => setEquipo(e.id)}
                    style={[styles.equipo, elegido && styles.equipoElegido]}
                  >
                    <Ionicons name={e.icono} size={18} color={elegido ? colors.acento : colors.textSecondary} />
                    <Text style={[styles.equipoTexto, elegido && { color: colors.acento }]}>{e.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {conBoton ? (
              <Button
                label="Instalar la app"
                onPress={() => void instalar()}
                icono={<Ionicons name="download-outline" size={20} color={colors.sobreAcento} />}
                style={styles.boton}
              />
            ) : (
              <View style={styles.pasos}>
                {PASOS[equipo].map((p) => (
                  <View key={p.texto} style={styles.paso}>
                    <View style={styles.pasoIcono}>
                      <Ionicons name={p.icono} size={22} color={colors.acento} />
                    </View>
                    <Text style={styles.pasoTexto}>{p.texto}</Text>
                  </View>
                ))}
              </View>
            )}
            {equipo === 'iphone' ? (
              <Text style={styles.texto}>En iPhone los avisos llegan solo si abrís la app desde ese ícono.</Text>
            ) : null}
          </>
        )}
      </Contenedor>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { maxWidth: 520, alignItems: 'center', gap: spacing.lg, paddingTop: 40 },
  icono: { width: 112, height: 112, borderRadius: 26 },
  titulo: { color: colors.textPrimary, fontSize: 28, lineHeight: 38, fontWeight: '700', textAlign: 'center' },
  texto: { color: colors.textSecondary, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  boton: { alignSelf: 'stretch', minHeight: 54 },
  equipos: { flexDirection: 'row', gap: spacing.sm, alignSelf: 'stretch' },
  equipo: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  equipoElegido: { borderColor: colors.acento, backgroundColor: acentoAlpha(0.08) },
  equipoTexto: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  pasos: {
    alignSelf: 'stretch',
    gap: 18,
    padding: 20,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pasoIcono: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasoTexto: { flex: 1, color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
});
