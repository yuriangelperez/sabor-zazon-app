import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, Recargar, spacing, Text } from '@sabor/ui';
import { textoFaltanSellos, TITULO_CUPON } from '@sabor/utils';

import { useProductos } from '../../hooks/useProductos';
import { useCuentaStore } from '../../stores/useCuentaStore';
import { BotonPedido } from '../BotonPedido';
import { CarritoFlotante } from '../CarritoFlotante';
import { Contenedor } from '../Contenedor';
import { Encabezado } from '../Encabezado';
import { EstadoLocalBanner } from '../EstadoLocalBanner';
import { PedidoEnCursoBanner } from '../PedidoEnCursoBanner';
import { MenuPorCategoria } from './MenuPorCategoria';

// Inicio de la app instalada: directo al menú, con los sellos a mano.
export function InicioApp() {
  const { productos, cargando, error, refrescar } = useProductos();
  const cuenta = useCuentaStore((s) => s.cuenta);
  const nombre = cuenta?.nombre?.split(' ')[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Encabezado titulo={nombre ? `Hola, ${nombre}` : 'Sabor y Sazón'} derecha={<BotonPedido />} />
      <View style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 110 }} refreshControl={<Recargar />}>
          <EstadoLocalBanner />
          <PedidoEnCursoBanner style={{ paddingTop: spacing.md }} />
          <Contenedor style={styles.contenido}>
            {cuenta ? (
              <Pressable accessibilityRole="button" onPress={() => router.replace('/sellos')} style={styles.sellos}>
                <Ionicons name="gift-outline" size={26} color={colors.acento} />
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={styles.sellosTexto}>
                    {cuenta.cupones[0]
                      ? `Tenés un cupón: ${TITULO_CUPON[cuenta.cupones[0].tipo].toLowerCase()}`
                      : textoFaltanSellos(cuenta.sellos, cuenta.sellosPorTarjeta, cuenta.premio)}
                  </Text>
                  <View style={styles.avance}>
                    {Array.from({ length: cuenta.sellosPorTarjeta }, (_, i) => (
                      <View key={i} style={[styles.tramo, i < cuenta.sellos && { backgroundColor: colors.acento }]} />
                    ))}
                  </View>
                </View>
              </Pressable>
            ) : null}
            <MenuPorCategoria productos={productos} cargando={cargando} error={error} onReintentar={refrescar} />
          </Contenedor>
        </ScrollView>
        <CarritoFlotante />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingTop: spacing.md, gap: spacing.md },
  sellos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  sellosTexto: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  avance: { flexDirection: 'row', gap: 5 },
  tramo: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#3f3f46' },
});
