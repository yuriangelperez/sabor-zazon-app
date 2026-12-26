import { useCallback } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type { TipoCupon } from '@sabor/types';
import { Button, colors, radii, Recargar, spacing, Text } from '@sabor/ui';
import { textoFaltanSellos } from '@sabor/utils';

import { TarjetaSellos } from '../../components/TarjetaSellos';
import { useCuentaStore } from '../../stores/useCuentaStore';

const PREMIO: Record<TipoCupon, { titulo: string; detalle: string; dibujo: number; alto: number }> = {
  arepa: {
    titulo: '¡Te ganaste una arepa gratis!',
    detalle: 'De carne, pollo, queso, o porotos con queso. Se usa pidiendo también otro producto.',
    dibujo: require('../../assets/images/dibujos/arepa.png'),
    alto: 159,
  },
  tequenos: {
    titulo: '¡Te ganaste 6 tequeños gratis!',
    detalle: 'Van con tu próximo pedido.',
    dibujo: require('../../assets/images/dibujos/seis-tequenos.png'),
    alto: 125,
  },
};

export default function Sellos() {
  const cuenta = useCuentaStore((s) => s.cuenta);
  const cargar = useCuentaStore((s) => s.cargar);
  useFocusEffect(useCallback(() => void cargar().catch(() => {}), [cargar]));

  if (!cuenta) return <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />;

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={styles.contenido} refreshControl={<Recargar />}>
      {cuenta.cupones.map((c) => {
        const premio = PREMIO[c.tipo];
        return (
          <View key={c.id} style={styles.cupon}>
            <Image source={premio.dibujo} style={[styles.dibujo, { height: premio.alto }]} resizeMode="contain" />
            <Text accessibilityRole="header" style={styles.cuponTitulo}>
              {premio.titulo}
            </Text>
            <Text style={styles.cuponTexto}>{premio.detalle}</Text>
            <Button label="Usar mi cupón" onPress={() => router.replace('/')} style={{ alignSelf: 'stretch' }} />
          </View>
        );
      })}
      <TarjetaSellos cuenta={cuenta} />
      <Text style={styles.texto}>
        {textoFaltanSellos(cuenta.sellos, cuenta.sellosPorTarjeta, cuenta.premio)}. Cada pedido entregado suma uno.
      </Text>
      {cuenta.cupones.length === 0 ? <Button label="Hacer un pedido" onPress={() => router.replace('/')} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { width: '100%', maxWidth: 460, alignSelf: 'center', padding: spacing.md, paddingVertical: spacing.lg, gap: spacing.lg },
  cupon: {
    alignItems: 'center',
    gap: 10,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.acento,
    backgroundColor: colors.surface,
  },
  dibujo: { width: 170 },
  cuponTitulo: { color: colors.acento, fontSize: 22, lineHeight: 30, fontWeight: '700', textAlign: 'center' },
  cuponTexto: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  texto: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, textAlign: 'center' },
});
