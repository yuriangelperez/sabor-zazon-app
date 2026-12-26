import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing, Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { COLORES_GRAFICO, LINEA } from '../constants/panel';
import type { Canal, PuntoSerie } from '../services/periodos';
import { Caja } from './Caja';
import { Enlace, Opcion } from './piezas';

const ALTO = 230;
const pedidos = (n: number) => (n === 1 ? '1 pedido' : `${n} pedidos`);

// El salto entre líneas: 1, 2 o 5 por una potencia de 10, con 4 líneas como mucho.
function escala(maximo: number): { paso: number; tope: number } {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, maximo / 4)));
  const paso = [1, 2, 5, 10].map((n) => n * base).find((p) => maximo / p <= 4) ?? base * 10;
  return { paso, tope: Math.ceil(maximo / paso) * paso };
}

function montoCorto(n: number): string {
  if (n >= 1_000_000) return `$${String(Math.round(n / 100_000) / 10).replace('.', ',')} M`;
  return n >= 1000 ? `$${Math.round(n / 1000)} mil` : `$${n}`;
}

// "$ 1.500 de envío y $ 500 de propina"; vacío si no hubo.
const extras = (s: PuntoSerie) =>
  [s.envios > 0 && `${formatPrice(s.envios)} de envío`, s.propinas > 0 && `${formatPrice(s.propinas)} de propina`].filter(Boolean).join(' y ');

const CANALES: { id: Canal; label: string; vacio: string }[] = [
  { id: 'ambos', label: 'Ambos', vacio: 'Todavía no hay ventas en este período.' },
  { id: 'local', label: 'Local', vacio: 'Todavía no hay ventas del local en este período.' },
  { id: 'pedidosya', label: 'PedidosYa', vacio: 'No hay pedidos de PedidosYa cargados de este período.' },
];
// PedidosYa en rojo, como su marca, y el local en azul.
const COLOR_LOCAL = COLORES_GRAFICO[1];
const COLOR_PEYA = '#E5484D';

// Ventas por hora o por día, del local, de PedidosYa o de los dos apilados. Al pasar el mouse o tocar una barra se ve su
// detalle; "Ver tabla" muestra los mismos números en texto.
export function GraficoVentas({ titulo, serie: puntos, style }: { titulo: string; serie: PuntoSerie[]; style?: StyleProp<ViewStyle> }) {
  const [tabla, setTabla] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  const [canal, setCanal] = useState<Canal>('ambos');
  const local = (s: PuntoSerie) => (canal === 'pedidosya' ? 0 : s.ventas);
  const peya = (s: PuntoSerie) => (canal === 'local' ? 0 : s.ventasPeya);
  const total = (s: PuntoSerie) => local(s) + peya(s);
  const cuantos = (s: PuntoSerie) => pedidos((canal === 'pedidosya' ? 0 : s.pedidos) + (canal === 'local' ? 0 : s.pedidosPeya));
  // De dónde salió cada parte, y el envío y la propina, que van aparte de las ventas.
  const aclaracion = (s: PuntoSerie) =>
    [
      canal === 'ambos' && s.ventasPeya > 0 && `Local ${formatPrice(s.ventas)}, PedidosYa ${formatPrice(s.ventasPeya)}`,
      canal !== 'pedidosya' && extras(s) && `Aparte, ${extras(s)}`,
    ]
      .filter(Boolean)
      .join('. ');
  const serie = puntos.some((s) => total(s) > 0) ? puntos : [];
  const { paso, tope } = escala(Math.max(1, ...serie.map(total)));
  const alto = (monto: number) => Math.max(2, (monto / tope) * ALTO);
  const lineas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => i * paso);
  const punto = serie.find((s) => s.clave === elegida);

  return (
    <Caja
      titulo={titulo}
      icono="stats-chart-outline"
      style={style}
      derecha={
        serie.length ? (
          <Enlace
            icono={tabla ? 'stats-chart-outline' : 'list-outline'}
            texto={tabla ? 'Ver gráfico' : 'Ver tabla'}
            onPress={() => setTabla(!tabla)}
          />
        ) : null
      }
    >
      <View style={styles.canales}>
        {CANALES.map((c) => (
          <Opcion key={c.id} texto={c.label} elegida={canal === c.id} onPress={() => setCanal(c.id)} />
        ))}
      </View>
      {serie.length === 0 ? (
        <Text style={styles.vacio}>{CANALES.find((c) => c.id === canal)?.vacio}</Text>
      ) : tabla ? (
        <ScrollView style={{ maxHeight: ALTO + 60 }} nestedScrollEnabled>
          {serie.map((s) => (
            <View key={s.clave} style={styles.renglon}>
              <View style={{ flex: 1 }}>
                <Text style={styles.texto}>{s.nombre}</Text>
                {aclaracion(s) ? <Text style={styles.extras}>{aclaracion(s)}</Text> : null}
              </View>
              <Text style={styles.fuerte}>{formatPrice(total(s))}</Text>
              <Text style={styles.cantidad}>{cuantos(s)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View>
          <View style={styles.detalle}>
            {punto ? (
              <Text style={styles.texto} accessibilityLiveRegion="polite">
                <Text style={styles.fuerte}>{formatPrice(total(punto))}</Text> {punto.nombre}, {cuantos(punto)}
                {aclaracion(punto) ? `. ${aclaracion(punto)}` : ''}
              </Text>
            ) : null}
          </View>
          <View style={{ height: ALTO }}>
            {lineas.map((v) => (
              <View key={v} style={[styles.linea, { bottom: (v / tope) * ALTO }]}>
                <Text style={styles.eje}>{montoCorto(v)}</Text>
                <View style={styles.guia} />
              </View>
            ))}
            <View style={styles.columnas}>
              {serie.map((s) => (
                <Pressable
                  key={s.clave}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.nombre}: ${formatPrice(total(s))}, ${cuantos(s)}${canal === 'ambos' && aclaracion(s) ? `. ${aclaracion(s)}` : ''}`}
                  onHoverIn={() => setElegida(s.clave)}
                  onHoverOut={() => setElegida(null)}
                  onPress={() => setElegida(s.clave)}
                  style={styles.columna}
                >
                  <View style={[styles.barra, elegida != null && elegida !== s.clave && { opacity: 0.45 }]}>
                    {peya(s) > 0 ? <View style={{ height: alto(peya(s)), backgroundColor: COLOR_PEYA }} /> : null}
                    {local(s) > 0 ? <View style={{ height: alto(local(s)), backgroundColor: COLOR_LOCAL }} /> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.columnas, styles.ejeX]}>
            {serie.map((s) => (
              <View key={s.clave} style={styles.columna}>
                <Text style={[styles.eje, styles.ejeXTexto]} numberOfLines={1}>
                  {s.eje}
                </Text>
              </View>
            ))}
          </View>
          {canal === 'ambos' ? (
            <View style={styles.leyenda}>
              {([['Local', COLOR_LOCAL], ['PedidosYa', COLOR_PEYA]] as const).map(([nombre, color]) => (
                <View key={nombre} style={styles.referencia}>
                  <View style={[styles.muestra, { backgroundColor: color }]} />
                  <Text style={styles.extras}>{nombre}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </Caja>
  );
}

const IZQUIERDA = 58;
const styles = StyleSheet.create({
  vacio: { color: colors.textSecondary, fontSize: 14, paddingVertical: spacing.xl, textAlign: 'center' },
  canales: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  leyenda: { flexDirection: 'row', gap: 16, marginLeft: 58, marginTop: 6 },
  referencia: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  muestra: { width: 12, height: 12, borderRadius: 3 },
  detalle: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  linea: { position: 'absolute', left: 0, right: 0, height: 0, flexDirection: 'row', alignItems: 'center' },
  eje: { width: IZQUIERDA - 8, color: colors.textSecondary, fontSize: 11, textAlign: 'right' },
  guia: { flex: 1, height: 1, marginLeft: 8, backgroundColor: LINEA },
  columnas: { position: 'absolute', left: IZQUIERDA, right: 0, top: 0, bottom: 0, flexDirection: 'row' },
  columna: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end' },
  barra: { width: '78%', maxWidth: 24, borderTopLeftRadius: radii.sm / 2, borderTopRightRadius: radii.sm / 2, overflow: 'hidden', gap: 2 },
  ejeX: { position: 'relative', left: 0, marginLeft: IZQUIERDA, height: 22 },
  ejeXTexto: { minWidth: 30, textAlign: 'center' },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border },
  texto: { color: colors.textPrimary, fontSize: 14 },
  fuerte: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  extras: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  cantidad: { width: 84, color: colors.textSecondary, fontSize: 13, textAlign: 'right' },
});
