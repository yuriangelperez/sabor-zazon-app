import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import type { MovimientoRelleno, Producto } from '@sabor/types';
import { getMovimientosRellenos, getProductos, mensajeError } from '@sabor/api-client';
import { colors, radii, spacing, Text } from '@sabor/ui';
import { alcanzaPara, cantidadConUnidad, horaCorta, numeroPedido } from '@sabor/utils';

import { Caja } from '../../components/Caja';
import { FilaRelleno } from '../../components/FilaRelleno';
import { useRellenosStore } from '../../stores/useRellenosStore';

// Cuánto hay de cada relleno. Se escribe lo que hay ahora y el panel calcula
// lo que se gastó o se agregó; los pedidos aceptados descuentan solos.
export default function Rellenos() {
  const { rellenos, rendimientos, cargando, error, cargar } = useRellenosStore();
  const [movimientos, setMovimientos] = useState<MovimientoRelleno[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [errorDatos, setErrorDatos] = useState<string | null>(null);

  const cargarMovimientos = useCallback(async () => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    try {
      setMovimientos(await getMovimientosRellenos(hoy));
      setErrorDatos(null);
    } catch (err) {
      setErrorDatos(mensajeError(err));
    }
  }, []);

  // Cada cambio de cantidad (acá o en otro dispositivo) trae los movimientos.
  useEffect(() => {
    void cargarMovimientos();
  }, [rellenos, cargarMovimientos]);
  useEffect(() => {
    getProductos()
      .then(setProductos)
      .catch((err) => setErrorDatos(mensajeError(err)));
  }, []);

  if (cargando) return <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />;

  // Si se hiciera solo ese producto. Manda el relleno que se termina primero;
  // los que no se contaron no limitan.
  const vendibles = productos
    .map((p) => {
      const limites = rendimientos
        .filter((r) => r.productoId === p.id)
        .flatMap((r) => {
          const relleno = rellenos.find((x) => x.id === r.rellenoId);
          return relleno?.cantidad != null ? [{ nombre: relleno.nombre.toLowerCase(), n: alcanzaPara(relleno, r.valor) }] : [];
        })
        .sort((a, b) => a.n - b.n);
      return { id: p.id, nombre: p.nombre, limites };
    })
    .filter((p) => p.limites.length > 0)
    .sort((a, b) => a.limites[0].n - b.limites[0].n);
  const tope = Math.max(1, ...vendibles.map((v) => v.limites[0].n));

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={styles.contenido}>
      {error || errorDatos ? <Text style={styles.error}>{error ?? errorDatos}</Text> : null}
      <Text style={styles.ayuda}>
        Escribí cuánto hay ahora o usá − y +. Los pedidos que aceptás descuentan solos. Tocá la flecha para ver para qué alcanza.
      </Text>

      <View style={styles.lista}>
        {rellenos.map((r, i) => (
          <FilaRelleno
            key={r.id}
            relleno={r}
            rendimientos={rendimientos.filter((x) => x.rellenoId === r.id)}
            movimientos={movimientos.filter((m) => m.rellenoId === r.id)}
            productos={productos}
            primera={i === 0}
            onCambio={cargar}
          />
        ))}
      </View>

      {vendibles.length > 0 ? (
        <Caja titulo="Cuánto podés vender ahora" icono="restaurant-outline">
          <Text style={styles.ayuda}>Si hicieras solo ese producto. Manda el relleno que se termina primero.</Text>
          <View style={styles.vendibles}>
            {vendibles.map((v) => (
              <View key={v.id} style={styles.vendible}>
                <View style={styles.fila}>
                  <Text style={[styles.texto, { flex: 1 }]} numberOfLines={1}>
                    {v.nombre}
                  </Text>
                  <Text style={styles.fuerte}>{v.limites[0].n || 'No alcanza'}</Text>
                </View>
                <View style={[styles.barra, { width: `${Math.max(1, (v.limites[0].n / tope) * 100)}%` }]} />
                <Text style={styles.detalle}>
                  {v.limites.length > 1 ? `Lo limita: ${v.limites[0].nombre}` : `Usa ${v.limites[0].nombre}`}
                </Text>
              </View>
            ))}
          </View>
        </Caja>
      ) : null}

      <Caja titulo="Movimientos de hoy" icono="time-outline">
        {movimientos.length === 0 ? <Text style={styles.ayuda}>Todavía no hay cambios.</Text> : null}
        {movimientos.slice(0, 40).map((m) => {
          const r = rellenos.find((x) => x.id === m.rellenoId);
          if (!r) return null;
          return (
            <View key={m.id} style={styles.movimiento}>
              <Text style={[styles.detalle, { width: 40 }]}>{horaCorta(m.creadoEn)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.texto}>{r.nombre}</Text>
                <Text style={styles.detalle}>{m.pedidoNumero ? `Pedido ${numeroPedido(m.pedidoNumero)}` : 'Conteo del local'}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.fuerte, m.cambio > 0 && { color: '#5CC98A' }]}>
                  {m.cambio > 0 ? '+' : '−'}
                  {cantidadConUnidad(r.unidad, Math.abs(m.cambio))}
                </Text>
                <Text style={styles.detalle}>Quedaron {cantidadConUnidad(r.unidad, m.quedaron)}</Text>
              </View>
            </View>
          );
        })}
      </Caja>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  contenido: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl, width: '100%', maxWidth: 1100 },
  error: { color: colors.danger },
  ayuda: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  lista: { borderRadius: radii.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  vendibles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 14 },
  vendible: { flexGrow: 1, flexBasis: 240, gap: 4 },
  fila: { flexDirection: 'row', gap: spacing.sm, alignItems: 'baseline' },
  barra: { height: 8, minWidth: 2, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: colors.acento },
  movimiento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  texto: { color: colors.textPrimary, fontSize: 14 },
  fuerte: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  detalle: { color: colors.textSecondary, fontSize: 12 },
});
