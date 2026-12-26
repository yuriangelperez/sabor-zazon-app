import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ImagenProducto, Producto, Relleno } from '@sabor/types';
import { Button, colors, fuenteImagen, radii, spacing, Text } from '@sabor/ui';
import { comoItem, cuantosMas, formatPrice, opcionesPorDefecto, precioConDescuento } from '@sabor/utils';

import { USAR_DRIVER_NATIVO } from '../../constants/animacion';
import { useMovimientoReducido } from '../../hooks/useMovimientoReducido';
import { useCarritoStore } from '../../stores/useCarritoStore';
import { useStockStore } from '../../stores/useStockStore';
import { IconoComida, type NombreIconoComida } from '../IconoComida';
import { Opcion } from '../Opcion';

type Pieza = 'arepa' | 'empanada';

// El relleno principal es el primero de esta lista que tenga el producto.
const PRINCIPALES: { id: Relleno; label: string }[] = [
  { id: 'carne', label: 'Carne' },
  { id: 'pollo', label: 'Pollo' },
  { id: 'porotos', label: 'Porotos' },
  { id: 'queso', label: 'Queso' },
];

const comida = (nombre: NombreIconoComida) => (color: string) => <IconoComida nombre={nombre} size={18} color={color} />;

const principalDe = (p: Producto) => PRINCIPALES.find((r) => p.rellenos?.includes(r.id))?.id;

function acompanado(p: Producto): string {
  const resto = (p.rellenos ?? []).filter((r) => r !== principalDe(p));
  return resto.length === 0 ? 'Sola' : `Con ${[...resto].sort((a, b) => (a === 'queso' ? -1 : b === 'queso' ? 1 : 0)).join(' y ')}`;
}

// Arma una arepa o empanada eligiendo el relleno. Solo ofrece combinaciones
// que existen como producto, así el precio y el stock son siempre los reales.
export function ArmaTuArepa({ productos, ancho, tamanoTitulo }: { productos: Producto[]; ancho: boolean; tamanoTitulo: number }) {
  const agregarItem = useCarritoStore((s) => s.agregarItem);
  const enCarrito = useCarritoStore((s) => s.items);
  const stock = useStockStore((s) => s.stock);
  const [pieza, setPieza] = useState<Pieza>('arepa');
  const [principal, setPrincipal] = useState<Relleno>('carne');
  const [productoId, setProductoId] = useState<string | null>(null);
  const [tocado, setTocado] = useState(false);
  const [coccionId, setCoccionId] = useState<string | null>(null);
  const [agregado, setAgregado] = useState(false);

  const dePieza = useMemo(
    () => productos.filter((p) => p.categoriaBase === pieza && !p.esCombo && !p.agotado && principalDe(p)),
    [productos, pieza]
  );
  // Las fotos del mazo son las de todo lo que se puede armar.
  const fotos = useMemo(
    () => productos.filter((p) => (p.categoriaBase === 'arepa' || p.categoriaBase === 'empanada') && !p.esCombo).map((p) => p.imagen),
    [productos]
  );
  const principales = PRINCIPALES.filter((r) => dePieza.some((p) => principalDe(p) === r.id));
  const principalActual = principales.some((r) => r.id === principal) ? principal : principales[0]?.id;
  const variantes = dePieza
    .filter((p) => principalDe(p) === principalActual)
    .sort((a, b) => (a.rellenos?.length ?? 0) - (b.rellenos?.length ?? 0));
  const producto = variantes.find((p) => p.id === productoId) ?? (tocado ? variantes[0] : variantes.find((p) => p.rellenos?.length === 2) ?? variantes[0]);
  const coccion = producto?.gruposOpciones?.find((g) => g.id === 'coccion');
  const coccionActual = coccion?.opciones.find((o) => o.id === coccionId && !o.agotado) ?? coccion?.opciones.find((o) => !o.agotado);

  useEffect(() => {
    if (!agregado) return;
    const t = setTimeout(() => setAgregado(false), 1600);
    return () => clearTimeout(t);
  }, [agregado]);

  if (!producto) return null;

  const quedan = cuantosMas(comoItem(producto, []), enCarrito, stock);

  const elegirPieza = (nueva: Pieza) => {
    setPieza(nueva);
    setProductoId(null);
    setTocado(true);
  };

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
        <MazoFotos imagen={producto.imagen} otras={fotos} nombre={producto.nombre} />
      </View>
      <View style={[styles.opciones, ancho && styles.mitad]}>
        <Text accessibilityRole="header" style={[styles.titulo, { fontSize: tamanoTitulo, lineHeight: tamanoTitulo * 1.2 }]}>
          Armá tu arepa o empanada
        </Text>
        <View style={styles.fila}>
          <Opcion etiqueta="Arepa" icono={comida('arepa')} elegida={pieza === 'arepa'} onPress={() => elegirPieza('arepa')} />
          <Opcion etiqueta="Empanada" icono={comida('empanada')} elegida={pieza === 'empanada'} onPress={() => elegirPieza('empanada')} />
        </View>
        <Grupo titulo="Relleno principal">
          {principales.map((r) => (
            <Opcion
              key={r.id}
              etiqueta={r.label}
              icono={comida(r.id)}
              elegida={principalActual === r.id}
              onPress={() => {
                setPrincipal(r.id);
                setTocado(true);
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
                <Opcion
                  key={o.id}
                  etiqueta={o.nombre}
                  icono={(color) => <Ionicons name={/frit/i.test(o.nombre) ? 'water-outline' : 'flame-outline'} size={18} color={color} />}
                  elegida={coccionActual?.id === o.id}
                  onPress={() => setCoccionId(o.id)}
                />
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
          label={agregado ? 'Agregada' : quedan === 0 ? 'No queda más' : 'Agregar a mi pedido'}
          onPress={agregar}
          disabled={quedan === 0}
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

// Cómo queda cada carta según su lugar en el mazo: arriba, dos asomando y el
// resto escondidas.
const PUESTOS = { x: [0, 0.04, -0.04, 0], y: [0, 0.01, 0.01, 0], giro: ['0deg', '5deg', '-5deg', '0deg'], escala: [1, 0.95, 0.93, 0.88] };

// Fotos como un mazo de cartas: la nueva sale de atrás y se apoya encima.
function MazoFotos({ imagen, otras, nombre }: { imagen: ImagenProducto; otras: ImagenProducto[]; nombre: string }) {
  const quieto = useMovimientoReducido();
  const [lado, setLado] = useState(0);
  const [mazo, setMazo] = useState(() => [...new Set([imagen, ...otras])]);
  const [movido, setMovido] = useState(false);

  if (mazo[0] !== imagen) {
    setMazo([imagen, ...mazo.filter((m) => m !== imagen)]);
    setMovido(true);
  }

  // Siempre en el mismo orden, así cada carta conserva su foto al moverse.
  const cartas = [...mazo].sort((a, b) => String(a).localeCompare(String(b)));

  return (
    <View
      style={styles.mazo}
      accessible
      accessibilityRole="image"
      accessibilityLabel={nombre}
      onLayout={(e) => setLado(e.nativeEvent.layout.width)}
    >
      {cartas.map((m) => (
        <Carta key={String(m)} imagen={m} lugar={mazo.indexOf(m)} lado={lado} animar={movido && !quieto} />
      ))}
    </View>
  );
}

const TIEMPO_CARTA = { useNativeDriver: USAR_DRIVER_NATIVO };

function Carta({ imagen, lugar, lado, animar }: { imagen: ImagenProducto; lugar: number; lado: number; animar: boolean }) {
  const arriba = lugar === 0;
  const puesto = Math.min(lugar, 3);
  const posicion = useRef(new Animated.Value(puesto)).current;
  const salida = useRef(new Animated.Value(1)).current;
  const [encima, setEncima] = useState(true);

  useEffect(() => {
    if (!animar) {
      posicion.setValue(puesto);
      return;
    }
    if (!arriba) {
      const animacion = Animated.timing(posicion, { toValue: puesto, duration: 600, easing: Easing.bezier(0.3, 0.7, 0.2, 1), ...TIEMPO_CARTA });
      animacion.start();
      return () => animacion.stop();
    }
    // Sale por el costado desde atrás y, a mitad de camino, pasa adelante.
    posicion.setValue(0);
    salida.setValue(0);
    setEncima(false);
    const animacion = Animated.timing(salida, { toValue: 1, duration: 800, easing: Easing.bezier(0.4, 0.1, 0.2, 1), ...TIEMPO_CARTA });
    animacion.start();
    const paso = setTimeout(() => setEncima(true), 300);
    return () => {
      clearTimeout(paso);
      setEncima(true);
      animacion.stop();
      salida.setValue(1);
    };
  }, [animar, arriba, posicion, puesto, salida]);

  const LUGARES = [0, 1, 2, 3];
  const SALIDA = [0, 0.44, 1];
  return (
    <Animated.View
      style={[
        styles.carta,
        arriba && { borderColor: colors.acento },
        {
          zIndex: arriba && !encima ? 1 : 20 - lugar,
          opacity: arriba
            ? salida.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] })
            : posicion.interpolate({ inputRange: [0, 2, 3], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: posicion.interpolate({ inputRange: LUGARES, outputRange: PUESTOS.x.map((x) => x * lado) }) },
            { translateY: posicion.interpolate({ inputRange: LUGARES, outputRange: PUESTOS.y.map((y) => y * lado) }) },
            { rotate: posicion.interpolate({ inputRange: LUGARES, outputRange: PUESTOS.giro }) },
            { scale: posicion.interpolate({ inputRange: LUGARES, outputRange: PUESTOS.escala }) },
            { translateX: salida.interpolate({ inputRange: SALIDA, outputRange: [-0.04 * lado, -0.4 * lado, 0] }) },
            { translateY: salida.interpolate({ inputRange: SALIDA, outputRange: [0.01 * lado, -0.05 * lado, 0] }) },
            { rotate: salida.interpolate({ inputRange: SALIDA, outputRange: ['-5deg', '-13deg', '0deg'] }) },
            { scale: salida.interpolate({ inputRange: SALIDA, outputRange: [0.95, 0.97, 1] }) },
          ],
        },
      ]}
    >
      <Image source={fuenteImagen(imagen)} style={styles.foto} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  partes: { gap: 28 },
  partesAncho: { flexDirection: 'row', alignItems: 'center', gap: 56 },
  mitad: { flex: 1, minWidth: 0 },
  opciones: { gap: 22 },
  titulo: { color: colors.acento, fontWeight: '700' },
  grupoTitulo: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
  mazo: { width: '100%', aspectRatio: 1, isolation: 'isolate' },
  carta: {
    ...StyleSheet.absoluteFill,
    padding: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#3f3f46',
    backgroundColor: '#1a1a1d',
    boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
  },
  foto: { width: '100%', height: '100%', borderRadius: 14 },
});
