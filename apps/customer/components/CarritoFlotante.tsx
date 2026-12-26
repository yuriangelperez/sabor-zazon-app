import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, Text } from '@sabor/ui';

import { USAR_DRIVER_NATIVO } from '../constants/animacion';
import { useMovimientoReducido } from '../hooks/useMovimientoReducido';
import { selectCantidadTotal, useCarritoStore } from '../stores/useCarritoStore';

// Círculo flotante con el carrito y la cantidad: aparece al agregar el
// primer producto y salta cada vez que se suma algo.
export function CarritoFlotante() {
  const cantidad = useCarritoStore(selectCantidadTotal);
  const insets = useSafeAreaInsets();
  const quieto = useMovimientoReducido();
  const salto = useRef(new Animated.Value(0)).current;
  const anterior = useRef(cantidad);

  useEffect(() => {
    const sumo = cantidad > anterior.current;
    anterior.current = cantidad;
    if (!sumo || quieto) return;
    salto.setValue(0);
    const animacion = Animated.sequence([
      Animated.timing(salto, { toValue: 1, duration: 180, useNativeDriver: USAR_DRIVER_NATIVO }),
      Animated.spring(salto, { toValue: 0, friction: 4, tension: 120, useNativeDriver: USAR_DRIVER_NATIVO }),
    ]);
    animacion.start();
    return () => animacion.stop();
  }, [cantidad, quieto, salto]);

  if (cantidad === 0) return null;

  return (
    <View style={[styles.lugar, { bottom: insets.bottom + 24 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver pedido, ${cantidad} ${cantidad === 1 ? 'producto' : 'productos'}`}
        onPress={() => router.push('/carrito')}
        style={styles.circulo}
      >
        <Animated.View
          style={{ transform: [{ translateY: salto.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }}
        >
          <Ionicons name="cart-outline" size={28} color={colors.background} />
        </Animated.View>
        <View style={styles.cantidad}>
          <Text style={styles.cantidadTexto}>{cantidad > 99 ? '99+' : cantidad}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  lugar: { position: 'absolute', right: 24, zIndex: 25 },
  circulo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.acento,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 28px rgba(0,0,0,0.6)',
  },
  cantidad: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 26,
    height: 26,
    paddingHorizontal: 5,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.acento,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cantidadTexto: { color: colors.acento, fontSize: 13, lineHeight: 18, fontWeight: '700' },
});
