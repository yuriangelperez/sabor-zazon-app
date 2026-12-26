import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { mensajeError, pausarRecepcion } from '@sabor/api-client';
import { colors, radii, spacing, Switch, Text } from '@sabor/ui';
import { estaAbierto, pausaVigente } from '@sabor/utils';

import { ANCHO_BARRA_LATERAL } from '../constants/panel';
import { useLocalStore } from '../stores/useLocalStore';

// Encabezado de cada sección: el título y el interruptor para abrir o cerrar
// el local. En las pantallas de adentro, la flecha para volver.
export function CabezalPanel({ titulo, onVolver }: { titulo?: string; onVolver?: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const angosto = width < ANCHO_BARRA_LATERAL;

  return (
    <View style={[styles.barra, { paddingTop: insets.top + spacing.sm }]}>
      {onVolver ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onVolver} style={styles.icono}>
          <Ionicons name="chevron-back" size={24} color={colors.acento} />
        </Pressable>
      ) : null}
      <Text style={[styles.titulo, angosto && { fontSize: 20 }]} numberOfLines={1} accessibilityRole="header">
        {titulo}
      </Text>
      {onVolver ? null : (
        <>
          {angosto ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Ajustes"
              onPress={() => router.navigate('/ajustes')}
              style={styles.icono}
            >
              <Ionicons name="settings-outline" size={22} color={colors.textSecondary} />
            </Pressable>
          ) : null}
          <LocalAbierto corto={angosto} />
        </>
      )}
    </View>
  );
}

function LocalAbierto({ corto }: { corto: boolean }) {
  const { config, cargar } = useLocalStore();
  const [error, setError] = useState<string | null>(null);
  if (!config) return null;

  const cerradoAMano = pausaVigente(config);
  const abierto = !cerradoAMano && estaAbierto({ apertura: config.horarioApertura, cierre: config.horarioCierre });
  const texto = abierto ? 'Abierto' : cerradoAMano ? 'Cerrado' : `Abre ${config.horarioApertura}`;

  const cambiar = async (recibir: boolean) => {
    setError(null);
    try {
      await pausarRecepcion(!recibir);
      await cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  return (
    <View style={styles.local}>
      <Text style={[styles.localTexto, error != null && { color: colors.danger }]} numberOfLines={1}>
        {error ? 'No se guardó' : corto ? texto : `Local ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`}
      </Text>
      <Switch
        accessibilityLabel="Recibir pedidos"
        value={!cerradoAMano}
        onValueChange={(v) => void cambiar(v)}
        trackColor={{ true: colors.acento, false: colors.danger }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 24, fontWeight: '700' },
  icono: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  local: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  localTexto: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
});
