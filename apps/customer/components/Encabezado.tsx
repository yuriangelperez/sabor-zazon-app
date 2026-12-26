import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, colors, radii, spacing, Text } from '@sabor/ui';

import { useEnApp } from '../hooks/useEnApp';

const logo = require('../assets/images/branding/logo.png');

interface EncabezadoProps {
  titulo?: string;
  onVolver?: () => void;
  /** Reemplaza la zona izquierda (ej. el botón del menú en celular). */
  izquierda?: ReactNode;
  /** Va centrado en la barra, sin importar el ancho de los costados. */
  centro?: ReactNode;
  derecha?: ReactNode;
}

// Barra negra con la línea fina de la bandera debajo.
export function Encabezado({ titulo, onVolver, izquierda, centro, derecha }: EncabezadoProps) {
  const insets = useSafeAreaInsets();
  const enApp = useEnApp();

  return (
    <View style={[styles.barra, { paddingTop: insets.top }]}>
      <View style={styles.contenido}>
        {centro ? (
          <View style={styles.centro} pointerEvents="box-none">
            {centro}
          </View>
        ) : null}
        {onVolver ? <BotonEncabezado icono="chevron-back" etiqueta="Volver" onPress={onVolver} /> : null}
        {izquierda}
        {titulo ? (
          <Text accessibilityRole="header" style={styles.titulo} numberOfLines={1}>
            {titulo}
          </Text>
        ) : (
          <View style={{ flex: 1 }} pointerEvents="none" />
        )}
        {derecha ?? <Image source={logo} style={styles.logo} accessibilityLabel="Sabor y Sazón" />}
      </View>
      {enApp ? (
        <View style={styles.lineaApp} />
      ) : (
      <LinearGradient
        colors={[colors.amarillo, colors.amarillo, colors.azul, colors.azul, colors.rojo, colors.rojo]}
        locations={[0, 0.34, 0.34, 0.67, 0.67, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.linea}
      />
      )}
    </View>
  );
}

export function Marca({ compacta = false }: { compacta?: boolean }) {
  return (
    <View style={styles.marca}>
      <Image source={logo} style={compacta ? styles.logoChico : styles.logo} accessible={false} />
      <Text style={[styles.marcaTexto, compacta && { fontSize: 15 }]} numberOfLines={1}>
        Sabor y Sazón
      </Text>
    </View>
  );
}

interface BotonEncabezadoProps {
  icono: keyof typeof Ionicons.glyphMap;
  etiqueta: string;
  onPress: () => void;
  abierto?: boolean;
}

export function BotonEncabezado({ icono, etiqueta, onPress, abierto }: BotonEncabezadoProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={abierto === undefined ? undefined : { expanded: abierto }}
      onPress={onPress}
      style={({ pressed }) => [styles.boton, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icono} size={22} color={colors.acento} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  barra: { backgroundColor: colors.background, zIndex: 20 },
  contenido: {
    width: '100%',
    maxWidth: 1240,
    alignSelf: 'center',
    minHeight: 68,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  linea: { height: 3 },
  lineaApp: { height: 1, backgroundColor: colors.borderStrong },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 19, fontWeight: '700' },
  marca: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  marcaTexto: { color: colors.textPrimary, fontSize: 17, fontWeight: '600' },
  logo: { width: 48, height: 48, borderRadius: 24 },
  logoChico: { width: 36, height: 36, borderRadius: 18 },
  boton: {
    width: 46,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: acentoAlpha(0.45),
    backgroundColor: acentoAlpha(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
});
