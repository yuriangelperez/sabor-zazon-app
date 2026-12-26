import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import type { MovimientoRelleno, Producto } from '@sabor/types';
import { getMovimientosRellenos, getProductos, mensajeError } from '@sabor/api-client';
import { colors, Recargar, spacing, Text, useAlRecargar } from '@sabor/ui';
import { alcanzaPara, cantidadConUnidad } from '@sabor/utils';

import { Caja } from '../../components/Caja';
import { FilaRelleno } from '../../components/FilaRelleno';
import { piezas, Tabla } from '../../components/piezas';
import { BIEN, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';

// Cuánto hay de cada relleno. Se escribe lo que hay ahora y el panel calcula
// lo que se gastó o se agregó; los pedidos aceptados descuentan solos.
export default function Rellenos() {
  const { contenido, angosta } = usePagina();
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
  const cargarProductos = useCallback(
    () =>
      getProductos()
        .then(setProductos)
        .catch((err) => setErrorDatos(mensajeError(err))),
    []
  );
  useEffect(() => {
    void cargarProductos();
  }, [cargarProductos]);
  useAlRecargar(cargarProductos);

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
    <ScrollView style={styles.pantalla} contentContainerStyle={contenido} refreshControl={<Recargar />}>
      {error || errorDatos ? <Text style={piezas.error}>{error ?? errorDatos}</Text> : null}
      <Text style={piezas.intro}>
        Escribí cuánto hay ahora o usá − y +. Los pedidos que aceptás descuentan solos. Tocá la flecha para ver para qué alcanza.
      </Text>

      <View style={[piezas.tarjeta, { paddingHorizontal: angosta ? 14 : 18 }]}>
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
          <Text style={piezas.ayuda}>Si hicieras solo ese producto, con todo lo que hay. Manda el relleno que se termina primero.</Text>
          <View style={styles.vendibles}>
            {vendibles.map((v) => (
              <View key={v.id} style={styles.vendible}>
                <View style={styles.fila}>
                  <Text style={[piezas.texto, { flex: 1 }]} numberOfLines={1}>
                    {v.nombre}
                  </Text>
                  <Text style={piezas.fuerte}>{v.limites[0].n || 'No alcanza'}</Text>
                </View>
                <View style={[styles.barra, { width: `${Math.max(1, (v.limites[0].n / tope) * 100)}%` }]} />
                <Text style={styles.detalle}>
                  {v.limites.length > 1 ? `Lo limita: ${v.limites[0].nombre}` : `Usa solo ${v.limites[0].nombre}`}
                </Text>
              </View>
            ))}
          </View>
        </Caja>
      ) : null}

      <Caja titulo="Movimientos de hoy" icono="time-outline">
        {movimientos.length === 0 ? (
          <Text style={piezas.ayuda}>Todavía no hay cambios.</Text>
        ) : (
          <Tabla
            cabeza={['Relleno', 'Cambio', 'Quedaron', 'Por qué']}
            anchos={[1.5, 1.1, 1.1, 1.3]}
            filas={movimientos.slice(0, 40).flatMap((m) => {
              const r = rellenos.find((x) => x.id === m.rellenoId);
              if (!r) return [];
              const sube = m.cambio > 0;
              return {
                id: m.id,
                celdas: [
                  r.nombre,
                  <Text key="cambio" style={{ color: sube ? BIEN : colors.textPrimary, fontWeight: '700' }}>
                    {sube ? '+' : '−'}
                    {cantidadConUnidad(r.unidad, Math.abs(m.cambio))}
                  </Text>,
                  cantidadConUnidad(r.unidad, m.quedaron),
                  m.pedidoNumero ? `Pedido #${m.pedidoNumero}` : m.pedidosYaNumero ? `PedidosYa ${m.pedidosYaNumero}` : m.costoId ? 'Compra o preparación' : 'Conteo',
                ],
              };
            })}
          />
        )}
      </Caja>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  vendibles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 16 },
  vendible: { flexGrow: 1, flexBasis: 260, gap: 3 },
  fila: { flexDirection: 'row', gap: spacing.sm, alignItems: 'baseline' },
  barra: { height: 10, minWidth: 2, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: colors.acento },
  detalle: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
});
