import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { acentoAlpha, colors, radii, spacing, Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { LINEA } from '../constants/panel';
import type { PuntoSerie } from '../services/periodos';
import { Caja } from './Caja';
import { Enlace } from './piezas';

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

// Ventas por hora o por día. Al pasar el mouse o tocar una barra se ve su
// detalle; "Ver tabla" muestra los mismos números en texto.
export function GraficoVentas({ titulo, serie, style }: { titulo: string; serie: PuntoSerie[]; style?: StyleProp<ViewStyle> }) {
  const [tabla, setTabla] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  const { paso, tope } = escala(Math.max(1, ...serie.map((s) => s.ventas)));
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
      {serie.length === 0 ? (
        <Text style={styles.vacio}>Todavía no hay ventas en este período.</Text>
      ) : tabla ? (
        <ScrollView style={{ maxHeight: ALTO + 60 }} nestedScrollEnabled>
          {serie.map((s) => (
            <View key={s.clave} style={styles.renglon}>
              <View style={{ flex: 1 }}>
                <Text style={styles.texto}>{s.nombre}</Text>
                {s.propinas > 0 ? <Text style={styles.propina}>{formatPrice(s.propinas)} de propina</Text> : null}
              </View>
              <Text style={styles.fuerte}>{formatPrice(s.ventas)}</Text>
              <Text style={styles.cantidad}>{pedidos(s.pedidos)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View>
          <View style={styles.detalle}>
            {punto ? (
              <Text style={styles.texto} accessibilityLiveRegion="polite">
                <Text style={styles.fuerte}>{formatPrice(punto.ventas)}</Text> {punto.nombre}, {pedidos(punto.pedidos)}
                {punto.propinas > 0 ? `, ${formatPrice(punto.propinas)} de propina` : ''}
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
                  accessibilityLabel={`${s.nombre}: ${formatPrice(s.ventas)}, ${pedidos(s.pedidos)}`}
                  onHoverIn={() => setElegida(s.clave)}
                  onHoverOut={() => setElegida(null)}
                  onPress={() => setElegida(s.clave)}
                  style={styles.columna}
                >
                  <View
                    style={[
                      styles.barra,
                      { height: Math.max(s.ventas ? 2 : 0, (s.ventas / tope) * ALTO) },
                      elegida != null && elegida !== s.clave && { backgroundColor: acentoAlpha(0.45) },
                    ]}
                  />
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
        </View>
      )}
    </Caja>
  );
}

const IZQUIERDA = 58;
const styles = StyleSheet.create({
  vacio: { color: colors.textSecondary, fontSize: 14, paddingVertical: spacing.xl, textAlign: 'center' },
  detalle: { minHeight: 26, alignItems: 'flex-end' },
  linea: { position: 'absolute', left: 0, right: 0, height: 0, flexDirection: 'row', alignItems: 'center' },
  eje: { width: IZQUIERDA - 8, color: colors.textSecondary, fontSize: 11, textAlign: 'right' },
  guia: { flex: 1, height: 1, marginLeft: 8, backgroundColor: LINEA },
  columnas: { position: 'absolute', left: IZQUIERDA, right: 0, top: 0, bottom: 0, flexDirection: 'row' },
  columna: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end' },
  barra: { width: '78%', maxWidth: 24, borderTopLeftRadius: radii.sm / 2, borderTopRightRadius: radii.sm / 2, backgroundColor: colors.acento },
  ejeX: { position: 'relative', left: 0, marginLeft: IZQUIERDA, height: 22 },
  ejeXTexto: { minWidth: 30, textAlign: 'center' },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border },
  texto: { color: colors.textPrimary, fontSize: 14 },
  fuerte: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  propina: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  cantidad: { width: 84, color: colors.textSecondary, fontSize: 13, textAlign: 'right' },
});
