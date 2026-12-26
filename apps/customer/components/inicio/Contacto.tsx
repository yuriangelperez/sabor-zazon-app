import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, radii, spacing, Text, urlGoogleMaps } from '@sabor/ui';
import type { HorarioLocal } from '@sabor/utils';

import { LOCAL, whatsappUrl } from '../../constants/local';
import { MapaGoogle } from './MapaGoogle';

const COMO_LLEGAR = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(LOCAL.direccionMapa)}`;

// Horarios, ubicación y contacto en tres cuadros, con el mapa en el medio.
export function Contacto({ horario, ancho }: { horario: HorarioLocal; ancho: boolean }) {
  return (
    <View style={[styles.cuadros, ancho && styles.cuadrosAncho]}>
      <Cuadro icono="time-outline" titulo="Horarios" ancho={ancho}>
        <Text style={styles.fuerte}>{LOCAL.diasAtencion}</Text>
        <Text style={styles.horas}>
          {horario.apertura} a {horario.cierre}
        </Text>
        <Text style={styles.nota}>Los feriados puede variar.</Text>
      </Cuadro>

      <View style={[styles.cuadroMapa, ancho ? styles.cuadroAncho : { aspectRatio: 1 }]}>
        <View style={styles.mapa}>
          <MapaGoogle direccion={LOCAL.direccionMapa} />
        </View>
        <View style={styles.ubicacion}>
          <View>
            <Text accessibilityRole="header" style={styles.ubicacionTitulo}>
              Ubicación
            </Text>
            <Text style={styles.nota}>
              {LOCAL.calle}, {LOCAL.localidad.split(',').slice(0, 2).join(',')}
            </Text>
          </View>
          <View style={styles.ubicacionBotones}>
            <Button
              label="Ver en Maps"
              variante="contorno"
              icono={<Ionicons name="map-outline" size={18} color={colors.acento} />}
              onPress={() => void Linking.openURL(urlGoogleMaps(LOCAL.direccionMapa))}
              style={styles.ubicacionBoton}
            />
            <Button
              label="Cómo llegar"
              icono={<Ionicons name="navigate-outline" size={18} color={colors.sobreAcento} />}
              onPress={() => void Linking.openURL(COMO_LLEGAR)}
              style={styles.ubicacionBoton}
            />
          </View>
        </View>
      </View>

      <Cuadro icono="call-outline" titulo="Contacto" ancho={ancho}>
        <Text style={styles.texto}>Consultas, catering y eventos.</Text>
        {LOCAL.whatsapps.map((w) => (
          <Button
            key={w.numero}
            label={w.etiqueta}
            variante="contorno"
            icono={<Ionicons name="logo-whatsapp" size={20} color={colors.acento} />}
            onPress={() => void Linking.openURL(whatsappUrl(w.numero))}
            style={{ paddingHorizontal: spacing.md }}
          />
        ))}
      </Cuadro>
    </View>
  );
}

interface CuadroProps {
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  ancho: boolean;
  children: ReactNode;
}

function Cuadro({ icono, titulo, ancho, children }: CuadroProps) {
  return (
    <View style={[styles.cuadro, ancho && styles.cuadroAncho]}>
      <Ionicons name={icono} size={40} color={colors.acento} />
      <Text accessibilityRole="header" style={styles.titulo}>
        {titulo}
      </Text>
      <View style={styles.linea} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  cuadros: { gap: 20, width: '100%', maxWidth: 460, alignSelf: 'center' },
  cuadrosAncho: { flexDirection: 'row', maxWidth: '100%' },
  cuadro: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 32,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  cuadroAncho: { flexGrow: 1, flexShrink: 1, flexBasis: '31%', minWidth: 0, minHeight: 352 },
  cuadroMapa: {
    overflow: 'hidden',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  mapa: { flex: 1, minHeight: 0 },
  ubicacion: { gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, borderTopWidth: 1, borderTopColor: colors.borderStrong },
  ubicacionTitulo: { color: colors.textPrimary, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  ubicacionBotones: { flexDirection: 'row', gap: 8 },
  ubicacionBoton: { flex: 1, paddingHorizontal: 8 },
  titulo: { color: colors.textPrimary, fontSize: 22, fontWeight: '700' },
  linea: { width: 56, height: 2, backgroundColor: colors.acento },
  fuerte: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  horas: { color: colors.acento, fontSize: 20, fontWeight: '700' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  nota: { color: colors.textSecondary, fontSize: 14 },
});
