import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ImagenProducto, Producto, Relleno } from '@sabor/types';
import { acentoAlpha, Button, colors, fuenteImagen, radii, spacing, Text } from '@sabor/ui';
import { formatPrice, opcionesPorDefecto, precioConDescuento } from '@sabor/utils';

import { USAR_DRIVER_NATIVO } from '../../constants/animacion';
import { useMovimientoReducido } from '../../hooks/useMovimientoReducido';
import { useCarritoStore } from '../../stores/useCarritoStore';
import { IconoComida, type NombreIconoComida } from '../IconoComida';

type Pieza = 'arepa' | 'empanada';

// El relleno principal es el primero de esta lista que tenga el producto.
const PRINCIPALES: { id: Relleno; label: string }[] = [
  { id: 'carne', label: 'Carne' },
  { id: 'pollo', label: 'Pollo' },
  { id: 'porotos', label: 'Porotos' },
  { id: 'queso', label: 'Queso' },
];

const principalDe = (p: Producto) => PRINCIPALES.find((r) => p.rellenos?.includes(r.id))?.id;

function acompanado(p: Producto): string {
  const resto = (p.rellenos ?? []).filter((r) => r !== principalDe(p));
  return resto.length === 0 ? 'Solo' : `Con ${[...resto].sort((a, b) => (a === 'queso' ? 1 : b === 'queso' ? -1 : 0)).join(' y ')}`;
}

// Arma una arepa o empanada eligiendo el relleno. Solo ofrece combinaciones
// que existen como producto, así el precio y el stock son siempre los reales.
export function ArmaTuArepa({ productos, ancho }: { productos: Producto[]; ancho: boolean }) {
  const agregarItem = useCarritoStore((s) => s.agregarItem);
  const [pieza, setPieza] = useState<Pieza>('arepa');
  const [principal, setPrincipal] = useState<Relleno>('carne');
  const [productoId, setProductoId] = useState<string | null>(null);
  const [coccionId, setCoccionId] = useState<string | null>(null);
  const [agregado, setAgregado] = useState(false);

  const dePieza = useMemo(
    () => productos.filter((p) => p.categoriaBase === pieza && !p.esCombo && !p.agotado && principalDe(p)),
    [productos, pieza]
  );
  const principales = PRINCIPALES.filter((r) => dePieza.some((p) => principalDe(p) === r.id));
  const principalActual = principales.some((r) => r.id === principal) ? principal : principales[0]?.id;
  const variantes = dePieza
    .filter((p) => principalDe(p) === principalActual)
    .sort((a, b) => (a.rellenos?.length ?? 0) - (b.rellenos?.length ?? 0));
  const producto = variantes.find((p) => p.id === productoId) ?? variantes[0];
  const coccion = producto?.gruposOpciones?.find((g) => g.id === 'coccion');
  const coccionActual = coccion?.opciones.find((o) => o.id === coccionId && !o.agotado) ?? coccion?.opciones.find((o) => !o.agotado);

  useEffect(() => {
    if (!agregado) return;
    const t = setTimeout(() => setAgregado(false), 1600);
    return () => clearTimeout(t);
  }, [agregado]);

  if (!producto) return null;

  const agregar = () => {
    const opciones = opcionesPorDefecto(producto).map((o) =>
      coccion && coccionActual && o.grupoId === coccion.id
        ? { ...o, opcionId: coccionActual.id, nombre: coccionActual.nombre, precioAdicional: coccionActual.precioAdicional }
        : o
    );
    agregarItem({ producto, cantidad: 1, opciones });
    setAgregado(true);
  };

  return (
    <View style={[styles.partes, ancho && styles.partesAncho]}>
      <View style={ancho ? styles.mitad : undefined}>
        <MazoFotos imagen={producto.imagen} nombre={producto.nombre} />
      </View>
      <View style={[styles.opciones, ancho && styles.mitad]}>
        <Text accessibilityRole="header" style={styles.titulo}>
          Armá tu arepa o empanada
        </Text>
        <View style={styles.fila}>
          <Opcion etiqueta="Arepa" comida="arepa" elegida={pieza === 'arepa'} onPress={() => setPieza('arepa')} />
          <Opcion etiqueta="Empanada" comida="empanada" elegida={pieza === 'empanada'} onPress={() => setPieza('empanada')} />
        </View>
        <Grupo titulo="Relleno principal">
          {principales.map((r) => (
            <Opcion
              key={r.id}
              etiqueta={r.label}
              comida={r.id}
              elegida={principalActual === r.id}
              onPress={() => {
                setPrincipal(r.id);
                setProductoId(null);
              }}
            />
          ))}
        </Grupo>
        <Grupo titulo="Cómo la querés">
          {variantes.map((p) => (
            <Opcion key={p.id} etiqueta={acompanado(p)} elegida={p.id === producto.id} onPress={() => setProductoId(p.id)} />
          ))}
        </Grupo>
        {coccion ? (
          <Grupo titulo="Cocción">
            {coccion.opciones
              .filter((o) => !o.agotado)
              .map((o) => (
                <Opcion key={o.id} etiqueta={o.nombre} elegida={coccionActual?.id === o.id} onPress={() => setCoccionId(o.id)} />
              ))}
          </Grupo>
        ) : null}
        <View style={styles.resumen} accessibilityLiveRegion="polite">
          <View style={{ flex: 1 }}>
            <Text style={styles.nombre}>{producto.nombre}</Text>
            <Text style={styles.descripcion}>{producto.descripcion}</Text>
          </View>
          <Text style={styles.precio}>{formatPrice(precioConDescuento(producto) + (coccionActual?.precioAdicional ?? 0))}</Text>
        </View>
        <Button
          label={agregado ? 'Agregada' : 'Agregar a mi pedido'}
          onPress={agregar}
          icono={<Ionicons name={agregado ? 'checkmark' : 'bag-handle-outline'} size={20} color={colors.sobreAcento} />}
        />
      </View>
    </View>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.grupoTitulo}>{titulo}</Text>
      <View style={styles.fila}>{children}</View>
    </View>
  );
}

interface OpcionProps {
  etiqueta: string;
  comida?: NombreIconoComida;
  elegida: boolean;
  onPress: () => void;
}

function Opcion({ etiqueta, comida, elegida, onPress }: OpcionProps) {
  const color = elegida ? colors.acento : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: elegida }}
      onPress={onPress}
      style={[styles.opcion, elegida && styles.opcionElegida]}
    >
      {comida ? <IconoComida nombre={comida} size={18} color={color} /> : null}
      <Text style={[styles.opcionTexto, { color }]}>{etiqueta}</Text>
    </Pressable>
  );
}

// Fotos como un mazo de cartas: la nueva sale de atrás y se apoya encima.
function MazoFotos({ imagen, nombre }: { imagen: ImagenProducto; nombre: string }) {
  const quieto = useMovimientoReducido();
  const [mazo, setMazo] = useState<{ arriba: ImagenProducto; abajo: ImagenProducto | null }>({ arriba: imagen, abajo: null });
  const entrada = useRef(new Animated.Value(1)).current;

  if (mazo.arriba !== imagen) setMazo({ arriba: imagen, abajo: mazo.arriba });

  useEffect(() => {
    if (quieto || mazo.abajo === null) {
      entrada.setValue(1);
      return;
    }
    entrada.setValue(0);
    const animacion = Animated.timing(entrada, {
      toValue: 1,
      duration: 620,
      easing: Easing.bezier(0.3, 0.7, 0.2, 1),
      useNativeDriver: USAR_DRIVER_NATIVO,
    });
    animacion.start();
    return () => animacion.stop();
  }, [mazo, quieto, entrada]);

  return (
    <View style={styles.mazo} accessible accessibilityRole="image" accessibilityLabel={nombre}>
      {mazo.abajo !== null ? (
        <View style={[styles.carta, styles.cartaAbajo]}>
          <Image source={fuenteImagen(mazo.abajo)} style={styles.foto} />
        </View>
      ) : null}
      <Animated.View
        key={String(mazo.arriba)}
        style={[
          styles.carta,
          { borderColor: acentoAlpha(0.7) },
          {
            opacity: entrada.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
            transform: [
              { translateX: entrada.interpolate({ inputRange: [0, 1], outputRange: [-150, 0] }) },
              { rotate: entrada.interpolate({ inputRange: [0, 1], outputRange: ['-13deg', '-3deg'] }) },
              { scale: entrada.interpolate({ inputRange: [0, 1], outputRange: [0.95, 0.94] }) },
            ],
          },
        ]}
      >
        <Image source={fuenteImagen(mazo.arriba)} style={styles.foto} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  partes: { gap: 28 },
  partesAncho: { flexDirection: 'row', alignItems: 'center', gap: 56 },
  mitad: { flex: 1, minWidth: 0 },
  opciones: { gap: 22 },
  titulo: { color: colors.acento, fontSize: 30, lineHeight: 38, fontWeight: '700' },
  grupoTitulo: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  opcion: {
    minHeight: 46,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  opcionElegida: { borderColor: colors.acento, backgroundColor: acentoAlpha(0.12) },
  opcionTexto: { fontSize: 15, fontWeight: '600' },
  resumen: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
  },
  nombre: { color: colors.textPrimary, fontSize: 19, fontWeight: '700' },
  descripcion: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  precio: { color: colors.acento, fontSize: 20, fontWeight: '700' },
  mazo: { width: '100%', maxWidth: 520, aspectRatio: 1, alignSelf: 'center' },
  carta: {
    ...StyleSheet.absoluteFill,
    padding: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: '#1a1a1d',
    boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
  },
  cartaAbajo: { opacity: 0.6, transform: [{ translateX: 14 }, { rotate: '5deg' }, { scale: 0.9 }] },
  foto: { width: '100%', height: '100%', borderRadius: 14 },
});
