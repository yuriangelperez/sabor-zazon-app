import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { NumerosPedidosYa, NumerosTablero } from '@sabor/types';
import { getPedidosYa, getTablero, mensajeError, suscribirPedidos } from '@sabor/api-client';
import { colors, Recargar, spacing, Text, useAlRecargar } from '@sabor/ui';
import { cantidadConUnidad, formatPrice, quedaPoco } from '@sabor/utils';

import { Caja } from '../../components/Caja';
import { GraficoVentas } from '../../components/GraficoVentas';
import { TotalCobrado } from '../../components/TotalCobrado';
import { Enlace, Nivel, Opcion, piezas } from '../../components/piezas';
import { BIEN, COLORES_GRAFICO, MAL, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { armarSerie, calcularPeriodo, compararCon, type Periodo } from '../../services/periodos';

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
];
const enPedidos = (n: number) => (n === 1 ? '1 pedido' : `${n} pedidos`);
const diferencia = (n: number) => (n === 0 ? 'Igual' : n > 0 ? `+${n}` : `−${-n}`);

// Solo la dueña: ventas del período contra el anterior a esta misma altura.
export default function Tablero() {
  const { contenido, angosta, dosColumnas } = usePagina();
  const [periodo, setPeriodo] = useState<Periodo>('hoy');
  const [datos, setDatos] = useState<{ periodo: Periodo; ahora: NumerosTablero; antes: NumerosTablero; pedidosYa: NumerosPedidosYa } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rellenos = useRellenosStore((s) => s.rellenos);

  const cargar = useCallback(async () => {
    const p = calcularPeriodo(periodo, new Date());
    const [ahora, antes, pedidosYa] = await Promise.all([
      getTablero(p.desde, p.hasta, periodo === 'hoy' ? 'hora' : 'dia'),
      getTablero(p.antesDesde, p.antesHasta, 'dia'),
      getPedidosYa(p.desde, p.hasta),
    ]);
    return { periodo, ahora, antes, pedidosYa };
  }, [periodo]);

  useEffect(() => {
    let vigente = true; // si se cambia de período antes de que llegue la respuesta
    const traer = () =>
      cargar()
        .then((d) => {
          if (!vigente) return;
          setDatos(d);
          setError(null);
        })
        .catch((err) => vigente && setError(mensajeError(err)));
    void traer();
    const desuscribir = suscribirPedidos(() => void traer());
    return () => {
      vigente = false;
      desuscribir();
    };
  }, [cargar]);

  useAlRecargar(async () => {
    try {
      setDatos(await cargar());
      setError(null);
    } catch (err) {
      setError(mensajeError(err));
    }
  });

  const p = useMemo(() => calcularPeriodo(datos?.periodo ?? 'hoy', new Date()), [datos]);
  if (!datos) {
    return error ? (
      <Text style={[piezas.error, { padding: spacing.md }]}>{error}</Text>
    ) : (
      <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.xl }} />
    );
  }

  const { ahora, antes, pedidosYa } = datos;
  const ticket = (n: NumerosTablero) => (n.pedidos ? Math.round(n.ventas / n.pedidos) : 0);
  const topeVendidos = Math.max(1, ...ahora.masVendidos.map((x) => x.cantidad));
  const indicadores: { nombre: string; valor: string; delta?: string | null; nota?: string; destacado?: boolean; menosEsMejor?: boolean }[] = [
    { nombre: 'Ventas del local', valor: formatPrice(ahora.ventas), delta: compararCon(ahora.ventas, antes.ventas), destacado: true },
    { nombre: 'Envíos para el delivery', valor: formatPrice(ahora.envios), nota: ahora.conEnvio ? `Para pagarle por ${enPedidos(ahora.conEnvio)}` : 'No hubo envíos' },
    { nombre: 'Propinas', valor: formatPrice(ahora.propinas), nota: ahora.conPropina ? `En ${enPedidos(ahora.conPropina)}, aparte de las ventas` : 'Nadie dejó propina' },
    { nombre: 'Pedidos', valor: String(ahora.pedidos), delta: compararCon(ahora.pedidos, antes.pedidos) },
    { nombre: 'Promedio por pedido', valor: formatPrice(ticket(ahora)), delta: compararCon(ticket(ahora), ticket(antes)) },
    { nombre: 'Cancelados', valor: String(ahora.cancelados), delta: diferencia(ahora.cancelados - antes.cancelados), menosEsMejor: true },
  ];

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={contenido} refreshControl={<Recargar />}>
      {error ? <Text style={piezas.error}>{error}</Text> : null}
      <View style={styles.periodos}>
        {PERIODOS.map((x) => (
          <Opcion key={x.id} texto={x.label} elegida={periodo === x.id} onPress={() => setPeriodo(x.id)} />
        ))}
        <Text style={styles.detalle}>{p.fecha}</Text>
      </View>

      <View style={[styles.grilla, angosta && { gap: 10 }]}>
        {indicadores.map((k) => (
          <View key={k.nombre} style={[piezas.tarjeta, styles.indicador, angosta && styles.indicadorAngosto, { flexBasis: dosColumnas ? '30%' : '40%' }]}>
            <Text style={piezas.ayuda}>{k.nombre}</Text>
            <Text style={[styles.valor, angosta && { fontSize: 21 }, k.destacado && { color: colors.acento }]} numberOfLines={1} adjustsFontSizeToFit>
              {k.valor}
            </Text>
            {k.nota ? (
              <Text style={styles.delta}>{k.nota}</Text>
            ) : k.delta ? (
              <Text style={styles.delta}>
                <Text style={{ color: k.delta === 'Igual' || k.delta.startsWith('−') === !!k.menosEsMejor ? BIEN : MAL, fontWeight: '700' }}>{k.delta}</Text> {p.contra}
              </Text>
            ) : (
              <Text style={styles.delta}>Sin ventas para comparar</Text>
            )}
          </View>
        ))}
      </View>
      {ahora.pedidos ? <TotalCobrado monto={ahora.cobrado} /> : null}

      <View style={styles.grilla}>
        <GraficoVentas
          key={datos.periodo}
          titulo={datos.periodo === 'hoy' ? 'Ventas por hora' : 'Ventas por día'}
          serie={armarSerie(datos.periodo, ahora.serie, pedidosYa.lista, new Date())}
          style={styles.ancha}
        />
        <Caja
          titulo="Rellenos disponibles"
          icono="layers-outline"
          style={styles.angosta}
          derecha={<Enlace rol="link" texto="Ver todo" despues="chevron-forward" onPress={() => router.navigate('/rellenos')} />}
        >
          {rellenos.map((r) => (
            <View key={r.id} style={{ gap: 6 }}>
              <View style={styles.renglon}>
                <Text style={[piezas.fuerte, { flex: 1 }]}>{r.nombre}</Text>
                <Text style={piezas.texto}>{r.cantidad == null ? 'Sin contar' : cantidadConUnidad(r.unidad, r.cantidad)}</Text>
              </View>
              <Nivel parte={(r.cantidad ?? 0) / Math.max(0.001, r.avisarCon * 5)} poco={quedaPoco(r)} agotado={r.agotadoSolo} />
              {quedaPoco(r) ? (
                <View style={[styles.renglon, { gap: 5 }]}>
                  <Ionicons name="warning-outline" size={16} color="#F3A483" />
                  <Text style={{ color: '#F3A483', fontSize: 13, fontWeight: '600' }}>{r.agotadoSolo ? 'Agotado' : 'Queda poco'}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </Caja>
      </View>

      <View style={styles.grilla}>
        <Caja titulo="Lo más vendido" icono="flame-outline" style={styles.tercio}>
          {ahora.masVendidos.length === 0 ? <Text style={styles.detalle}>Todavía no hay ventas.</Text> : null}
          {ahora.masVendidos.map((x) => (
            <View key={x.nombre} style={{ gap: 4 }}>
              <View style={styles.renglon}>
                <Text style={[piezas.texto, { flex: 1 }]} numberOfLines={1}>
                  {x.nombre}
                </Text>
                <Text style={piezas.fuerte}>{x.cantidad}</Text>
              </View>
              <View style={[styles.barra, { width: `${(x.cantidad / topeVendidos) * 100}%` }]} />
            </View>
          ))}
        </Caja>
        <Caja titulo="Medios de pago" icono="card-outline" style={styles.tercio}>
          <Reparto
            partes={[
              ['Transferencia', ahora.pagos.billetera_virtual_alias],
              ['Efectivo', ahora.pagos.efectivo],
              ['Mercado Pago', ahora.pagos.billetera_virtual_checkout],
              ['Tarjeta', ahora.pagos.tarjeta],
            ]}
          />
        </Caja>
        <Caja titulo="Entrega" icono="bicycle-outline" style={styles.tercio}>
          <Reparto
            partes={[
              ['Delivery', ahora.entregas.delivery],
              ['Retiro en el local', ahora.entregas.retiro_local],
            ]}
          />
        </Caja>
      </View>

      <Caja
        titulo="PedidosYa"
        icono="bag-handle-outline"
        derecha={<Enlace rol="link" texto="Cargar informe" despues="chevron-forward" onPress={() => router.navigate('/pedidosya')} />}
      >
        {pedidosYa.pedidos === 0 ? (
          <Text style={styles.detalle}>No hay pedidos cargados de este período. Para verlos, cargá el informe de PedidosYa.</Text>
        ) : (
          <>
            <Renglon nombre={pedidosYa.pedidos === 1 ? 'Vendido en 1 pedido' : `Vendido en ${pedidosYa.pedidos} pedidos`} valor={formatPrice(pedidosYa.vendido)} />
            <Renglon nombre="Se quedó PedidosYa" valor={`−${formatPrice(pedidosYa.vendido - pedidosYa.neto)}`} />
            <Renglon nombre="Te deposita PedidosYa" valor={formatPrice(pedidosYa.neto)} />
            <View style={styles.totales}>
              <Renglon nombre="Ventas totales (local y PedidosYa)" valor={formatPrice(ahora.ventas + pedidosYa.vendido)} destacado />
              <Renglon nombre="Te entra, sin lo que cobra PedidosYa" valor={formatPrice(ahora.ventas + pedidosYa.neto)} />
              <Text style={piezas.ayuda}>
                Local {formatPrice(ahora.ventas)} y PedidosYa {formatPrice(pedidosYa.vendido)}. Falta restar la mercadería y los gastos.
              </Text>
            </View>
          </>
        )}
      </Caja>

      <Pressable accessibilityRole="link" onPress={() => router.navigate('/resumen')} style={[piezas.tarjeta, styles.historial]}>
        <Ionicons name="document-text-outline" size={20} color={colors.acento} />
        <Text style={[piezas.fuerte, { flex: 1 }]}>Ver todos los pedidos</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>
    </ScrollView>
  );
}

function Renglon({ nombre, valor, destacado }: { nombre: string; valor: string; destacado?: boolean }) {
  return (
    <View style={styles.renglon}>
      <Text style={[destacado ? piezas.fuerte : piezas.texto, { flex: 1 }]}>{nombre}</Text>
      <Text style={[piezas.fuerte, destacado && { color: colors.acento }]}>{valor}</Text>
    </View>
  );
}

// Una barra partida en colores fijos (cada medio conserva el suyo) con su leyenda.
function Reparto({ partes }: { partes: [string, number | undefined][] }) {
  const total = partes.reduce((acc, [, n]) => acc + (n ?? 0), 0);
  if (!total) return <Text style={styles.detalle}>Todavía no hay pedidos.</Text>;
  return (
    <>
      <View style={styles.reparto} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {partes.map(([nombre, n], i) =>
          n ? <View key={nombre} style={{ flex: n, borderRadius: 4, backgroundColor: COLORES_GRAFICO[i] }} /> : null
        )}
      </View>
      {partes.map(([nombre, n = 0], i) => (
        <View key={nombre} style={styles.renglon}>
          <View style={[styles.muestra, { backgroundColor: COLORES_GRAFICO[i] }]} />
          <Text style={[piezas.texto, { flex: 1 }]}>{nombre}</Text>
          <Text style={piezas.fuerte}>{Math.round((n / total) * 100)}%</Text>
          <Text style={[styles.detalle, { width: 86, textAlign: 'right' }]}>{n === 1 ? '1 pedido' : `${n} pedidos`}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  periodos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  indicador: { flexGrow: 1, minWidth: 0, gap: 2, paddingHorizontal: 18, paddingVertical: 16 },
  indicadorAngosto: { paddingHorizontal: 14, paddingVertical: 12 },
  valor: { color: colors.textPrimary, fontSize: 28, lineHeight: 36, fontWeight: '700' },
  delta: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
  ancha: { flexGrow: 1.75, flexBasis: 320, minWidth: 0 },
  angosta: { flexGrow: 1, flexBasis: 280 },
  tercio: { flexGrow: 1, flexBasis: 260 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 21 },
  totales: { gap: 12, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border },
  barra: { height: 10, minWidth: 2, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: colors.acento },
  reparto: { flexDirection: 'row', gap: 2, height: 28 },
  muestra: { width: 12, height: 12, borderRadius: 3 },
  historial: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingHorizontal: 18 },
  detalle: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
});
