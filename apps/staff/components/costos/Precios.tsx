import { Fragment, useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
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
  const { angosta } = usePagina();
  const { width } = useWindowDimensions();
  // Sin la barra lateral ni los márgenes, cuántos cuadros entran por renglón.
  const porRenglon = angosta ? Math.max(1, Math.floor((width - 58) / 282)) : Math.min(4, Math.floor((width - 306) / 282));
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

  const cuentas = (x: (typeof lista)[number]) => {
    const receta = calculo.receta(x.id, canal);
    if (!receta) return [];
    const r = calcularPrecio(calculo, receta, x.precio, canal === 'pedidosya' ? ajustes.comision : 0, ajustes.ganancia, fijos);
    return [{ ...x, receta, r, sabe: r.estado !== 'falta_costo', clave: `${canal} ${x.id}` }];
  };
  type Fila = ReturnType<typeof cuentas>[number];

  const cuadro = ({ nombre, precio, r, sabe, clave }: Fila) => {
    const e = ESTADO[r.estado];
    const abre = abierto === clave;
    return (
      <Pressable
        key={clave}
        accessibilityRole="button"
        accessibilityState={{ expanded: abre }}
        aria-expanded={abre}
        onPress={() => setAbierto(abre ? '' : clave)}
        style={[styles.cuadro, abre && { borderColor: colors.acento }]}
      >
        <View style={styles.nombre}>
          <Text style={[piezas.fuerte, { flex: 1 }]}>{nombre}</Text>
          <Ionicons name={abre ? 'chevron-down' : 'chevron-forward'} size={18} color={colors.acento} />
        </View>
        <View style={styles.tabla}>
          <Dato titulo="Cuesta" valor={sabe ? formatPrice(r.costo) : '–'} />
          <Dato titulo="Vendés a" valor={precio ? formatPrice(precio) : '–'} />
          <Dato titulo="Te queda" valor={sabe && precio ? conSigno(r.queda) : '–'} fuerte />
        </View>
        <Text style={{ color: e.color, fontSize: 13, lineHeight: 19, fontWeight: '600' }}>
          {e.texto}
          {sabe ? (precio ? `, ${conPorciento(r.gana)}` : '') : `: ${enumerar(calculo, r.faltan, 3)}`}
        </Text>
      </Pressable>
    );
  };

  const detalle = ({ id, nombre, receta, r, sabe, clave }: Fila) => (
    <View key={clave} style={styles.detalle}>
      <Text style={piezas.fuerte}>{nombre}</Text>
      {sabe ? (
        <Detalle {...props} id={id} canal={canal} receta={receta} resultado={r} fijos={fijos} />
      ) : (
        <>
          <Text style={piezas.ayuda}>Para saber cuánto cuesta y a cuánto venderlo, falta el costo de {enumerar(calculo, r.faltan)}.</Text>
          <Button label="Escribir costos" variante="contorno" onPress={() => irA('compras', true)} style={styles.boton} />
        </>
      )}
    </View>
  );

  const grupo = (g: (typeof GRUPOS)[number]) => {
    const filas = lista.filter((x) => (g.categorias as readonly string[]).includes(x.categoria)).flatMap(cuentas);
    if (filas.length === 0) return null;
    const renglones = Array.from({ length: Math.ceil(filas.length / porRenglon) }, (_, i) => filas.slice(i * porRenglon, (i + 1) * porRenglon));
    return (
      <Caja key={g.titulo} titulo={g.titulo} icono={g.icono}>
        <View style={{ gap: 12 }}>
          {renglones.map((renglon) => {
            // El detalle se abre a todo el ancho, debajo del renglón del cuadro.
            const elegido = renglon.find((x) => x.clave === abierto);
            return (
              <Fragment key={renglon[0].clave}>
                <View style={styles.renglon}>
                  {renglon.map(cuadro)}
                  {Array.from({ length: porRenglon - renglon.length }, (_, i) => (
                    <View key={i} style={[styles.cuadro, styles.vacio]} />
                  ))}
                </View>
                {elegido ? detalle(elegido) : null}
              </Fragment>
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
      {GRUPOS.map(grupo)}
      <Text style={piezas.ayuda}>
        {canal === 'pedidosya'
          ? 'El porcentaje es qué parte te queda de lo que te deposita PedidosYa. '
          : 'El porcentaje es qué parte del precio de venta te queda. '}
        En los combos se usa el promedio de los rellenos simples: pollo, carne, queso, y porotos con queso.
      </Text>
    </>
  );
}

function Dato({ titulo, valor, fuerte = false }: { titulo: string; valor: string; fuerte?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.nota}>{titulo}</Text>
      <Text style={fuerte ? styles.queda : styles.monto}>{valor}</Text>
    </View>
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
    <>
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
    </>
  );
}

const styles = StyleSheet.create({
  calculo: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  campos: { flexDirection: 'row', gap: 12, maxWidth: 480, flexGrow: 1 },
  campo: { flex: 1 },
  boton: { alignSelf: 'flex-start', minHeight: 46, paddingVertical: 8, paddingHorizontal: 18 },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  renglon: { flexDirection: 'row', gap: 12 },
  cuadro: { flex: 1, minWidth: 0, gap: 6, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: LINEA, backgroundColor: colors.surfaceAlt },
  vacio: { borderColor: 'transparent', backgroundColor: 'transparent' },
  nombre: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabla: { flexDirection: 'row', gap: 8 },
  monto: { color: colors.textPrimary, fontSize: 15, lineHeight: 24 },
  queda: { color: colors.textPrimary, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  detalle: { gap: 14, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.acento },
  dos: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  mitad: { flexGrow: 1, flexBasis: 260, minWidth: 0, gap: 12 },
  barra: { height: 6, minWidth: 2, borderRadius: 3, backgroundColor: colors.acento },
});
