import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { CategoriaBase, Producto } from '@sabor/types';
import { acentoAlpha, Button, colors, radii, spacing, Text, TextInput } from '@sabor/ui';
import { filtrarProductos, FILTROS_VACIOS, SECCIONES_MENU } from '@sabor/utils';

import { IconoComida, type NombreIconoComida } from '../IconoComida';
import { ProductCard } from '../ProductCard';

type IconoCategoria = { comida: NombreIconoComida } | { ion: keyof typeof Ionicons.glyphMap };

const ICONOS: Record<CategoriaBase, IconoCategoria> = {
  combo: { ion: 'fast-food-outline' },
  arepa: { comida: 'arepa' },
  empanada: { comida: 'empanada' },
  tequeño: { comida: 'tequeno' },
  bebida: { ion: 'beer-outline' },
  postre: { ion: 'ice-cream-outline' },
  acompañamiento: { ion: 'restaurant-outline' },
};

const SEPARACION = 16;

interface MenuPorCategoriaProps {
  productos: Producto[];
  cargando: boolean;
  error: string | null;
  onReintentar: () => void;
}

// Menú de la página: una fila por categoría que se desliza de costado. Al
// buscar o elegir una categoría pasa a ser una grilla con todo.
export function MenuPorCategoria({ productos, cargando, error, onReintentar }: MenuPorCategoriaProps) {
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState<CategoriaBase | null>(null);
  const [anchoGrilla, setAnchoGrilla] = useState(0);

  const secciones = useMemo(
    () =>
      SECCIONES_MENU.map((s) => ({ ...s, productos: productos.filter((p) => p.categoriaBase === s.id) })).filter(
        (s) => s.productos.length > 0
      ),
    [productos]
  );
  const resultados = useMemo(
    () => filtrarProductos(productos, { ...FILTROS_VACIOS, texto, categoriaBase: categoria }),
    [productos, texto, categoria]
  );
  const enFilas = texto.trim() === '' && categoria === null;
  const columnas = Math.max(1, Math.floor((anchoGrilla + SEPARACION) / (330 + SEPARACION)));
  const anchoCelda = (anchoGrilla - SEPARACION * (columnas - 1)) / columnas;

  return (
    <View>
      <View style={styles.buscador}>
        <Ionicons name="search" size={20} color={colors.textSecondary} />
        <TextInput
          value={texto}
          onChangeText={setTexto}
          accessibilityLabel="Buscar en el menú"
          placeholder="Buscá arepas, rellenos, combos"
          placeholderTextColor={colors.textSecondary}
          style={styles.input}
          returnKeyType="search"
          autoCorrect={false}
        />
        {texto ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setTexto('')} hitSlop={12}>
            <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.desborde} contentContainerStyle={styles.categorias}>
        <BotonCategoria
          etiqueta="Todo"
          icono={{ ion: 'restaurant-outline' }}
          activa={categoria === null}
          onPress={() => setCategoria(null)}
        />
        {secciones.map((s) => (
          <BotonCategoria
            key={s.id}
            etiqueta={s.titulo}
            icono={ICONOS[s.id]}
            activa={categoria === s.id}
            onPress={() => setCategoria((actual) => (actual === s.id ? null : s.id))}
          />
        ))}
      </ScrollView>

      {cargando ? (
        <ActivityIndicator color={colors.acento} style={{ marginVertical: 80 }} accessibilityLabel="Cargando el menú" />
      ) : error ? (
        <View style={styles.vacio}>
          <Text style={styles.vacioTexto}>No pudimos cargar el menú. {error}</Text>
          <Button label="Reintentar" variante="contorno" onPress={onReintentar} />
        </View>
      ) : enFilas ? (
        secciones.map((s) => (
          <FilaCategoria
            key={s.id}
            titulo={s.titulo}
            icono={ICONOS[s.id]}
            productos={s.productos}
            onVerTodo={() => setCategoria(s.id)}
          />
        ))
      ) : (
        <View style={styles.grilla} onLayout={(e) => setAnchoGrilla(e.nativeEvent.layout.width)}>
          {anchoGrilla > 0
            ? resultados.map((p) => (
                <View key={p.id} style={{ width: anchoCelda }}>
                  <ProductCard producto={p} />
                </View>
              ))
            : null}
          {resultados.length === 0 ? (
            <Text style={styles.vacioTexto}>No hay nada con “{texto.trim()}”. Probá con un relleno, como carne o queso.</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Icono({ icono, size, color }: { icono: IconoCategoria; size: number; color: string }) {
  return 'comida' in icono ? (
    <IconoComida nombre={icono.comida} size={size} color={color} />
  ) : (
    <Ionicons name={icono.ion} size={size} color={color} />
  );
}

interface BotonCategoriaProps {
  etiqueta: string;
  icono: IconoCategoria;
  activa: boolean;
  onPress: () => void;
}

function BotonCategoria({ etiqueta, icono, activa, onPress }: BotonCategoriaProps) {
  const color = activa ? colors.background : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activa }}
      onPress={onPress}
      style={[styles.categoria, activa && styles.categoriaActiva]}
    >
      <Icono icono={icono} size={18} color={color} />
      <Text style={[styles.categoriaTexto, { color }]}>{etiqueta}</Text>
    </Pressable>
  );
}

interface FilaCategoriaProps {
  titulo: string;
  icono: IconoCategoria;
  productos: Producto[];
  onVerTodo: () => void;
}

function FilaCategoria({ titulo, icono, productos, onVerTodo }: FilaCategoriaProps) {
  const { width } = useWindowDimensions();
  const fila = useRef<ScrollView>(null);
  const posicion = useRef(0);
  const anchoVisible = useRef(0);
  const conFlechas = width > 900;
  const anchoTarjeta = Math.min(372, width * 0.86);

  const mover = (sentido: 1 | -1) => {
    const paso = Math.max(1, Math.floor(anchoVisible.current / (anchoTarjeta + SEPARACION))) * (anchoTarjeta + SEPARACION);
    fila.current?.scrollTo({ x: Math.max(0, posicion.current + paso * sentido), animated: true });
  };

  return (
    <View style={styles.seccion}>
      <View style={styles.seccionTitulo}>
        <Icono icono={icono} size={24} color={colors.acento} />
        <Text accessibilityRole="header" style={styles.seccionNombre}>
          {titulo}
        </Text>
        {conFlechas ? <Text style={styles.cuenta}>{productos.length}</Text> : null}
        <LinearGradient
          colors={[acentoAlpha(0.3), 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.seccionLinea}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver todo en ${titulo}`} onPress={onVerTodo} style={styles.botonBorde}>
          <Text style={styles.botonBordeTexto}>Ver todas</Text>
        </Pressable>
        {conFlechas ? (
          <>
            <Flecha icono="chevron-back" etiqueta={`Anteriores en ${titulo}`} onPress={() => mover(-1)} />
            <Flecha icono="chevron-forward" etiqueta={`Siguientes en ${titulo}`} onPress={() => mover(1)} />
          </>
        ) : null}
      </View>
      <ScrollView
        ref={fila}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.desborde}
        contentContainerStyle={styles.fila}
        snapToInterval={anchoTarjeta + SEPARACION}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={(e) => {
          posicion.current = e.nativeEvent.contentOffset.x;
        }}
        onLayout={(e) => {
          anchoVisible.current = e.nativeEvent.layout.width;
        }}
      >
        {productos.map((p) => (
          <View key={p.id} style={{ width: anchoTarjeta }}>
            <ProductCard producto={p} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function Flecha({ icono, etiqueta, onPress }: { icono: 'chevron-back' | 'chevron-forward'; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} style={[styles.botonBorde, styles.flecha]}>
      <Ionicons name={icono} size={18} color={colors.acento} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  buscador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, minHeight: 52, color: colors.textPrimary, fontSize: 16 },
  // Las filas llegan hasta el borde de la pantalla, no hasta el margen.
  desborde: { marginHorizontal: -spacing.md },
  categorias: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: 12 },
  categoria: {
    minHeight: 44,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  categoriaActiva: { backgroundColor: colors.acento, borderColor: colors.acento },
  categoriaTexto: { fontSize: 14, fontWeight: '600' },
  seccion: { marginTop: 36 },
  seccionTitulo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  seccionNombre: { color: colors.acento, fontSize: 22, fontWeight: '600' },
  cuenta: {
    paddingHorizontal: 9,
    paddingVertical: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  seccionLinea: { flex: 1, height: 1 },
  botonBorde: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: acentoAlpha(0.45),
    backgroundColor: acentoAlpha(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonBordeTexto: { color: colors.acento, fontSize: 14, fontWeight: '700' },
  flecha: { width: 44, paddingHorizontal: 0 },
  fila: { gap: SEPARACION, paddingHorizontal: spacing.md },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: SEPARACION, marginTop: 28 },
  vacio: { alignItems: 'center', gap: spacing.md, marginVertical: 48 },
  vacioTexto: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, textAlign: 'center' },
});
