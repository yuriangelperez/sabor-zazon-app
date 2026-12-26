import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Ingrediente, Producto } from '@sabor/types';
import { crearIngrediente, marcarIngredienteAgotado, mensajeError } from '@sabor/api-client';
import { Button, colors, fuenteImagen, Text, TextInput } from '@sabor/ui';
import { estadoDisponibilidad } from '@sabor/utils';

import { BIEN, LINEA, MAL } from '../constants/panel';
import { useRellenosStore } from '../stores/useRellenosStore';
import { Enlace, Interruptor, piezas } from './piezas';

// RF-12: disponibilidad de ingredientes. Al marcar uno agotado se ocultan
// los productos que lo usan y se deshabilita esa opción en los combos.
export function IngredientesPanel({
  ingredientes,
  productos,
  onCambio,
}: {
  ingredientes: Ingrediente[];
  productos: Producto[];
  onCambio: () => Promise<void>;
}) {
  const [nuevo, setNuevo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [ancho, setAncho] = useState(0);
  const columnas = Math.max(1, Math.floor((ancho + 10) / 340));
  const anchoTarjeta = ancho ? Math.floor((ancho - 10 * (columnas - 1)) / columnas) : ('100%' as const);
  const [abiertos, setAbiertos] = useState<string[]>([]);

  const ejecutar = async (accion: () => Promise<unknown>) => {
    setError(null);
    try {
      await accion();
      await onCambio();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  const rellenos = useRellenosStore((s) => s.rellenos);
  const nombre = (id: string) => ingredientes.find((i) => i.id === id)?.nombre.toLowerCase() ?? '';

  // Los que lo llevan siempre, y si hoy se venden o por qué no.
  const llevan = (id: string) =>
    productos
      .filter((p) => p.ingredientes?.includes(id))
      .map((p) => {
        const faltan = (p.ingredientes ?? []).filter((x) => ingredientes.some((i) => i.id === x && i.agotado));
        const estado = estadoDisponibilidad(p);
        const texto = faltan.length
          ? `Falta ${faltan.map(nombre).join(' y ')}`
          : estado === 'disponible'
            ? 'Se vende'
            : estado === 'sin_stock_hoy'
              ? 'Sin stock hoy'
              : 'Desactivado';
        return { id: p.id, nombre: p.nombre, imagen: p.imagen, seVende: texto === 'Se vende', texto };
      });

  const cambiar = (i: Ingrediente, hay: boolean) => {
    if (hay && rellenos.some((r) => r.id === i.id && r.agotadoSolo)) {
      setError(`No queda ${i.nombre.toLowerCase()}. Cargá cuánto hay en Rellenos y vuelve solo.`);
      return;
    }
    void ejecutar(() => marcarIngredienteAgotado(i.id, !hay));
  };

  return (
    <>
      <Text style={piezas.intro}>
        Si apagás un relleno, se apagan todos los productos que lo llevan, y en los combos no se puede elegir. Al prenderlo
        vuelven solos.
      </Text>
      {error ? <Text style={piezas.error}>{error}</Text> : null}

      <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)} style={styles.grilla}>
        {ingredientes.map((i) => {
          const suyos = llevan(i.id);
          const abierto = abiertos.includes(i.id);
          return (
            <View
              key={i.id}
              style={[piezas.tarjeta, styles.relleno, { width: anchoTarjeta }, i.agotado && { borderColor: 'rgba(242,162,154,0.5)' }]}
            >
              <View style={styles.fila}>
                <Text accessibilityRole="header" style={[styles.nombre, i.agotado && styles.tachado]}>
                  {i.nombre}
                </Text>
                <Text style={[styles.estado, { color: i.agotado ? MAL : BIEN }]}>{i.agotado ? 'Agotado' : 'Hay'}</Text>
                <Interruptor
                  etiqueta={`Hay ${i.nombre}`}
                  tono="exito"
                  apagado="#D9483B"
                  valor={!i.agotado}
                  onCambio={(hay) => cambiar(i, hay)}
                />
              </View>
              {suyos.length === 0 ? (
                <Text style={[piezas.ayuda, { paddingVertical: 4 }]}>Solo en combos y acompañamientos</Text>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Productos con ${i.nombre}`}
                  accessibilityState={{ expanded: abierto }}
                  aria-expanded={abierto}
                  onPress={() => setAbiertos(abierto ? abiertos.filter((x) => x !== i.id) : [...abiertos, i.id])}
                  style={styles.abrir}
                >
                  <Ionicons name={abierto ? 'caret-down' : 'caret-forward'} size={12} color={colors.textSecondary} />
                  <Text style={piezas.ayuda}>
                    Lo {suyos.length === 1 ? 'lleva 1 producto' : `llevan ${suyos.length} productos`}
                  </Text>
                </Pressable>
              )}
              {abierto
                ? suyos.map((p) => (
                    <View key={p.id} style={styles.producto}>
                      <Image source={fuenteImagen(p.imagen)} style={styles.foto} />
                      <Text style={[piezas.texto, { flex: 1 }, !p.seVende && styles.tachado]}>{p.nombre}</Text>
                      <Text style={[styles.detalle, { color: p.seVende ? BIEN : MAL }]}>{p.texto}</Text>
                    </View>
                  ))
                : null}
            </View>
          );
        })}
      </View>

      {agregando ? (
        <View style={styles.agregar}>
          <TextInput
            value={nuevo}
            onChangeText={setNuevo}
            placeholder="Nombre del relleno"
            accessibilityLabel="Nombre del relleno"
            placeholderTextColor={colors.textMuted}
            style={[piezas.campo, { flex: 1 }]}
          />
          <Button
            label="Agregar"
            disabled={!nuevo.trim()}
            style={{ paddingVertical: 8 }}
            onPress={() =>
              void ejecutar(async () => {
                await crearIngrediente(nuevo);
                setNuevo('');
                setAgregando(false);
              })
            }
          />
        </View>
      ) : (
        <View style={{ alignItems: 'flex-start' }}>
          <Enlace icono="add" texto="Agregar un relleno" onPress={() => setAgregando(true)} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  grilla: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10 },
  relleno: { paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nombre: { flex: 1, color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  estado: { fontSize: 14, fontWeight: '700' },
  tachado: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  abrir: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  producto: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderTopWidth: 1, borderTopColor: LINEA },
  foto: { width: 34, height: 34, borderRadius: 6, backgroundColor: colors.surfaceAlt },
  detalle: { fontSize: 13, fontWeight: '600' },
  agregar: { flexDirection: 'row', gap: 8, maxWidth: 560 },
});
