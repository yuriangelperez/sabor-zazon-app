import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { Producto } from '@sabor/types';
import { colors, fuenteImagen, QuantityStepper, radii, spacing, Text } from '@sabor/ui';
import { comoItem, cuantosMas, formatPrice, opcionesPorDefecto, precioConDescuento } from '@sabor/utils';

import { useCarritoStore } from '../stores/useCarritoStore';
import { useStockStore } from '../stores/useStockStore';

// Desde acá se avisa cuántos quedan.
const QUEDAN_POCOS = 5;

interface ProductCardProps {
  producto: Producto;
}

// Tarjeta del menú con agregado rápido "-3+ → Agregar" (RF-03).
// Los combos no se agregan desde acá: llevan al detalle para elegir (RF-04).
export function ProductCard({ producto }: ProductCardProps) {
  const agregarItem = useCarritoStore((s) => s.agregarItem);
  const enCarrito = useCarritoStore((s) => s.items);
  const stock = useStockStore((s) => s.stock);
  const [elegida, setCantidad] = useState(1);
  const [agregado, setAgregado] = useState(false);

  useEffect(() => {
    if (!agregado) return;
    const t = setTimeout(() => setAgregado(false), 1400);
    return () => clearTimeout(t);
  }, [agregado]);

  // De un combo, lo que lleva siempre; el resto depende de lo que se elija.
  const item = comoItem(producto, opcionesPorDefecto(producto));
  const quedan = cuantosMas(item, enCarrito, stock);
  const agotado = producto.agotado || cuantosMas(item, [], stock) === 0;
  const disponible = !agotado && quedan > 0;
  const cantidad = Math.max(1, Math.min(elegida, quedan));
  const precioFinal = precioConDescuento(producto);
  const tieneDescuento = (producto.descuentoPorcentaje ?? 0) > 0;

  const verDetalle = () => router.push(`/producto/${producto.id}`);

  const onAgregar = () => {
    if (producto.esCombo) {
      verDetalle();
      return;
    }
    agregarItem({ producto, cantidad, opciones: opcionesPorDefecto(producto) });
    setCantidad(1);
    setAgregado(true);
  };

  return (
    <Pressable
      accessibilityLabel={`Ver ${producto.nombre}`}
      onPress={verDetalle}
      style={[styles.card, agotado && styles.cardAgotada]}
    >
      <Image source={fuenteImagen(producto.imagen)} style={styles.imagen} />

      <View style={styles.info}>
        <Text style={styles.nombre} numberOfLines={2}>
          {producto.nombre}
        </Text>
        <Text style={styles.descripcion} numberOfLines={2}>
          {producto.descripcion}
        </Text>

        <View style={styles.precios}>
          <Text style={styles.precio}>{formatPrice(precioFinal)}</Text>
          {tieneDescuento ? <Text style={styles.precioOriginal}>{formatPrice(producto.precio)}</Text> : null}
          {disponible && quedan <= QUEDAN_POCOS ? (
            <Text style={styles.quedan}>{quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`}</Text>
          ) : null}
        </View>

        <View style={styles.acciones}>
          {!producto.esCombo && (disponible || agotado) ? (
            <QuantityStepper value={cantidad} onChange={setCantidad} min={1} max={quedan} size="sm" disabled={!disponible} />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={producto.esCombo ? `Armar ${producto.nombre}` : `Agregar ${producto.nombre}`}
            disabled={!disponible}
            onPress={onAgregar}
            style={[styles.boton, agregado && styles.botonAgregado, !disponible && styles.botonDeshabilitado]}
          >
            {producto.esCombo && disponible ? <Ionicons name="fast-food-outline" size={18} color={colors.sobreAcento} /> : null}
            {agregado ? <Ionicons name="checkmark" size={16} color={colors.sobreAcento} /> : null}
            <Text style={styles.botonTexto}>
              {agotado ? 'Agotado' : agregado ? 'Agregado' : !disponible ? 'No queda más' : producto.esCombo ? 'Armar combo' : 'Agregar'}
            </Text>
          </Pressable>
        </View>
      </View>

      {tieneDescuento ? (
        <View style={styles.badge}>
          <Text style={styles.badgeTexto}>-{producto.descuentoPorcentaje}%</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexDirection: 'row',
    gap: 14,
    padding: 10,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardAgotada: { opacity: 0.55 },
  imagen: { width: 116, height: 116, borderRadius: radii.sm, backgroundColor: colors.surfaceAlt },
  info: { flex: 1, justifyContent: 'space-between', gap: 4 },
  nombre: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  descripcion: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  precios: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  precio: { color: colors.acento, fontSize: 17, fontWeight: '700' },
  precioOriginal: { color: colors.textMuted, fontSize: 13, textDecorationLine: 'line-through' },
  quedan: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  acciones: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 6,
  },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    backgroundColor: colors.acento,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
  },
  botonAgregado: { backgroundColor: colors.success },
  botonDeshabilitado: { backgroundColor: colors.textMuted },
  botonTexto: { color: colors.sobreAcento, fontWeight: '700', fontSize: 14 },
  badge: {
    position: 'absolute',
    top: spacing.sm + 6,
    left: spacing.sm + 6,
    backgroundColor: colors.rojo,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  badgeTexto: { color: colors.textPrimary, fontSize: 12, fontWeight: '800' },
});
