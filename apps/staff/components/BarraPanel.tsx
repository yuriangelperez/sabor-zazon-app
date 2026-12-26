import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import type { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { acentoAlpha, colors, radii, spacing, Text } from '@sabor/ui';
import { quedaPoco } from '@sabor/utils';

import { COLOR_POCO } from '../constants/panel';
import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';
import { useRellenosStore } from '../stores/useRellenosStore';
import { useSesionStore } from '../stores/useSesionStore';

type BarraProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const SECCIONES: Record<string, { nombre: string; corto?: string; icono: ComponentProps<typeof Ionicons>['name'] }> = {
  tablero: { nombre: 'Tablero', icono: 'stats-chart-outline' },
  index: { nombre: 'Pedidos', icono: 'receipt-outline' },
  menu: { nombre: 'Menú', icono: 'restaurant-outline' },
  rellenos: { nombre: 'Rellenos', icono: 'layers-outline' },
  costos: { nombre: 'Costos', icono: 'wallet-outline' },
  promociones: { nombre: 'Promociones', corto: 'Promos', icono: 'megaphone-outline' },
  ajustes: { nombre: 'Ajustes', icono: 'settings-outline' },
};

// Secciones del panel: a la izquierda en la compu y abajo en el celular (ahí
// Ajustes está en el engranaje de arriba). Las de la dueña ni figuran en
// `state.routes` cuando entra recepción.
export function BarraPanel({ state, navigation, lateral }: BarraProps & { lateral: boolean }) {
  const insets = useSafeAreaInsets();
  const perfil = useSesionStore((s) => s.perfil);
  const nuevos = usePedidosEnVivoStore((s) => s.pedidos.filter((p) => p.estado === 'por_aceptar').length);
  const pocos = useRellenosStore((s) => s.rellenos.filter(quedaPoco).length);
  const actual = state.routes[state.index]?.name;

  const botones = Object.keys(SECCIONES)
    .filter((n) => state.routes.some((r) => r.name === n) && (lateral || n !== 'ajustes'))
    .map((n) => {
      const { nombre, corto, icono } = SECCIONES[n];
      const activa = actual === n || (n === 'tablero' && (actual === 'resumen' || actual === 'pedidosya'));
      const color = activa ? colors.acento : colors.textSecondary;
      const cantidad = n === 'index' ? nuevos : n === 'rellenos' ? pocos : 0;
      return (
        <Pressable
          key={n}
          accessibilityRole="tab"
          accessibilityState={{ selected: activa }}
          accessibilityLabel={cantidad ? `${nombre}, ${cantidad}` : nombre}
          onPress={() => navigation.navigate(n)}
          style={lateral ? [styles.fila, activa && { backgroundColor: acentoAlpha(0.1) }] : styles.boton}
        >
          <Ionicons name={icono} size={lateral ? 21 : 23} color={color} />
          <Text style={[lateral ? styles.filaTexto : styles.botonTexto, { color }]} numberOfLines={1}>
            {lateral ? nombre : (corto ?? nombre)}
          </Text>
          {cantidad ? (
            <View style={[styles.numero, !lateral && styles.numeroAbajo, n === 'rellenos' && { backgroundColor: COLOR_POCO }]}>
              <Text style={styles.numeroTexto}>{cantidad}</Text>
            </View>
          ) : null}
        </Pressable>
      );
    });

  if (!lateral) return <View style={[styles.abajo, { paddingBottom: insets.bottom + 6 }]}>{botones}</View>;

  return (
    <View style={[styles.lateral, { paddingTop: insets.top + 22 }]}>
      <View style={styles.marca}>
        <Image source={require('../assets/images/logo.png')} style={styles.logo} />
        <View style={{ flex: 1 }}>
          <Text style={styles.marcaNombre}>Sabor y Sazón</Text>
          <Text style={styles.marcaDetalle}>Panel del local</Text>
        </View>
      </View>
      <View style={{ gap: 4, flex: 1 }}>{botones}</View>
      <Text style={styles.marcaDetalle} numberOfLines={2}>
        {perfil?.nombre ?? perfil?.email}
        {'\n'}
        {perfil?.rol === 'dueña' ? 'Dueña' : 'Recepción'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lateral: {
    width: 224,
    paddingHorizontal: 14,
    paddingBottom: 22,
    gap: 26,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    backgroundColor: colors.background,
  },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 46, height: 46, borderRadius: 23 },
  marcaNombre: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  marcaDetalle: { color: colors.textSecondary, fontSize: 13 },
  fila: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 10 },
  filaTexto: { flex: 1, fontSize: 15, fontWeight: '600' },
  abajo: {
    flexDirection: 'row',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  boton: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2 },
  botonTexto: { fontSize: 11, fontWeight: '600' },
  numero: {
    minWidth: 22,
    height: 22,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.acento,
  },
  numeroAbajo: { position: 'absolute', top: 0, left: '50%', marginLeft: spacing.sm },
  numeroTexto: { color: colors.sobreAcento, fontSize: 12, fontWeight: '700' },
});
