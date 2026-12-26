import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Ingrediente, Producto } from '@sabor/types';
import { crearIngrediente, marcarIngredienteAgotado, mensajeError } from '@sabor/api-client';
import { Button, colors, radii, spacing, Switch, Text, TextInput } from '@sabor/ui';
import { estadoDisponibilidad } from '@sabor/utils';

import { useRellenosStore } from '../stores/useRellenosStore';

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
        return { id: p.id, nombre: p.nombre, seVende: texto === 'Se vende', texto };
      });

  const cambiar = (i: Ingrediente, hay: boolean) => {
    if (hay && rellenos.some((r) => r.id === i.id && r.agotadoSolo)) {
      setError(`No queda ${i.nombre.toLowerCase()}. Cargá cuánto hay en Rellenos y vuelve solo.`);
      return;
    }
    void ejecutar(() => marcarIngredienteAgotado(i.id, !hay));
  };

  const agotados = ingredientes.filter((i) => i.agotado).length;

  return (
    <ScrollView contentContainerStyle={styles.contenido}>
      <Text style={styles.ayuda}>
        Si apagás un relleno se apagan todos los productos que lo llevan, y en los combos no se puede elegir. Al prenderlo
        vuelven solos.
      </Text>
      {agotados > 0 ? (
        <Text style={styles.resumen}>
          {agotados} {agotados === 1 ? 'ingrediente agotado' : 'ingredientes agotados'}
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.lista}>
        {ingredientes.map((i, n) => {
          const suyos = llevan(i.id);
          const abierto = abiertos.includes(i.id);
          return (
            <View key={i.id} style={[styles.relleno, n > 0 && styles.separado]}>
              <View style={styles.fila}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Productos con ${i.nombre}`}
                  accessibilityState={{ expanded: abierto }}
                  disabled={suyos.length === 0}
                  onPress={() => setAbiertos(abierto ? abiertos.filter((x) => x !== i.id) : [...abiertos, i.id])}
                  style={styles.datos}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.nombre, i.agotado && styles.tachado]}>{i.nombre}</Text>
                    <Text style={styles.detalle} numberOfLines={1}>
                      {suyos.length === 0
                        ? 'Solo en combos y acompañamientos'
                        : abierto
                          ? `${suyos.length} ${suyos.length === 1 ? 'producto' : 'productos'}`
                          : suyos.map((p) => p.nombre).join(', ')}
                    </Text>
                  </View>
                  {suyos.length > 0 ? (
                    <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
                  ) : null}
                </Pressable>
                <Text style={[styles.estado, { color: i.agotado ? colors.danger : colors.success }]}>
                  {i.agotado ? 'Agotado' : 'Hay'}
                </Text>
                <Switch
                  value={!i.agotado}
                  onValueChange={(hay) => cambiar(i, hay)}
                  accessibilityLabel={`Hay ${i.nombre}`}
                  trackColor={{ true: colors.success, false: colors.danger }}
                />
              </View>
              {abierto
                ? suyos.map((p) => (
                    <View key={p.id} style={styles.producto}>
                      <Text style={[styles.productoNombre, !p.seVende && styles.tachado]} numberOfLines={1}>
                        {p.nombre}
                      </Text>
                      <Text style={[styles.detalle, !p.seVende && { color: colors.danger }]}>{p.texto}</Text>
                    </View>
                  ))
                : null}
            </View>
          );
        })}
      </View>

      <View style={styles.agregar}>
        <TextInput
          value={nuevo}
          onChangeText={setNuevo}
          placeholder="Nuevo ingrediente"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Button
          label="Agregar"
          variante="contorno"
          disabled={!nuevo.trim()}
          onPress={() =>
            void ejecutar(async () => {
              await crearIngrediente(nuevo);
              setNuevo('');
            })
          }
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl, width: '100%', maxWidth: 720, alignSelf: 'center' },
  ayuda: { color: colors.textMuted, fontSize: 13 },
  resumen: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  error: { color: colors.danger, textAlign: 'center' },
  lista: { backgroundColor: colors.surface, borderRadius: radii.md, borderWidth: 1, borderColor: colors.borderStrong },
  relleno: { paddingHorizontal: 14, paddingVertical: 6 },
  separado: { borderTopWidth: 1, borderTopColor: colors.border },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  datos: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  producto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  productoNombre: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  nombre: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  tachado: { color: colors.textMuted, textDecorationLine: 'line-through' },
  detalle: { color: colors.textSecondary, fontSize: 12 },
  estado: { fontSize: 13, fontWeight: '700' },
  agregar: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontSize: 14,
  },
});
