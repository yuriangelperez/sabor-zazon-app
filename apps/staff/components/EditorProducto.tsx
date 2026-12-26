import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import type { CategoriaBase, CategoriaMomento, GrupoOpciones, Ingrediente, Producto, Relleno } from '@sabor/types';
import {
  eliminarProducto,
  getIngredientes,
  getProductoById,
  getProductos,
  guardarProducto,
  mensajeError,
  subirImagenProducto,
} from '@sabor/api-client';
import { Button, colors, fuenteImagen, QuantityStepper, Text } from '@sabor/ui';
import {
  CATEGORIAS_MOMENTO,
  formatPrice,
  gruposParaProducto,
  piezasDeCombo,
  precioConDescuento,
  preciosDeRellenos,
  RELLENOS,
  SECCIONES_MENU,
} from '@sabor/utils';

import { BORDE_CAMPO, LINEA, MAL, usePagina } from '../constants/panel';
import { Campo, Enlace, Opcion, piezas } from './piezas';

interface Formulario {
  nombre: string;
  descripcion: string;
  categoria: CategoriaBase;
  precio: string;
  descuento: string;
  momentos: CategoriaMomento[];
  rellenos: Relleno[];
  ingredientes: string[];
  esCombo: boolean;
  arepas: number;
  empanadas: number;
  acompanamientos: string;
}

const VACIO: Formulario = {
  nombre: '',
  descripcion: '',
  categoria: 'arepa',
  precio: '',
  descuento: '0',
  momentos: [],
  rellenos: [],
  ingredientes: [],
  esCombo: false,
  arepas: 2,
  empanadas: 0,
  acompanamientos: '',
};

function alternar<T>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];
}

// RF-12: alta y edición de productos, en una hoja sobre el menú (`id` 'nuevo'
// para uno nuevo).
export function EditorProducto({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const { angosta } = usePagina();
  const [masOpciones, setMasOpciones] = useState(false);
  const esNuevo = id === 'nuevo';
  const insets = useSafeAreaInsets();

  const [original, setOriginal] = useState<Producto | null>(null);
  const [form, setForm] = useState<Formulario>(VACIO);
  const [opcionesTocadas, setOpcionesTocadas] = useState(esNuevo);
  const [imagen, setImagen] = useState<string>('');
  const [imagenLocal, setImagenLocal] = useState<{ uri: string; tipo: string } | null>(null);
  const [ingredientes, setIngredientes] = useState<Ingrediente[]>([]);
  const [cargando, setCargando] = useState(!esNuevo);
  const [guardando, setGuardando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getIngredientes().then(setIngredientes).catch(() => setIngredientes([]));
    if (esNuevo) return;
    getProductoById(id)
      .then((p) => {
        if (!p) {
          setError('Este producto ya no existe.');
          return;
        }
        const piezas = piezasDeCombo(p.gruposOpciones);
        setOriginal(p);
        setImagen(typeof p.imagen === 'string' ? p.imagen : '');
        setForm({
          nombre: p.nombre,
          descripcion: p.descripcion,
          categoria: p.categoriaBase,
          precio: String(p.precio),
          descuento: String(p.descuentoPorcentaje ?? 0),
          momentos: p.categoriasMomento,
          rellenos: p.rellenos ?? [],
          ingredientes: p.ingredientes ?? [],
          esCombo: p.esCombo,
          arepas: piezas.arepas,
          empanadas: piezas.empanadas,
          acompanamientos: (p.acompañamientos ?? []).join(', '),
        });
      })
      .catch((err) => setError(mensajeError(err)))
      .finally(() => setCargando(false));
  }, [id, esNuevo]);

  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => setForm((f) => ({ ...f, [campo]: valor }));

  // Cambios que regeneran las opciones del producto (piezas del combo, cocción).
  const cambiarOpciones = <K extends 'categoria' | 'esCombo' | 'arepas' | 'empanadas'>(campo: K, valor: Formulario[K]) => {
    setOpcionesTocadas(true);
    setForm((f) => {
      const nuevo = { ...f, [campo]: valor };
      if (campo === 'categoria') nuevo.esCombo = valor === 'combo';
      return nuevo;
    });
  };

  const elegirFoto = async () => {
    const resultado = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!resultado.canceled && resultado.assets[0]) {
      const asset = resultado.assets[0];
      setImagenLocal({ uri: asset.uri, tipo: asset.mimeType ?? 'image/jpeg' });
    }
  };

  const precio = Number(form.precio.replace(/\D/g, ''));
  const descuento = Math.min(100, Math.max(0, Number(form.descuento.replace(/\D/g, '')) || 0));
  const valido = form.nombre.trim().length > 0 && precio > 0;

  const guardar = async () => {
    if (!valido) {
      setError('Completá el nombre y el precio.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const imagenFinal = imagenLocal ? await subirImagenProducto(imagenLocal.uri, imagenLocal.tipo) : imagen;
      const grupos: GrupoOpciones[] = opcionesTocadas
        ? gruposParaProducto(
            form.categoria,
            form.esCombo,
            { arepas: form.arepas, empanadas: form.empanadas },
            // Los rellenos del combo nuevo cuestan lo mismo que en los demás.
            form.esCombo ? preciosDeRellenos(await getProductos()) : undefined
          )
        : (original?.gruposOpciones ?? []);

      await guardarProducto({
        id: original?.id ?? '',
        nombre: form.nombre,
        descripcion: form.descripcion,
        imagen: imagenFinal,
        precio,
        descuentoPorcentaje: descuento,
        categoriaBase: form.categoria,
        categoriasMomento: form.momentos,
        rellenos: form.rellenos,
        esCombo: form.esCombo,
        gruposOpciones: grupos,
        acompañamientos: form.acompanamientos
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        ingredientes: form.ingredientes,
        activo: original?.activo ?? true,
        desactivadoHasta: original?.desactivadoHasta ?? null,
        orden: original?.orden ?? 99,
      });
      onCerrar();
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar el producto.'));
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!original) return;
    setGuardando(true);
    try {
      await eliminarProducto(original.id);
      onCerrar();
    } catch (err) {
      setError(mensajeError(err, 'No se pudo eliminar el producto.'));
      setGuardando(false);
    }
  };

  const fuenteFoto = imagenLocal ? { uri: imagenLocal.uri } : fuenteImagen(imagen);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCerrar}>
      <View style={[styles.velo, angosta && { flexDirection: 'column', justifyContent: 'flex-end' }]}>
        <Pressable accessibilityLabel="Cerrar sin guardar" onPress={onCerrar} style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.hoja, angosta ? [styles.hojaAbajo, { marginTop: insets.top + 28 }] : styles.hojaCostado, { paddingBottom: insets.bottom + 18 }]}
        >
          <View style={piezas.linea}>
            <Text accessibilityRole="header" style={styles.titulo}>
              {esNuevo ? 'Producto nuevo' : 'Editar producto'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onCerrar} style={styles.cerrar}>
              <Ionicons name="close" size={24} color={colors.acento} />
            </Pressable>
          </View>

          {cargando ? (
            <ActivityIndicator color={colors.acento} style={{ flex: 1 }} />
          ) : (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {fuenteFoto ? <Image source={fuenteFoto} style={styles.foto} /> : <View style={styles.foto} />}
                <Button
                  label={fuenteFoto ? 'Cambiar foto' : 'Elegir foto'}
                  variante="contorno"
                  icono={<Ionicons name="camera-outline" size={19} color={colors.acento} />}
                  onPress={() => void elegirFoto()}
                  style={{ paddingHorizontal: 16, paddingVertical: 8, minHeight: 48 }}
                />
              </View>
              <Campo etiqueta="Nombre" value={form.nombre} onChangeText={(v) => cambiar('nombre', v)} maxLength={50} placeholder="Ej: Arepa Pelúa" />
              <Campo
                etiqueta="Descripción"
                value={form.descripcion}
                onChangeText={(v) => cambiar('descripcion', v)}
                multiline
                placeholder="Qué lleva, cómo se sirve"
              />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Campo
                  etiqueta="Precio"
                  estilo={{ flex: 1 }}
                  value={form.precio}
                  onChangeText={(v) => cambiar('precio', v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={7}
                  placeholder="9449"
                />
                <Campo
                  etiqueta="Descuento %"
                  estilo={{ flex: 1 }}
                  value={form.descuento === '0' ? '' : form.descuento}
                  onChangeText={(v) => cambiar('descuento', v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholder="0"
                />
              </View>
              {descuento > 0 && precio > 0 ? (
                <Text style={piezas.ayuda}>
                  Queda en{' '}
                  <Text style={{ color: colors.acento, fontWeight: '700' }}>
                    {formatPrice(precioConDescuento({ precio, descuentoPorcentaje: descuento }))}
                  </Text>{' '}
                  y aparece en Promociones.
                </Text>
              ) : null}

              <Grupo titulo="Categoría">
                {SECCIONES_MENU.map((s) => (
                  <Opcion key={s.id} texto={s.titulo} elegida={form.categoria === s.id} onPress={() => cambiarOpciones('categoria', s.id)} />
                ))}
              </Grupo>
              <Grupo titulo="Qué rellenos lleva" ayuda="Si uno se apaga, este producto también.">
                {ingredientes.map((i) => (
                  <Opcion
                    key={i.id}
                    texto={i.nombre}
                    elegida={form.ingredientes.includes(i.id)}
                    onPress={() => cambiar('ingredientes', alternar(form.ingredientes, i.id))}
                  />
                ))}
              </Grupo>

              {form.esCombo ? (
                <View style={{ gap: 6 }}>
                  <Text style={piezas.etiqueta}>Qué se elige en el combo</Text>
                  <FilaCantidad etiqueta="Arepas" valor={form.arepas} onChange={(v) => cambiarOpciones('arepas', v)} />
                  <FilaCantidad etiqueta="Empanadas" valor={form.empanadas} onChange={(v) => cambiarOpciones('empanadas', v)} />
                </View>
              ) : null}

              <View style={{ alignItems: 'flex-start' }}>
                <Enlace
                  icono={masOpciones ? 'chevron-up' : 'chevron-down'}
                  texto="Más opciones"
                  onPress={() => setMasOpciones(!masOpciones)}
                />
              </View>
              {masOpciones ? (
                <>
                  <Grupo titulo="Cuándo se ofrece">
                    {CATEGORIAS_MOMENTO.map((m) => (
                      <Opcion key={m.id} texto={m.label} elegida={form.momentos.includes(m.id)} onPress={() => cambiar('momentos', alternar(form.momentos, m.id))} />
                    ))}
                  </Grupo>
                  <Grupo titulo="Aparece al filtrar el menú por">
                    {RELLENOS.map((r) => (
                      <Opcion key={r.id} texto={r.label} elegida={form.rellenos.includes(r.id)} onPress={() => cambiar('rellenos', alternar(form.rellenos, r.id))} />
                    ))}
                  </Grupo>
                  <Campo
                    etiqueta="Incluye, separado por comas"
                    value={form.acompanamientos}
                    onChangeText={(v) => cambiar('acompanamientos', v)}
                    placeholder="12 tequeños, Salsa de ajo"
                  />
                </>
              ) : null}

              {!original ? null : confirmarBorrado ? (
                <View style={[piezas.recuadro, { borderColor: 'rgba(242,162,154,0.5)' }]}>
                  <Text style={piezas.texto}>
                    ¿Eliminar <Text style={piezas.fuerte}>{original.nombre}</Text>? No se puede deshacer. Para ocultarlo, usá Desactivado.
                  </Text>
                  <View style={piezas.dosBotones}>
                    <Button label="Volver" variante="contorno" onPress={() => setConfirmarBorrado(false)} style={piezas.medio} />
                    <Button label="Eliminar" variante="secundario" disabled={guardando} onPress={() => void borrar()} style={[piezas.medio, { backgroundColor: '#D9483B' }]} />
                  </View>
                </View>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setConfirmarBorrado(true)} style={styles.eliminar}>
                  <Ionicons name="trash-outline" size={18} color={MAL} />
                  <Text style={{ color: MAL, fontSize: 14, fontWeight: '600' }}>Eliminar producto</Text>
                </Pressable>
              )}
            </ScrollView>
          )}

          {error ? <Text accessibilityLiveRegion="assertive" style={piezas.error}>{error}</Text> : null}
          <Button
            label={guardando ? 'Guardando…' : 'Guardar'}
            onPress={() => void guardar()}
            disabled={guardando || cargando}
            style={{ minHeight: 48, paddingVertical: 8 }}
          />
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function Grupo({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={piezas.etiqueta}>{titulo}</Text>
      <View style={piezas.opciones}>{children}</View>
      {ayuda ? <Text style={piezas.etiqueta}>{ayuda}</Text> : null}
    </View>
  );
}

function FilaCantidad({ etiqueta, valor, onChange }: { etiqueta: string; valor: number; onChange: (v: number) => void }) {
  return (
    <View style={piezas.linea}>
      <Text style={piezas.texto}>{etiqueta}</Text>
      <QuantityStepper value={valor} onChange={onChange} min={0} max={8} size="sm" />
    </View>
  );
}

const styles = StyleSheet.create({
  velo: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  hoja: { gap: 14, paddingHorizontal: 20, paddingTop: 18, backgroundColor: colors.surface },
  hojaCostado: { width: 440, height: '100%', borderLeftWidth: 1, borderLeftColor: LINEA },
  hojaAbajo: { flex: 1, borderTopWidth: 1, borderTopColor: BORDE_CAMPO, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  titulo: { flex: 1, color: colors.textPrimary, fontSize: 19, fontWeight: '700' },
  cerrar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  foto: { width: 60, height: 60, borderRadius: 8, borderWidth: 1, borderColor: LINEA, backgroundColor: colors.surfaceAlt },
  eliminar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
