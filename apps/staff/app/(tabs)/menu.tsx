import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CategoriaBase, Producto } from '@sabor/types';
import { cambiarDisponibilidad, mensajeError } from '@sabor/api-client';
import { Button, colors, fuenteImagen, Recargar, Text, TextInput } from '@sabor/ui';
import {
  estadoDisponibilidad,
  FILTROS_VACIOS,
  filtrarProductos,
  finDelDia,
  formatPrice,
  precioConDescuento,
  SECCIONES_MENU,
  type EstadoDisponibilidad,
} from '@sabor/utils';

import { Desplegable } from '../../components/Desplegable';
import { EditorProducto } from '../../components/EditorProducto';
import { IngredientesPanel } from '../../components/IngredientesPanel';
import { Opcion, piezas } from '../../components/piezas';
import { PreciosRellenosPanel } from '../../components/PreciosRellenosPanel';
import { LINEA, MAL, usePagina } from '../../constants/panel';
import { useMenuAdmin } from '../../hooks/useMenuAdmin';

const VISTAS = [
  { id: 'rellenos', label: 'Por relleno' },
  { id: 'productos', label: 'Productos' },
  { id: 'combos', label: 'Extras en combos' },
] as const;

const DISPONIBILIDAD: { id: EstadoDisponibilidad; label: string }[] = [
  { id: 'disponible', label: 'Disponible' },
  { id: 'sin_stock_hoy', label: 'Sin stock hoy' },
  { id: 'desactivado', label: 'Desactivado' },
];

const SEPARACION = 12;

// RF-12: administración del menú: productos (buscar, filtrar,
// activar/desactivar, editar), ingredientes agotados y precios de relleno.
export default function MenuAdmin() {
  const { productos, ingredientes, cargando, error, recargar } = useMenuAdmin();
  const { contenido, angosta, borde } = usePagina();
  const [vista, setVista] = useState<(typeof VISTAS)[number]['id']>('rellenos');
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState<CategoriaBase | null>(null);
  const [estado, setEstado] = useState<EstadoDisponibilidad | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [ancho, setAncho] = useState(0);

  const secciones = useMemo(() => {
    const filtrados = filtrarProductos(productos, { ...FILTROS_VACIOS, texto, categoriaBase: categoria }, { soloDisponibles: false })
      .filter((p) => !estado || estadoDisponibilidad(p) === estado);
    return SECCIONES_MENU.map((s) => ({ ...s, data: filtrados.filter((p) => p.categoriaBase === s.id) })).filter(
      (s) => s.data.length > 0
    );
  }, [productos, texto, categoria, estado]);

  const onDisponibilidad = async (producto: Producto, modo: EstadoDisponibilidad) => {
    setErrorAccion(null);
    try {
      await cambiarDisponibilidad(producto.id, modo, modo === 'sin_stock_hoy' ? finDelDia() : undefined);
      await recargar();
    } catch (err) {
      setErrorAccion(mensajeError(err, 'No se pudo cambiar la disponibilidad.'));
    }
  };

  if (cargando) return <ActivityIndicator color={colors.acento} style={{ marginTop: 32 }} />;

  const columnas = Math.max(1, Math.floor((ancho + SEPARACION) / (340 + SEPARACION)));
  const anchoTarjeta = ancho ? Math.floor((ancho - SEPARACION * (columnas - 1)) / columnas) : undefined;
  const nombreIngrediente = (id: string) => ingredientes.find((i) => i.id === id && i.agotado)?.nombre.split(' ')[0].toLowerCase();

  // En el celular los filtros se deslizan de costado, de borde a borde.
  const filtros = (hijos: React.ReactNode) =>
    angosta ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -borde, flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: borde }}
      >
        {hijos}
      </ScrollView>
    ) : (
      <View style={piezas.opciones}>{hijos}</View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={contenido} keyboardShouldPersistTaps="handled" refreshControl={<Recargar />}>
        <View style={styles.pestanas} accessibilityRole="tablist">
          {VISTAS.map((v) => (
            <Pressable
              key={v.id}
              onPress={() => setVista(v.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: vista === v.id }}
              style={[styles.pestana, vista === v.id && { backgroundColor: colors.acento }]}
            >
              <Text style={[styles.pestanaTexto, vista === v.id && { color: '#09090B' }]}>{v.label}</Text>
            </Pressable>
          ))}
        </View>
        {error || errorAccion ? <Text style={piezas.error}>{error ?? errorAccion}</Text> : null}

        {vista === 'rellenos' ? (
          <IngredientesPanel ingredientes={ingredientes} productos={productos} onCambio={recargar} />
        ) : vista === 'combos' ? (
          <PreciosRellenosPanel productos={productos} onCambio={recargar} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <TextInput
                  value={texto}
                  onChangeText={setTexto}
                  placeholder="Buscar producto o relleno"
                  accessibilityLabel="Buscar producto o relleno"
                  placeholderTextColor={colors.textMuted}
                  style={[piezas.campo, { paddingLeft: 40 }]}
                />
                <Ionicons name="search" size={19} color={colors.textSecondary} style={styles.lupa} />
              </View>
              <Button
                label="Nuevo"
                icono={<Ionicons name="add" size={20} color={colors.sobreAcento} />}
                onPress={() => setEditando('nuevo')}
                style={{ paddingHorizontal: 16, paddingVertical: 8 }}
              />
            </View>
            {filtros(
              <>
                <Opcion llena texto="Todo" elegida={categoria === null} onPress={() => setCategoria(null)} />
                {SECCIONES_MENU.map((s) => (
                  <Opcion llena key={s.id} texto={s.titulo} elegida={categoria === s.id} onPress={() => setCategoria(s.id)} />
                ))}
              </>
            )}
            {filtros(
              DISPONIBILIDAD.map((d) => (
                <Opcion key={d.id} texto={d.label} elegida={estado === d.id} onPress={() => setEstado(estado === d.id ? null : d.id)} />
              ))
            )}

            <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)} style={{ gap: angosta ? 14 : 18 }}>
              {secciones.map((s) => (
                <View key={s.id} style={{ gap: 10 }}>
                  <Text accessibilityRole="header" style={styles.seccion}>
                    {s.titulo} <Text style={styles.cantidad}>({s.data.length})</Text>
                  </Text>
                  <View style={styles.grilla}>
                    {s.data.map((p) => (
                      <TarjetaProducto
                        key={p.id}
                        producto={p}
                        faltan={(p.ingredientes ?? []).flatMap((id) => nombreIngrediente(id) ?? [])}
                        ancho={anchoTarjeta}
                        onEditar={() => setEditando(p.id)}
                        onDisponibilidad={(modo) => void onDisponibilidad(p, modo)}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </View>
            {secciones.length === 0 ? <Text style={styles.vacio}>No hay productos con esos filtros.</Text> : null}
          </>
        )}
      </ScrollView>
      {editando ? (
        <EditorProducto
          id={editando}
          onCerrar={() => {
            setEditando(null);
            void recargar();
          }}
        />
      ) : null}
    </View>
  );
}

function TarjetaProducto({
  producto: p,
  faltan,
  ancho,
  onEditar,
  onDisponibilidad,
}: {
  producto: Producto;
  faltan: string[];
  ancho?: number;
  onEditar: () => void;
  onDisponibilidad: (modo: EstadoDisponibilidad) => void;
}) {
  const estado = estadoDisponibilidad(p);
  const descuento = p.descuentoPorcentaje ?? 0;
  return (
    <View style={[piezas.tarjeta, styles.producto, { width: ancho ?? '100%' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Editar ${p.nombre}`}
        onPress={onEditar}
        style={[styles.info, (estado !== 'disponible' || faltan.length > 0) && { opacity: 0.55 }]}
      >
        <Image source={fuenteImagen(p.imagen)} style={styles.foto} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.nombre}>{p.nombre}</Text>
          <View style={styles.etiquetas}>
            <Text style={styles.precio}>{formatPrice(precioConDescuento(p))}</Text>
            {descuento > 0 ? <Etiqueta texto={`-${descuento}%`} color={colors.acento} /> : null}
            {p.esCombo ? <Etiqueta texto="Combo" color={colors.textSecondary} /> : null}
            {faltan.length > 0 ? <Etiqueta texto={`Falta ${faltan.join(' y ')}`} color={MAL} /> : null}
          </View>
        </View>
        <Ionicons name="create-outline" size={20} color={colors.textSecondary} />
      </Pressable>
      <Desplegable
        titulo={`Disponibilidad de ${p.nombre}`}
        valor={estado}
        opciones={DISPONIBILIDAD}
        onChange={(id) => onDisponibilidad(id as EstadoDisponibilidad)}
      />
    </View>
  );
}

function Etiqueta({ texto, color }: { texto: string; color: string }) {
  return (
    <View style={[styles.etiqueta, { borderColor: color }]}>
      <Text style={{ color, fontSize: 12, lineHeight: 17, fontWeight: '600' }}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pestanas: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    width: '100%',
    maxWidth: 560,
    borderWidth: 1,
    borderColor: LINEA,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  pestana: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderRadius: 9 },
  pestanaTexto: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  lupa: { position: 'absolute', left: 13, pointerEvents: 'none' },
  seccion: { color: colors.acento, fontSize: 18, fontWeight: '700', marginTop: 6 },
  cantidad: { color: colors.textSecondary, fontSize: 14 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: SEPARACION },
  producto: { padding: 10, gap: 10 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: { width: 60, height: 60, borderRadius: 8, backgroundColor: colors.surfaceAlt },
  nombre: { color: colors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  precio: { color: colors.acento, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  etiqueta: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7 },
  vacio: { color: colors.textSecondary, textAlign: 'center', paddingVertical: 30, fontSize: 15 },
});
