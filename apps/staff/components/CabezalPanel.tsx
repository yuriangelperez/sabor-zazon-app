import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { mensajeError, pausarRecepcion } from '@sabor/api-client';
import { colors, radii, spacing, Text } from '@sabor/ui';
import { estaAbierto, pausaVigente } from '@sabor/utils';

import { LINEA, MAL, usePagina } from '../constants/panel';
import { useCompuApagada } from '../services/compuPrincipal';
import { useLocalStore } from '../stores/useLocalStore';
import { Interruptor } from './piezas';

// Encabezado de cada sección: el título y el interruptor para abrir o cerrar
// el local. En las pantallas de adentro, la flecha para volver.
export function CabezalPanel({ titulo, onVolver }: { titulo?: string; onVolver?: () => void }) {
  const insets = useSafeAreaInsets();
  const { angosta: angosto, borde } = usePagina();
  const enAjustes = usePathname().endsWith('/ajustes');

  return (
    <View style={{ backgroundColor: colors.background, paddingHorizontal: borde, paddingTop: insets.top + (angosto ? 14 : 22), paddingBottom: 14, gap: 14 }}>
      <View style={[styles.barra, !angosto && { gap: 16 }]}>
      {onVolver ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onVolver} style={styles.icono}>
          <Ionicons name="chevron-back" size={24} color={colors.acento} />
        </Pressable>
      ) : null}
      <Text style={[styles.titulo, angosto && { fontSize: 21 }]} numberOfLines={1} accessibilityRole="header">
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
              <Ionicons name="settings-outline" size={24} color={enAjustes ? colors.acento : colors.textSecondary} />
            </Pressable>
          ) : null}
          <LocalAbierto corto={angosto} />
        </>
      )}
      </View>
      {onVolver ? null : <AvisoCerrado />}
    </View>
  );
}

function LocalAbierto({ corto }: { corto: boolean }) {
  const { config, cargar } = useLocalStore();
  const compuApagada = useCompuApagada();
  const [error, setError] = useState<string | null>(null);
  if (!config) return null;

  const cerradoAMano = pausaVigente(config);
  const enHorario = estaAbierto({ apertura: config.horarioApertura, cierre: config.horarioCierre });
  const texto = cerradoAMano || (enHorario && compuApagada) ? 'Cerrado' : enHorario ? 'Abierto' : `Abre ${config.horarioApertura}`;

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
      <Interruptor etiqueta="Recibir pedidos" valor={!cerradoAMano} onCambio={(v) => void cambiar(v)} />
    </View>
  );
}

// Fuera de horario, cerrado a mano o con la compu principal apagada, en todas
// las pantallas.
function AvisoCerrado() {
  const config = useLocalStore((s) => s.config);
  const compuApagada = useCompuApagada();
  if (!config) return null;
  const abierto = !pausaVigente(config) && estaAbierto({ apertura: config.horarioApertura, cierre: config.horarioCierre });
  if (abierto && !compuApagada) return null;
  return (
    <View accessibilityLiveRegion="polite" style={styles.cerrado}>
      <Ionicons name="time-outline" size={22} color={MAL} />
      <Text style={styles.cerradoTexto}>
        {abierto ? 'La compu principal está apagada o sin el panel abierto. ' : ''}El local figura cerrado en la app y en la web. Pueden armar el pedido, pero no confirmarlo.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 1184,
  },
  cerrado: {
    maxWidth: 1184,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(242,162,154,0.5)',
    backgroundColor: '#1C1414',
  },
  cerradoTexto: { flex: 1, color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 26, fontWeight: '700' },
  icono: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  local: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    paddingRight: 8,
    paddingLeft: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: LINEA,
    backgroundColor: colors.surface,
  },
  localTexto: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
});
