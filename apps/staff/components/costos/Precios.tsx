import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getVentasParaCostos, guardarAjustesCostos, guardarPrecioPedidosYa } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import {
  calcularPrecio, enumerar, formatPrice, leerPesos, numeroCorto, precioDeVenta, SOLO_PEDIDOSYA,
  type Canal, type PrecioCalculado, type Receta,
} from '@sabor/utils';

import { BIEN, LINEA, MAL, usePagina } from '../../constants/panel';
import { Caja } from '../Caja';
import { Campo, Enlace, Opcion, piezas } from '../piezas';
import { Aviso, Renglon, useGuardado, type PropsCostos } from './comun';

const ESTADO: Record<PrecioCalculado['estado'], { texto: string; color: string }> = {
  falta_costo: { texto: 'Falta el costo', color: '#F3A483' },
  falta_precio: { texto: 'Falta el precio', color: colors.textSecondary },
  pierde: { texto: 'Perdés plata', color: MAL },
  poco: { texto: 'Ganás poco', color: '#F3A483' },
  bien: { texto: 'Bien', color: BIEN },
};
const GRUPOS = [
  { titulo: 'Arepas', icono: 'restaurant-outline', categorias: ['arepa'] },
  { titulo: 'Empanadas', icono: 'restaurant-outline', categorias: ['empanada'] },
  { titulo: 'Tequeños', icono: 'restaurant-outline', categorias: ['tequeño'] },
  { titulo: 'Combos', icono: 'cube-outline', categorias: ['combo'] },
  { titulo: 'Otros', icono: 'cafe-outline', categorias: ['bebida', 'postre', 'acompañamiento'] },
] as const;
const conSigno = (n: number) => (n < 0 ? `−${formatPrice(-n)}` : formatPrice(n));
const conPorciento = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n)}%`;
const porciento = (t: string) => Math.min(90, leerPesos(t));

// Cuánto queda de cada producto y a cuánto conviene venderlo.
export function Precios(props: PropsCostos) {
  const { datos, calculo, productos, recargar, irA } = props;
  const { ajustes } = datos;
  const { angosta, dosColumnas } = usePagina();
  const [canal, setCanal] = useState<Canal>('pagina');
  const [abierto, setAbierto] = useState('');
  const [comision, setComision] = useState(String(ajustes.comision));
  const [ganancia, setGanancia] = useState(String(ajustes.ganancia));
  const [entraAlMes, setEntraAlMes] = useState<number | null>(ajustes.ventasMes);
  const { ocupado, aviso, ejecutar } = useGuardado();

  // Sin las ventas por mes escritas, se usan las de los últimos 30 días.
  useEffect(() => {
    if (ajustes.ventasMes) return setEntraAlMes(ajustes.ventasMes);
    let vigente = true;
    const hasta = new Date();
    getVentasParaCostos(new Date(hasta.getTime() - 30 * 86_400_000), hasta)
      .then((v) => vigente && setEntraAlMes(v.pagina.neto + v.pedidosYa.neto))
      .catch(() => vigente && setEntraAlMes(null));
    return () => {
      vigente = false;
    };
  }, [ajustes.ventasMes]);

  // Con más de la mitad en gastos fijos, las ventas cargadas no son todas: no se reparte.
  const parte = ajustes.gastosFijos && entraAlMes ? ajustes.gastosFijos / entraAlMes : 0;
  const fijos = parte > 0.5 ? 0 : parte;
  const cambiaron = porciento(comision) !== ajustes.comision || porciento(ganancia) !== ajustes.ganancia;
  const guardar = () =>
    ejecutar(async () => {
      await guardarAjustesCostos({ ...ajustes, comision: porciento(comision), ganancia: porciento(ganancia) });
      await recargar();
    }, 'Guardado.');

  const lista = [
    ...productos.map((p) => ({ id: p.id, nombre: p.nombre, categoria: p.categoriaBase as string, precio: precioDeVenta(p, canal, datos) })),
    ...(canal === 'pedidosya' ? SOLO_PEDIDOSYA.map((p) => ({ ...p, precio: datos.preciosPedidosYa[p.id] ?? 0 })) : []),
  ];

  const grupo = (g: (typeof GRUPOS)[number]) => {
    const filas = lista.filter((x) => (g.categorias as readonly string[]).includes(x.categoria));
    if (filas.length === 0) return null;
    return (
      <Caja key={g.titulo} titulo={g.titulo} icono={g.icono}>
        <View>
          {angosta ? null : (
            <View style={styles.titulos}>
              <Text style={[styles.nota, { flex: 1 }]}>Producto</Text>
              <Text style={[styles.nota, styles.monto]}>Cuesta</Text>
              <Text style={[styles.nota, styles.monto]}>Vendés a</Text>
              <Text style={[styles.nota, styles.ganas]}>Te queda</Text>
              <View style={{ width: 18 }} />
            </View>
          )}
          {filas.map((x, i) => {
            const receta = calculo.receta(x.id, canal);
            if (!receta) return null;
            const r = calcularPrecio(calculo, receta, x.precio, canal === 'pedidosya' ? ajustes.comision : 0, ajustes.ganancia, fijos);
            const e = ESTADO[r.estado];
            const abre = abierto === `${canal} ${x.id}`;
            const sabe = r.estado !== 'falta_costo';
            return (
              <View key={x.id} style={(i > 0 || !angosta) && styles.linea}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: abre }}
                  aria-expanded={abre}
                  onPress={() => setAbierto(abre ? '' : `${canal} ${x.id}`)}
                  style={styles.fila}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={piezas.fuerte}>{x.nombre}</Text>
                    {angosta ? (
                      <Text style={styles.nota}>
                        {sabe ? `Cuesta ${formatPrice(r.costo)}` : `Falta ${enumerar(calculo, r.faltan, 3)}`}
                        {x.precio ? `, vendés a ${formatPrice(x.precio)}` : ''}
                      </Text>
                    ) : sabe ? null : (
                      <Text style={styles.nota}>Falta {enumerar(calculo, r.faltan, 3)}</Text>
                    )}
                  </View>
                  {angosta ? null : (
                    <>
                      <Text style={[piezas.texto, styles.monto]}>{sabe ? formatPrice(r.costo) : '–'}</Text>
                      <Text style={[piezas.texto, styles.monto]}>{x.precio ? formatPrice(x.precio) : '–'}</Text>
                    </>
                  )}
                  <View style={[{ alignItems: 'flex-end', flexShrink: 0 }, !angosta && styles.ganas]}>
                    <Text style={styles.queda}>{sabe && x.precio ? conSigno(r.queda) : '–'}</Text>
                    <Text style={{ color: e.color, fontSize: 13, fontWeight: '600' }}>
                      {e.texto}
                      {sabe && x.precio ? `, ${conPorciento(r.gana)}` : ''}
                    </Text>
                  </View>
                  <Ionicons name={abre ? 'chevron-down' : 'chevron-forward'} size={18} color={colors.acento} />
                </Pressable>
                {abre ? (
                  sabe ? (
                    <Detalle key={`${canal}${x.id}`} {...props} id={x.id} canal={canal} receta={receta} resultado={r} fijos={fijos} />
                  ) : (
                    <View style={styles.detalle}>
                      <Text style={piezas.ayuda}>Para saber cuánto cuesta y a cuánto venderlo, falta el costo de {enumerar(calculo, r.faltan)}.</Text>
                      <Button label="Escribir costos" variante="contorno" onPress={() => irA('compras', true)} style={styles.boton} />
                    </View>
                  )
                ) : null}
              </View>
            );
          })}
        </View>
      </Caja>
    );
  };

  return (
    <>
      <View style={piezas.opciones}>
        <Opcion texto="Tu página" elegida={canal === 'pagina'} onPress={() => setCanal('pagina')} />
        <Opcion texto="PedidosYa" elegida={canal === 'pedidosya'} onPress={() => setCanal('pedidosya')} />
      </View>
      <Caja titulo="Cómo se calcula" icono="calculator-outline">
        <View style={angosta ? { gap: 14 } : styles.calculo}>
          <View style={styles.campos}>
            <Campo etiqueta="Querés ganar, %" value={ganancia} onChangeText={setGanancia} keyboardType="number-pad" maxLength={2} estilo={styles.campo} />
            <Campo etiqueta="Se queda PedidosYa, %" value={comision} onChangeText={setComision} keyboardType="number-pad" maxLength={2} estilo={styles.campo} />
          </View>
          <Text style={[piezas.ayuda, !angosta && { flex: 1 }]}>
            {!ajustes.gastosFijos
              ? 'No incluye los gastos fijos (alquiler, luz, sueldos): escribilos en Resumen.'
              : fijos
                ? `Los gastos fijos se llevan el ${numeroCorto(fijos * 100, 0)}% de lo que entra.`
                : 'Los gastos fijos no están incluidos: con las ventas cargadas no alcanza para repartirlos. Escribí en Resumen cuánto venden por mes en total.'}
          </Text>
        </View>
        <Aviso aviso={aviso} />
        {cambiaron ? <Button label={ocupado ? '…' : 'Guardar'} disabled={ocupado} onPress={() => void guardar()} style={styles.boton} /> : null}
      </Caja>
      {dosColumnas ? (
        <View style={styles.columnas}>
          {[0, 1].map((lado) => (
            <View key={lado} style={styles.columna}>
              {GRUPOS.filter((_, i) => i % 2 === lado).map(grupo)}
            </View>
          ))}
        </View>
      ) : (
        GRUPOS.map(grupo)
      )}
      <Text style={piezas.ayuda}>
        {canal === 'pedidosya'
          ? 'El porcentaje es qué parte te queda de lo que te deposita PedidosYa. '
          : 'El porcentaje es qué parte del precio de venta te queda. '}
        En los combos se usa el promedio de los rellenos simples: pollo, carne, queso, y porotos con queso.
      </Text>
    </>
  );
}

function Detalle({ datos, calculo, recargar, id, canal, receta, resultado: r, fijos }: PropsCostos & {
  id: string;
  canal: Canal;
  receta: Receta;
  resultado: PrecioCalculado;
  fijos: number;
}) {
  const [prueba, setPrueba] = useState(r.precio ? String(r.precio) : '');
  const { ocupado, aviso, ejecutar } = useGuardado();
  const { ajustes } = datos;
  const precio = leerPesos(prueba);
  const probado = calcularPrecio(calculo, receta, precio, canal === 'pedidosya' ? ajustes.comision : 0, ajustes.ganancia, fijos);

  const comida = Object.entries(receta).filter(([i]) => calculo.grupo(i) !== 'envase');
  const envase = Object.entries(receta).filter(([i]) => calculo.grupo(i) === 'envase');
  const filas = [
    ...comida.map(([i, n]) => ({
      nombre: i === 'aceite' ? 'Aceite para freír' : `${calculo.nombre(i)}, ${calculo.unidad(i) === 'kg' && n < 1 ? `${Math.round(n * 1000)} g` : numeroCorto(n, 2)}`,
      costo: n * calculo.precio(i),
    })),
    { nombre: 'Envase', costo: calculo.costo(Object.fromEntries(envase)) },
  ]
    .filter((x) => x.costo > 0)
    .sort((a, b) => b.costo - a.costo);

  return (
    <View style={styles.detalle}>
      {r.sinSumar.length > 0 ? (
        <Text style={piezas.ayuda}>Todavía no suma: {enumerar(calculo, r.sinSumar, 5)}. El costo real es un poco más alto.</Text>
      ) : null}
      <View style={styles.dos}>
        <View style={styles.mitad}>
          {filas.map((x) => (
            <View key={x.nombre} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={[piezas.texto, { flex: 1 }]}>{x.nombre}</Text>
                <Text style={piezas.fuerte}>{formatPrice(x.costo)}</Text>
              </View>
              <View style={[styles.barra, { width: `${Math.max(1, (x.costo / filas[0].costo) * 100)}%` }]} />
            </View>
          ))}
        </View>
        <View style={styles.mitad}>
          <Renglon linea={false} nombre="Mínimo para no perder" valor={formatPrice(r.minimo)} />
          <Renglon nombre="Sugerido" detalle={`Para ganar el ${numeroCorto(ajustes.ganancia, 0)}%`} valor={r.sugerido ? formatPrice(r.sugerido) : '–'} color={colors.acento} />
          <Campo etiqueta="Probar otro precio, $" value={prueba} onChangeText={setPrueba} keyboardType="number-pad" maxLength={9} />
          {precio ? (
            <Text style={piezas.texto}>
              Te {probado.queda < 0 ? 'faltan' : 'quedan'} <Text style={[piezas.fuerte, { color: ESTADO[probado.estado].color }]}>{formatPrice(Math.abs(probado.queda))}</Text> por unidad ({conPorciento(probado.gana)}).
            </Text>
          ) : null}
          <Aviso aviso={aviso} />
          {canal === 'pagina' ? (
            <Enlace rol="link" texto="Cambiar el precio en Menú" despues="chevron-forward" onPress={() => router.navigate('/menu')} />
          ) : precio && precio !== r.precio ? (
            <>
              <Button
                label={ocupado ? '…' : 'Guardar como precio de PedidosYa'}
                disabled={ocupado}
                onPress={() =>
                  void ejecutar(async () => {
                    await guardarPrecioPedidosYa(id, precio);
                    await recargar();
                  }, 'Guardado.')
                }
              />
              <Text style={piezas.ayuda}>Queda anotado acá para las cuentas. En PedidosYa lo cambiás vos.</Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  columnas: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  columna: { flex: 1, minWidth: 0, gap: 18 },
  calculo: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  titulos: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 6 },
  monto: { width: 68, textAlign: 'right' },
  ganas: { width: 108, textAlign: 'right' },
  campos: { flexDirection: 'row', gap: 12, maxWidth: 480, flexGrow: 1 },
  campo: { flex: 1 },
  boton: { alignSelf: 'flex-start', minHeight: 46, paddingVertical: 8, paddingHorizontal: 18 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingVertical: 10 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  queda: { color: colors.textPrimary, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  detalle: { gap: 14, paddingTop: 4, paddingBottom: 18 },
  dos: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  mitad: { flexGrow: 1, flexBasis: 260, minWidth: 0, gap: 12 },
  barra: { height: 6, minWidth: 2, borderRadius: 3, backgroundColor: colors.acento },
});
