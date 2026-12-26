import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import type { VentasCanal, VentasParaCostos } from '@sabor/types';
import { getVentasParaCostos, guardarAjustesCostos, mensajeError } from '@sabor/api-client';
import { Button, colors, Text, useAlRecargar } from '@sabor/ui';
import {
  cambiosDePrecio, enumerar, faltaPrincipal, formatPrice, leerPesos, mercaderiaVendida, PREPARACIONES,
  type Canal,
} from '@sabor/utils';

import { BIEN, COLORES_GRAFICO, MAL, usePagina } from '../../constants/panel';
import { calcularPeriodo, type Periodo } from '../../services/periodos';
import { Caja } from '../Caja';
import { BotonNeutro, Campo, Enlace, Opcion, piezas } from '../piezas';
import { Aviso, fechaCorta, Renglon, useGuardado, type PropsCostos } from './comun';

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
];
const DIAS_MES = 30;
const conSigno = (n: number) => (n < 0 ? `−${formatPrice(-n)}` : formatPrice(n));

// Cómo va el negocio: lo que se vendió menos la mercadería, PedidosYa y los gastos fijos.
export function Resumen({ datos, calculo, productos, recargar, irA }: PropsCostos) {
  const { dosColumnas } = usePagina();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [ventas, setVentas] = useState<{ periodo: Periodo; v: VentasParaCostos } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fijos, setFijos] = useState(datos.ajustes.gastosFijos ? String(datos.ajustes.gastosFijos) : '');
  const [alMes, setAlMes] = useState(datos.ajustes.ventasMes ? String(datos.ajustes.ventasMes) : '');
  const { ocupado, aviso, ejecutar } = useGuardado();

  const traer = useCallback(async () => {
    const p = calcularPeriodo(periodo, new Date());
    return { periodo, v: await getVentasParaCostos(p.desde, p.hasta) };
  }, [periodo]);
  useEffect(() => {
    let vigente = true;
    traer()
      .then((v) => {
        if (!vigente) return;
        setVentas(v);
        setError(null);
      })
      .catch((err) => vigente && setError(mensajeError(err)));
    return () => {
      vigente = false;
    };
  }, [traer]);

  useAlRecargar(async () => setVentas(await traer()));

  const p = calcularPeriodo(ventas?.periodo ?? periodo, new Date());
  const dias = Math.max(1, Math.round((new Date().setHours(24, 0, 0, 0) - p.desde.getTime()) / 86_400_000));

  const ajustesCambiaron =
    leerPesos(fijos) !== datos.ajustes.gastosFijos || (leerPesos(alMes) || null) !== datos.ajustes.ventasMes;
  const guardarAjustes = () =>
    ejecutar(async () => {
      await guardarAjustesCostos({ ...datos.ajustes, gastosFijos: leerPesos(fijos), ventasMes: leerPesos(alMes) || null });
      await recargar();
    }, 'Guardado.');

  const canal = (v: VentasCanal, c: Canal) => ({ ...v, m: mercaderiaVendida(calculo, v, c, productos) });
  const cuenta = () => {
    if (!ventas) return null;
    const pagina = canal(ventas.v.pagina, 'pagina');
    const pedidosYa = canal(ventas.v.pedidosYa, 'pedidosya');
    const vendido = pagina.vendido + pedidosYa.vendido;
    const mercaderia = pagina.m.costo + pedidosYa.m.costo;
    const comision = pedidosYa.vendido - pedidosYa.neto;
    // Si se sabe cuánto venden por mes, a estas ventas les toca solo su parte:
    // lo que se vende en el mostrador también paga los gastos fijos.
    const { gastosFijos, ventasMes } = datos.ajustes;
    const gastos = ventasMes ? gastosFijos * Math.min(1, vendido / ventasMes) : (gastosFijos / DIAS_MES) * dias;
    return {
      pagina, pedidosYa, vendido, mercaderia, comision, gastos,
      queda: vendido - mercaderia - comision - gastos,
      falta: [...new Set([...pagina.m.falta, ...pedidosYa.m.falta])],
      sinCosto: [...new Set([...pagina.m.sinCosto, ...pedidosYa.m.sinCosto])],
    };
  };
  const n = cuenta();

  const detalleGastos = !datos.ajustes.gastosFijos
    ? 'Escribilos acá abajo'
    : datos.ajustes.ventasMes
      ? 'La parte que les toca a estas ventas'
      : `La parte de ${dias === 1 ? 'un día' : `${dias} días`}`;

  const ultimaCompra = [...datos.registros].reverse().find((r) => r.tipo === 'compra');
  const cambios = cambiosDePrecio(calculo);
  const partes: [string, number][] = n
    ? [
        ['Mercadería', n.mercaderia],
        ['PedidosYa', n.comision],
        ['Gastos fijos', n.gastos],
        ['Ganancia', Math.max(0, n.queda)],
      ]
    : [];

  return (
    <>
      <View style={[piezas.opciones, { alignItems: 'center' }]}>
        {PERIODOS.map((x) => (
          <Opcion key={x.id} texto={x.label} elegida={periodo === x.id} onPress={() => setPeriodo(x.id)} />
        ))}
        <Text style={piezas.ayuda}>{p.fecha}</Text>
      </View>
      {error ? <Text style={piezas.error}>{error}</Text> : null}

      <Caja titulo="Cómo te va" icono="wallet-outline">
        {!n ? (
          error ? null : <ActivityIndicator color={colors.acento} />
        ) : n.vendido === 0 ? (
          <Text style={piezas.ayuda}>Todavía no hay ventas de este período. Las de tu página entran solas; las de PedidosYa, cuando subís el informe.</Text>
        ) : (
          <>
            <View>
              <Text style={piezas.ayuda}>
                {n.queda < 0 ? 'Perdiste' : n.falta.length || n.sinCosto.length ? 'Te quedó, sin contar los costos que faltan' : 'Te quedó de ganancia'}
              </Text>
              <Text style={[styles.grande, { color: n.queda < 0 ? MAL : BIEN }]}>{formatPrice(Math.abs(n.queda))}</Text>
            </View>
            {n.falta.length > 0 ? (
              <View style={piezas.recuadro}>
                <Text style={piezas.texto}>
                  Falta cuánto te cuesta: {enumerar(calculo, n.falta, 5)}. Hasta que lo cargues, el resultado real es peor que este número.
                </Text>
                <Button label="Escribir costos" variante="contorno" onPress={() => irA('compras', true)} style={styles.boton} />
              </View>
            ) : null}
            {n.sinCosto.length > 0 ? (
              <Text style={piezas.ayuda}>No sé cuánto cuesta: {n.sinCosto.join(', ')}. La venta está sumada, pero no se restó su costo.</Text>
            ) : null}
            <Renglon nombre="Vendiste" valor={formatPrice(n.vendido)} detalle="Sin el envío ni la propina" />
            <Renglon nombre="Te costó la mercadería" valor={`−${formatPrice(n.mercaderia)}`} detalle="Comida y envases de lo que vendiste, al costo de hoy" />
            <Renglon nombre="Se quedó PedidosYa" valor={`−${formatPrice(n.comision)}`} />
            <Renglon
              nombre="Gastos fijos"
              valor={`−${formatPrice(n.gastos)}`}
              detalle={detalleGastos}
            />
            <View style={{ gap: 8 }}>
              <Text style={piezas.ayuda}>De cada $100 que vendiste</Text>
              <View style={styles.pila} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {partes.map(([t, x], i) => (x > 0 ? <View key={t} style={{ flex: x, borderRadius: 4, backgroundColor: COLORES_GRAFICO[i] }} /> : null))}
              </View>
              <View style={styles.leyenda}>
                {partes.map(([t, x], i) => (
                  <View key={t} style={styles.parte}>
                    <View style={[styles.muestra, { backgroundColor: COLORES_GRAFICO[i] }]} />
                    <Text style={piezas.texto}>
                      {t} <Text style={piezas.fuerte}>{conSigno(Math.round(((t === 'Ganancia' ? n.queda : x) / n.vendido) * 100))}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}
      </Caja>

      <Caja titulo="Gastos del local" icono="home-outline">
        <View style={styles.campos}>
          <Campo
            etiqueta="Gastos fijos por mes, $"
            value={fijos}
            onChangeText={setFijos}
            keyboardType="number-pad"
            maxLength={12}
            placeholder="Alquiler, luz, gas, sueldos"
            estilo={styles.campo}
          />
          <Campo
            etiqueta="Cuánto venden por mes en total, $ (si lo sabés)"
            value={alMes}
            onChangeText={setAlMes}
            keyboardType="number-pad"
            maxLength={13}
            placeholder="Con lo del mostrador"
            estilo={styles.campo}
          />
        </View>
        <Text style={piezas.ayuda}>
          Con esos dos números, los precios sugeridos incluyen la parte de los gastos fijos. Si no sabés cuánto venden, dejalo vacío y se usa lo
          que hay cargado de los últimos 30 días. Lo que venden en el mostrador y no se carga en Pedidos no está en la cuenta de arriba.
        </Text>
        <Aviso aviso={aviso} />
        {ajustesCambiaron ? (
          <Button label={ocupado ? '…' : 'Guardar'} disabled={ocupado} onPress={() => void guardarAjustes()} style={styles.boton} />
        ) : null}
      </Caja>

      <Caja titulo="De dónde salen los números" icono="download-outline">
        <View style={styles.fuente}>
          <View style={styles.fuenteTexto}>
            <Text style={piezas.fuerte}>Ventas de PedidosYa</Text>
            <Text style={piezas.ayuda}>
              {ventas?.v.pedidosYa.pedidos ? `${ventas.v.pedidosYa.pedidos} pedidos cargados de este período` : 'No hay pedidos cargados de este período'}
            </Text>
          </View>
          <Button label="Subir informe" onPress={() => router.navigate('/pedidosya')} style={styles.boton} />
        </View>
        <View style={styles.fuente}>
          <View style={styles.fuenteTexto}>
            <Text style={piezas.fuerte}>Compras</Text>
            <Text style={piezas.ayuda}>{ultimaCompra ? `La última: ${ultimaCompra.lugar ?? 'Compra'}, ${fechaCorta(ultimaCompra.creadoEn)}` : 'Todavía no cargaste ninguna'}</Text>
          </View>
          <BotonNeutro texto="Cargar compra" icono="add" onPress={() => irA('compras')} />
        </View>
        <View>
          <Text style={piezas.fuerte}>Ventas de tu página</Text>
          <Text style={piezas.ayuda}>Entran solas desde Pedidos.</Text>
        </View>
      </Caja>

      <View style={dosColumnas && styles.columnas}>
        {n && n.vendido > 0 ? (
          <Caja titulo="Dónde ganás más" icono="bag-handle-outline" style={dosColumnas && styles.columna}>
            {([['Tu página', n.pagina], ['PedidosYa', n.pedidosYa]] as const).map(([t, x], i) => {
              const queda = x.neto - x.m.costo;
              return (
                <Renglon
                  key={t}
                  linea={i > 0}
                  nombre={t}
                  detalle={x.vendido ? `Vendiste ${formatPrice(x.vendido)}. Te queda el ${Math.round((queda / x.vendido) * 100)}%` : 'Sin ventas'}
                  valor={conSigno(queda)}
                />
              );
            })}
            <Text style={piezas.ayuda}>Antes de restar los gastos fijos.</Text>
          </Caja>
        ) : null}
        <Caja titulo="Lo que cambió de precio" icono="trending-up-outline" style={dosColumnas && styles.columna}>
          {cambios.length === 0 ? (
            <Text style={piezas.ayuda}>{ultimaCompra ? 'Nada cambió desde la compra anterior.' : 'Se ve desde la segunda compra de cada cosa.'}</Text>
          ) : (
            cambios.map((x, i) => (
              <Renglon
                key={x.id}
                linea={i > 0}
                nombre={calculo.nombre(x.id)}
                detalle={`Ahora ${formatPrice(x.ahora)} por ${calculo.por(x.id)}`}
                valor={`${x.cambio > 0 ? 'Subió' : 'Bajó'} ${Math.round(Math.abs(x.cambio) * 100)}%`}
                color={x.cambio > 0 ? MAL : BIEN}
              />
            ))
          )}
        </Caja>
      </View>

      <Caja titulo="Cuánto cuesta lo que preparan" icono="layers-outline">
        {Object.keys(PREPARACIONES).map((id, i) => {
          const falta = calculo.falta([id]);
          const sinPrecio = faltaPrincipal(calculo, [id]).length > 0 || !calculo.precio(id);
          const notas = [
            calculo.tanda(id).ejemplo ? 'Con cantidades de ejemplo, hasta que cargues una preparación' : '',
            falta.length ? `Falta ${enumerar(calculo, falta, 3)}` : '',
          ].filter(Boolean);
          return (
            <Renglon
              key={id}
              linea={i > 0}
              nombre={calculo.nombre(id)}
              detalle={notas.length ? `${notas.join('. ')}.` : undefined}
              valor={sinPrecio ? '–' : `${formatPrice(calculo.precio(id))} por ${calculo.por(id)}`}
            />
          );
        })}
        <Enlace texto="Cargar una preparación" despues="chevron-forward" onPress={() => irA('preparar')} />
      </Caja>
      <Text style={piezas.ayuda}>Si sos responsable inscripto, falta restar el IVA de tus ventas.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  grande: { fontSize: 32, lineHeight: 42, fontWeight: '700' },
  boton: { alignSelf: 'flex-start', minHeight: 46, paddingVertical: 8, paddingHorizontal: 18 },
  pila: { flexDirection: 'row', gap: 2, height: 24 },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 },
  parte: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  muestra: { width: 12, height: 12, borderRadius: 3 },
  campos: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  campo: { flexGrow: 1, flexBasis: 260, maxWidth: 420 },
  fuente: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  fuenteTexto: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
  columnas: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  columna: { flex: 1 },
});
