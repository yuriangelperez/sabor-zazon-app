import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NumerosPedidosYa, PedidoInformePedidosYa, Producto, ResultadoImportacion } from '@sabor/types';
import { getNombresPedidosYa, getPedidosYa, getProductos, importarPedidosYa, mensajeError } from '@sabor/api-client';
import { Button, colors, Recargar, spacing, Text, useAlRecargar } from '@sabor/ui';
import { formatPrice, leerInformePedidosYa, normalizarNombre, tequenosEnNombre, textoUso } from '@sabor/utils';

import { Caja } from '../../components/Caja';
import { Desplegable } from '../../components/Desplegable';
import { Opcion, piezas } from '../../components/piezas';
import { BIEN, LINEA, MAL, usePagina } from '../../constants/panel';
import { elegirInforme } from '../../services/elegirInforme';
import { useRellenosStore } from '../../stores/useRellenosStore';

type Rango = 'semana' | 'mes' | 'anterior';
const RANGOS: { id: Rango; label: string }[] = [
  { id: 'semana', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: 'anterior', label: 'Mes pasado' },
];
const SIN_ELEGIR = '-';

function fechasDe(rango: Rango): [Date, Date] {
  const hoy = new Date();
  const dia = (mes: number, d: number) => new Date(hoy.getFullYear(), hoy.getMonth() + mes, d);
  if (rango === 'semana') return [dia(0, hoy.getDate() - 6), dia(0, hoy.getDate() + 1)];
  return rango === 'mes' ? [dia(0, 1), dia(1, 1)] : [dia(-1, 1), dia(0, 1)];
}

const dosCifras = (n: number) => String(n).padStart(2, '0');
function fechaCorta(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1} ${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`;
}
// Tequeños en una cantidad que no está en el menú.
const opcionTequenos = (nombre: string) => {
  const n = tequenosEnNombre(nombre);
  return n ? [{ id: `tequenos:${n}`, label: `${n} tequeños` }] : [];
};
const pedidosTexto = (n: number) => (n === 1 ? '1 pedido' : `${n} pedidos`);
const porcentaje = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)}%` : '0%');

interface Informe {
  pedidos: PedidoInformePedidosYa[];
  porElegir: string[]; // nombres que el panel no conoce
  elegidos: Record<string, string>;
}

// Los pedidos de PedidosYa: se cargan con su informe, descuentan los rellenos y
// se ve cuánto se queda PedidosYa y cuánto deposita.
export default function PedidosYa() {
  const { contenido, angosta } = usePagina();
  const { rellenos, rendimientos, cargar: cargarRellenos } = useRellenosStore();
  const [rango, setRango] = useState<Rango>('mes');
  const [numeros, setNumeros] = useState<NumerosPedidosYa | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [informe, setInforme] = useState<Informe | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const traer = useCallback(() => getPedidosYa(...fechasDe(rango)), [rango]);
  useEffect(() => {
    let vigente = true;
    traer()
      .then((n) => vigente && setNumeros(n))
      .catch((err) => vigente && setError(mensajeError(err)));
    return () => {
      vigente = false;
    };
  }, [traer]);
  useEffect(() => {
    getProductos()
      .then(setProductos)
      .catch((err) => setError(mensajeError(err)));
  }, []);
  useAlRecargar(async () => {
    try {
      setNumeros(await traer());
      setProductos(await getProductos());
      setError(null);
    } catch (err) {
      setError(mensajeError(err));
    }
  });

  // Los productos del menú y los rellenos que solo existen dentro de los combos.
  const opciones = useMemo(() => {
    const lista = productos.map((p) => ({ id: p.id, label: p.nombre }));
    for (const id of new Set(rendimientos.map((r) => r.productoId))) {
      if (!lista.some((x) => x.id === id)) {
        const texto = id.replace(/-/g, ' ');
        lista.push({ id, label: `${texto.charAt(0).toUpperCase()}${texto.slice(1)} (en combos)` });
      }
    }
    return [
      { id: SIN_ELEGIR, label: 'Elegí qué producto es' },
      { id: '', label: 'No usa rellenos' },
      ...lista.sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [productos, rendimientos]);

  const ejecutar = async (accion: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setOcupado(false);
    }
  };

  const elegir = () =>
    ejecutar(async () => {
      const texto = await elegirInforme();
      if (texto == null) return;
      setResultado(null);
      setInforme(null);
      const pedidos = leerInformePedidosYa(texto);
      const conocidos = await getNombresPedidosYa();
      const porElegir = [...new Set(pedidos.flatMap((p) => p.usos.map((u) => u.nombre)))].filter((n) => !(n in conocidos));
      // Si se llama igual que en el menú, ya queda elegido (se puede cambiar).
      const elegidos = Object.fromEntries(
        porElegir.map((n) => [n, productos.find((p) => normalizarNombre(p.nombre) === n)?.id ?? opcionTequenos(n)[0]?.id ?? SIN_ELEGIR])
      );
      setInforme({ pedidos, porElegir, elegidos });
    });

  const guardar = () =>
    ejecutar(async () => {
      if (!informe) return;
      const r = await importarPedidosYa(informe.pedidos, informe.elegidos);
      setInforme(null);
      setResultado(r);
      // Lo guardado ya está: si falla la recarga, el error no lo desmiente.
      setNumeros(await traer());
      await cargarRellenos();
    });

  const validos = informe?.pedidos.filter((p) => !p.cancelado) ?? [];
  const suma = (campo: 'vendido' | 'neto') => validos.reduce((acc, p) => acc + p[campo], 0);
  const fechas = (informe?.pedidos ?? []).map((p) => p.fecha).sort();
  const dia = (f: string) => `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
  const faltaElegir = informe ? Object.values(informe.elegidos).includes(SIN_ELEGIR) : false;
  const descontado = resultado ? textoUso(resultado.descontado, rellenos) : '';

  const otros = numeros
    ? numeros.vendido - numeros.comision - numeros.pagoEnLinea - numeros.cargoPlus - numeros.impuestos - numeros.neto
    : 0;

  return (
    <ScrollView style={styles.pantalla} contentContainerStyle={contenido} refreshControl={<Recargar />}>
      <Caja titulo="Cargar el informe" icono="cloud-upload-outline">
        <Text style={[piezas.ayuda, styles.parrafo]}>
          Descargá de PedidosYa el informe de pedidos (orderDetails.csv) y subilo acá sin abrirlo. Los pedidos que ya estaban no se
          cargan dos veces.
        </Text>
        <Text style={[piezas.ayuda, styles.parrafo]}>
          Subilo antes de contar los rellenos: si contás uno después de un pedido, ese pedido ya no lo descuenta.
        </Text>
        {error ? <Text accessibilityLiveRegion="polite" style={piezas.error}>{error}</Text> : null}

        {resultado ? (
          <View style={piezas.recuadro} accessibilityLiveRegion="polite">
            <Text style={piezas.exito}>
              {resultado.nuevos === 0 ? 'No había pedidos nuevos.' : resultado.nuevos === 1 ? 'Se cargó 1 pedido nuevo.' : `Se cargaron ${resultado.nuevos} pedidos nuevos.`}
              {resultado.yaEstaban > 0 ? ` ${pedidosTexto(resultado.yaEstaban)} ya ${resultado.yaEstaban === 1 ? 'estaba' : 'estaban'}.` : ''}
            </Text>
            {descontado ? <Text style={piezas.texto}>Se descontó: {descontado}.</Text> : null}
            {resultado.yaContados > 0 ? (
              <Text style={piezas.texto}>
                {pedidosTexto(resultado.yaContados)} de antes de tu último conteo: lo que ya habías contado no se descontó otra vez.
              </Text>
            ) : null}
          </View>
        ) : null}

        {informe ? (
          <View style={piezas.recuadro}>
            <Text style={piezas.fuerte}>
              {pedidosTexto(informe.pedidos.length)}, del {dia(fechas[0])} al {dia(fechas[fechas.length - 1])}
            </Text>
            <Text style={piezas.texto}>
              Vendiste {formatPrice(suma('vendido'))} y PedidosYa te deposita {formatPrice(suma('neto'))}.
            </Text>
            {informe.porElegir.length > 0 ? (
              <>
                <Text style={piezas.texto}>
                  Estos nombres son nuevos. Decí qué producto de tu menú es cada uno para descontar los rellenos; se pregunta una sola vez.
                </Text>
                {informe.porElegir.map((n) => (
                  <View key={n} style={[styles.nombre, angosta && { flexDirection: 'column', alignItems: 'stretch' }]}>
                    <Text style={[piezas.texto, !angosta && { flex: 1 }]}>{n}</Text>
                    <View style={!angosta && { flex: 1 }}>
                      <Desplegable
                        titulo={`Qué producto es ${n}`}
                        valor={informe.elegidos[n]}
                        opciones={[...opciones, ...opcionTequenos(n)]}
                        onChange={(id) => setInforme({ ...informe, elegidos: { ...informe.elegidos, [n]: id } })}
                      />
                    </View>
                  </View>
                ))}
              </>
            ) : null}
            <View style={piezas.dosBotones}>
              <Button label="Descartar" variante="contorno" disabled={ocupado} onPress={() => setInforme(null)} style={piezas.medio} />
              <Button label={ocupado ? '…' : 'Cargar pedidos'} disabled={ocupado || faltaElegir} onPress={() => void guardar()} style={piezas.medio} />
            </View>
          </View>
        ) : (
          <Button
            label={ocupado ? 'Leyendo…' : 'Elegir el informe'}
            disabled={ocupado}
            onPress={() => void elegir()}
            icono={<Ionicons name="document-attach-outline" size={18} color={colors.sobreAcento} />}
            style={styles.elegir}
          />
        )}
      </Caja>

      <View style={piezas.opciones}>
        {RANGOS.map((r) => (
          <Opcion key={r.id} texto={r.label} elegida={rango === r.id} onPress={() => setRango(r.id)} />
        ))}
      </View>

      {!numeros ? (
        error ? null : <ActivityIndicator color={colors.acento} style={{ marginTop: spacing.lg }} />
      ) : (
        <>
          {numeros.lista.length > 0 ? (
            <Caja titulo="Cuánto te queda" icono="wallet-outline">
              <Renglon nombre={`Vendido en ${pedidosTexto(numeros.pedidos)}`} valor={formatPrice(numeros.vendido)} fuerte />
              <Renglon nombre="Servicio por ventas" valor={`−${formatPrice(numeros.comision)}`} />
              <Renglon nombre="Servicio de pago en línea" valor={`−${formatPrice(numeros.pagoEnLinea)}`} />
              <Renglon nombre="Cargo por pedidos con Plus" valor={`−${formatPrice(numeros.cargoPlus)}`} />
              <Renglon nombre="IVA de esos cargos" valor={`−${formatPrice(numeros.impuestos)}`} />
              {Math.abs(otros) >= 1 ? (
                <Renglon nombre="Otros cargos y ajustes" valor={`${otros > 0 ? '−' : '+'}${formatPrice(Math.abs(otros))}`} />
              ) : null}
              <Renglon
                nombre={`Se queda PedidosYa (${porcentaje(numeros.vendido - numeros.neto, numeros.vendido)})`}
                valor={`−${formatPrice(numeros.vendido - numeros.neto)}`}
                linea
              />
              <View style={[styles.renglon, styles.linea]}>
                <Text style={[piezas.fuerte, { flex: 1 }]}>Te deposita PedidosYa</Text>
                <Text style={styles.total}>{formatPrice(numeros.neto)}</Text>
              </View>
              <Text style={piezas.ayuda}>
                Lo que te cuesta la mercadería se resta en Costos.
                {numeros.cancelados > 0 ? ` No incluye ${pedidosTexto(numeros.cancelados)} con cancelación.` : ''}
              </Text>
            </Caja>
          ) : null}

          <Caja titulo="Pedidos" icono="receipt-outline">
            {numeros.lista.length === 0 ? (
              <Text style={piezas.ayuda}>
                No hay pedidos cargados de este período.
                {numeros.ultimo ? ` El último que cargaste es del ${fechaCorta(numeros.ultimo)}.` : ''}
              </Text>
            ) : (
              numeros.lista.map((p, i) => (
                <View key={p.numero} style={[styles.pedido, i > 0 && styles.linea]}>
                  <View style={styles.renglon}>
                    <Text style={[piezas.ayuda, { flex: 1 }]}>
                      {fechaCorta(p.fecha)} · {p.numero}
                    </Text>
                    <Text style={[piezas.ayuda, { color: p.cancelado ? MAL : BIEN }]}>{p.estado}</Text>
                  </View>
                  <Text style={piezas.texto}>{p.articulos}</Text>
                  {p.cancelado ? null : (
                    <Text style={piezas.ayuda}>
                      Vendido {formatPrice(p.vendido)}, te deposita <Text style={piezas.fuerte}>{formatPrice(p.neto)}</Text> (se queda{' '}
                      {porcentaje(p.vendido - p.neto, p.vendido)})
                    </Text>
                  )}
                </View>
              ))
            )}
          </Caja>
        </>
      )}
    </ScrollView>
  );
}

function Renglon({ nombre, valor, fuerte, linea }: { nombre: string; valor: string; fuerte?: boolean; linea?: boolean }) {
  return (
    <View style={[styles.renglon, linea && styles.linea]}>
      <Text style={[fuerte ? piezas.fuerte : piezas.texto, { flex: 1 }]}>{nombre}</Text>
      <Text style={fuerte ? piezas.fuerte : piezas.texto}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  parrafo: { maxWidth: 640 },
  elegir: { alignSelf: 'flex-start', minHeight: 48, paddingVertical: 8, paddingHorizontal: 18 },
  nombre: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  linea: { borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 12 },
  pedido: { gap: 4 },
  total: { color: colors.acento, fontSize: 22, lineHeight: 28, fontWeight: '700' },
});
