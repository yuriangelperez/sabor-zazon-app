import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { EstadoPedido, Pedido } from '@sabor/types';
import { colors, spacing, Text } from '@sabor/ui';

import { TarjetaPedido } from '../../components/TarjetaPedido';
import { LINEA, usePagina } from '../../constants/panel';
import { usePedidosEnVivoStore } from '../../stores/usePedidosEnVivo';

const COLUMNAS: { estado: EstadoPedido; titulo: string; corto: string; color: string; vacio: string }[] = [
  { estado: 'por_aceptar', titulo: 'Por aceptar', corto: 'Por aceptar', color: colors.acento, vacio: 'Sin pedidos nuevos' },
  { estado: 'en_preparacion', titulo: 'En preparación', corto: 'En cocina', color: '#3987e5', vacio: 'Nada en la cocina' },
  { estado: 'listo', titulo: 'Listos para entregar', corto: 'Listos', color: colors.success, vacio: 'Nada esperando' },
];

// Con menos ancho que esto se ve una sola columna por vez.
const ANCHO_TRES_COLUMNAS = 760;
// Y con menos que esto, las tres columnas van más pegadas.
const ANCHO_COMODO = 900;

// RF-09: pedidos en curso, en tiempo real. En la compu, las tres columnas; en
// el celular, una por pantalla y se pasa deslizando o tocando su nombre.
export default function Pedidos() {
  const { pedidos, cargando, error, cargar } = usePedidosEnVivoStore();
  const { borde } = usePagina();
  const [ancho, setAncho] = useState(0);
  const deslizable = useRef<ScrollView>(null);
  const [pestana, setPestana] = useState<EstadoPedido>('por_aceptar');
  const [refrescando, setRefrescando] = useState(false);
  const [, setTic] = useState(0);

  // Actualiza "hace X min" y el aviso de demora.
  useEffect(() => {
    const intervalo = setInterval(() => setTic((t) => t + 1), 30_000);
    return () => clearInterval(intervalo);
  }, []);

  const refrescar = async () => {
    setRefrescando(true);
    await cargar();
    setRefrescando(false);
  };

  if (cargando) return <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />;

  const porEstado = (estado: EstadoPedido) => pedidos.filter((p) => p.estado === estado);

  const irA = (estado: EstadoPedido) => {
    setPestana(estado);
    deslizable.current?.scrollTo({ x: COLUMNAS.findIndex((c) => c.estado === estado) * ancho, animated: true });
  };

  return (
    <View style={styles.pantalla} onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
      {error ? (
        <View style={styles.error}>
          <Ionicons name="warning-outline" size={18} color={colors.textPrimary} />
          <Text style={styles.errorTexto}>{error}</Text>
        </View>
      ) : null}

      {ancho >= ANCHO_TRES_COLUMNAS ? (
        <View style={[styles.columnas, { paddingHorizontal: borde }, ancho < ANCHO_COMODO && { gap: 10 }]}>
          {COLUMNAS.map((c) => (
            <View key={c.estado} style={styles.columna}>
              <Columna {...c} pegada={ancho < ANCHO_COMODO} pedidos={porEstado(c.estado)} refrescando={refrescando} onRefrescar={refrescar} />
            </View>
          ))}
        </View>
      ) : (
        <>
          <View style={[styles.pestanas, { paddingHorizontal: borde }]}>
            {COLUMNAS.map((c) => {
              const activa = pestana === c.estado;
              const cantidad = porEstado(c.estado).length;
              return (
                <Pressable
                  key={c.estado}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: activa }}
                  onPress={() => irA(c.estado)}
                  style={[styles.pestana, activa && { borderBottomColor: c.color }]}
                >
                  <Text style={[styles.pestanaTexto, activa && styles.pestanaTextoActiva]} numberOfLines={1}>
                    {c.corto}
                  </Text>
                  <View style={[styles.contador, { backgroundColor: c.color }]}>
                    <Text style={[styles.contadorTexto, { color: '#09090B' }]}>{cantidad}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <ScrollView
            ref={deslizable}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(e) => {
              const visible = COLUMNAS[Math.round(e.nativeEvent.contentOffset.x / Math.max(1, ancho))];
              if (visible && visible.estado !== pestana) setPestana(visible.estado);
            }}
          >
            {COLUMNAS.map((c) => (
              <View key={c.estado} style={{ width: ancho, paddingHorizontal: borde }}>
                <Columna {...c} pedidos={porEstado(c.estado)} refrescando={refrescando} onRefrescar={refrescar} />
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

function Columna({
  titulo,
  color,
  vacio,
  pegada,
  pedidos,
  refrescando,
  onRefrescar,
}: {
  titulo: string;
  color: string;
  vacio: string;
  pegada?: boolean;
  pedidos: Pedido[];
  refrescando: boolean;
  onRefrescar: () => void;
}) {
  return (
    <View style={[styles.lista, { borderTopColor: color }, pegada && { paddingHorizontal: 8 }]}>
      <View style={styles.encabezado}>
        <Text accessibilityRole="header" style={styles.columnaTitulo}>
          {titulo}
        </Text>
        <View style={styles.contador}>
          <Text style={styles.contadorTexto}>{pedidos.length}</Text>
        </View>
      </View>
      <ScrollView
        style={{ flexGrow: 0 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 14, paddingBottom: 16 }}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={onRefrescar} tintColor={colors.acento} />}
      >
        {pedidos.length === 0 ? <Text style={styles.vacio}>{vacio}</Text> : pedidos.map((p) => <TarjetaPedido key={p.id} pedido={p} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  error: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', backgroundColor: colors.cerrado, padding: spacing.sm },
  errorTexto: { color: colors.textPrimary, flex: 1, fontSize: 13 },

  columnas: { flex: 1, flexDirection: 'row', gap: 16, paddingTop: 4, paddingBottom: 16, width: '100%' },
  columna: { flex: 1, minWidth: 0 },
  lista: {
    flexShrink: 1,
    gap: 14,
    paddingTop: 14,
    paddingHorizontal: 14,
    borderTopWidth: 3,
    borderRadius: 10,
    backgroundColor: '#0F0F11',
    overflow: 'hidden',
  },
  encabezado: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  columnaTitulo: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },

  pestanas: { flexDirection: 'row', gap: 6, paddingBottom: 12 },
  pestana: {
    flexGrow: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderBottomWidth: 2,
    borderBottomColor: LINEA,
  },
  pestanaTexto: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  pestanaTextoActiva: { color: colors.textPrimary },
  contador: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LINEA,
  },
  contadorTexto: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  vacio: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', paddingVertical: 26 },
});
