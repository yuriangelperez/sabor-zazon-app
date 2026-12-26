import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { usePedidosEnVivoStore } from '../stores/usePedidosEnVivo';

// RF-11: alerta de pedido nuevo, en cualquier pantalla. Queda hasta que lo abren,
// lo aceptan o la silencian (el pedido sigue por aceptar).
export function AvisoNuevoPedido() {
  const numero = usePedidosEnVivoStore((s) => s.ultimoNuevo);
  const pedido = usePedidosEnVivoStore((s) => s.pedidos.find((p) => p.numero === s.ultimoNuevo));
  const descartar = usePedidosEnVivoStore((s) => s.descartarAviso);
  const insets = useSafeAreaInsets();
  const campana = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (numero == null) return;
    const ir = (toValue: number) => Animated.timing(campana, { toValue, duration: 110, useNativeDriver: true });
    const animacion = Animated.loop(Animated.sequence([ir(1), ir(-1), ir(1), ir(-1), ir(0), Animated.delay(550)]));
    animacion.start();
    return () => animacion.stop();
  }, [numero, campana]);

  if (numero == null) return null;

  return (
    <View style={[styles.contenedor, { top: insets.top + 16 }]}>
      <View accessibilityRole="alert" style={styles.aviso}>
        <View style={styles.fila}>
        <Animated.View style={{ transform: [{ rotate: campana.interpolate({ inputRange: [-1, 1], outputRange: ['-16deg', '16deg'] }) }] }}>
          <Ionicons name="notifications-outline" size={26} color="#09090B" />
        </Animated.View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.titulo}>¡Pedido nuevo #{numero}!</Text>
          {pedido ? (
            <Text style={styles.detalle} numberOfLines={1}>
              {pedido.nombreCliente}, {pedido.metodoEntrega === 'delivery' ? 'delivery' : 'retiro'}, {formatPrice(pedido.total)}
            </Text>
          ) : null}
        </View>
        </View>
        <View style={styles.botones}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Silenciar el aviso del pedido ${numero}`}
            onPress={descartar}
            style={[styles.boton, styles.silenciar]}
          >
            <Ionicons name="volume-mute-outline" size={19} color="#09090B" />
            <Text style={styles.silenciarTexto}>Silenciar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ver el pedido ${numero}`}
            onPress={() => {
              descartar();
              router.navigate('/');
            }}
            style={[styles.boton, styles.ver]}
          >
            <Text style={styles.verTexto}>Ver el pedido</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { position: 'absolute', left: 12, right: 12, alignItems: 'center', pointerEvents: 'box-none' },
  aviso: {
    width: '100%',
    maxWidth: 460,
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.acento,
    boxShadow: '0px 18px 44px rgba(0,0,0,0.65)',
  },
  titulo: { color: '#09090B', fontSize: 17, lineHeight: 23, fontWeight: '700' },
  detalle: { color: '#09090B', fontSize: 15, lineHeight: 20 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  botones: { flexDirection: 'row', gap: 10 },
  boton: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9 },
  silenciar: { borderWidth: 1.5, borderColor: '#09090B' },
  silenciarTexto: { color: '#09090B', fontSize: 15, fontWeight: '700' },
  ver: { backgroundColor: '#09090B' },
  verTexto: { color: colors.acento, fontSize: 15, fontWeight: '700' },
});
