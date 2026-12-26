import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { UnidadInsumo } from '@sabor/types';
import { agregarInsumo, borrarCosto } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import { formatPrice, leerCantidad, leerPesos, repartirCompra } from '@sabor/utils';

import { LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { Caja } from '../Caja';
import { Desplegable } from '../Desplegable';
import { BotonNeutro, Campo, Enlace, Interruptor, Opcion, piezas } from '../piezas';
import { Aviso, BotonIcono, CampoFila, fechaCorta, FilaRegistro, useGuardado, type PropsCostos } from './comun';

const VACIA = { id: '', cantidad: '', monto: '' };
const UNIDADES: UnidadInsumo[] = ['kg', 'litros', 'unid.'];

export function Compras(props: PropsCostos & { soloCosto: boolean; setSoloCosto: (v: boolean) => void }) {
  const { soloCosto, setSoloCosto } = props;
  return (
    <>
      <View style={piezas.opciones}>
        <Opcion texto="Hice una compra" elegida={!soloCosto} onPress={() => setSoloCosto(false)} />
        <Opcion texto="Solo sé cuánto cuesta" elegida={soloCosto} onPress={() => setSoloCosto(true)} />
      </View>
      {soloCosto ? <SoloCosto {...props} /> : <Compra {...props} />}
    </>
  );
}

// Una compra: el precio de cada cosa, o el total y se reparte.
function Compra({ datos, calculo, registrar, recargar }: PropsCostos) {
  const { dosColumnas, angosta } = usePagina();
  const cargarRellenos = useRellenosStore((s) => s.cargar);
  const [lugar, setLugar] = useState('');
  const [filas, setFilas] = useState([VACIA]);
  const [total, setTotal] = useState('');
  const [suma, setSuma] = useState(true);
  const [nuevo, setNuevo] = useState<{ nombre: string; unidad: UnidadInsumo } | null>(null);
  const { ocupado, aviso, ejecutar, avisar, limpiar } = useGuardado();

  const cambiar = (i: number, c: Partial<typeof VACIA>) => {
    limpiar();
    setFilas(filas.map((f, j) => (j === i ? { ...f, ...c } : f)));
  };
  const opciones = [
    { id: '', label: 'Elegir' },
    ...calculo.insumos.map((id) => ({ id, label: calculo.nombre(id) })).sort((a, b) => a.label.localeCompare(b.label, 'es')),
  ];
  const escritas = filas.filter((f) => f.id || f.cantidad || f.monto);
  const completas = escritas.length > 0 && escritas.every((f) => f.id && leerCantidad(f.cantidad));
  const leidas = escritas.map((f) => ({ id: f.id, cantidad: leerCantidad(f.cantidad) ?? 0, monto: leerPesos(f.monto) }));
  const reparto = (() => {
    if (!completas) return { detalle: null, error: null };
    try {
      return { detalle: repartirCompra(calculo, leidas, leerPesos(total)), error: null };
    } catch (err) {
      return { detalle: null, error: (err as Error).message };
    }
  })();
  const totalCompra = leerPesos(total) || leidas.reduce((acc, f) => acc + f.monto, 0);

  const pie = (i: number): string => {
    const f = filas[i];
    const d = reparto.detalle?.[escritas.indexOf(f)];
    const cantidad = leerCantidad(f.cantidad);
    const monto = d?.monto ?? leerPesos(f.monto);
    if (!f.id || !cantidad || !monto) return '';
    const unidad = monto / cantidad;
    const precio = `${formatPrice(unidad)} por ${calculo.por(f.id)}`;
    if (d?.aproximado) return `Aproximado: ${formatPrice(monto)}, a ${precio}`;
    const antes = calculo.pagado[f.id]?.slice(-1)[0];
    if (!antes) return precio;
    const cambio = Math.round((unidad / antes - 1) * 100);
    return `${precio}, ${cambio === 0 ? 'igual' : `${Math.abs(cambio)}% ${cambio > 0 ? 'más' : 'menos'}`} que la última vez`;
  };

  const guardar = async () => {
    if (!completas) return avisar('Falta elegir qué compraste o la cantidad.');
    if (!reparto.detalle) return avisar(reparto.error ?? 'Falta cuánto pagaste.');
    const bien = await ejecutar(async () => {
      await registrar({ tipo: 'compra', lugar, detalle: reparto.detalle!, mueveStock: suma });
      await Promise.all([recargar(), cargarRellenos()]);
    }, 'Compra guardada. Los costos ya se actualizaron.');
    if (bien) {
      setLugar('');
      setFilas([VACIA]);
      setTotal('');
    }
  };
  const agregar = async () => {
    const nombre = nuevo?.nombre.trim();
    if (!nuevo || !nombre) return avisar('Escribí el nombre.');
    const id = `propio-${Date.now()}`;
    const bien = await ejecutar(async () => {
      await agregarInsumo({ id, nombre, unidad: nuevo.unidad });
      await recargar();
    }, `${nombre} quedó en la lista.`);
    if (!bien) return;
    const libre = filas.findIndex((f) => !f.id);
    setFilas(libre < 0 ? [...filas, { ...VACIA, id }] : filas.map((f, i) => (i === libre ? { ...f, id } : f)));
    setNuevo(null);
  };

  const compras = datos.registros.filter((r) => r.tipo === 'compra').reverse();
  return (
    <View style={dosColumnas ? styles.columnas : styles.pila}>
      <Caja titulo="Cargar una compra" icono="receipt-outline" style={dosColumnas && { flex: 1.3 }}>
        <Text style={piezas.ayuda}>
          Poné cuánto pagaste por cada cosa. Si solo sabés el total, dejá esos precios vacíos y escribí el total abajo: se reparte según los kilos.
        </Text>
        <Campo etiqueta="Dónde compraste" value={lugar} onChangeText={setLugar} maxLength={60} placeholder="Ej: Verdulería" />
        {filas.map((f, i) => (
          <View key={i} style={styles.compra}>
            <View style={angosta ? styles.pilaChica : styles.renglon}>
              <View style={{ flex: angosta ? undefined : 1.4, minWidth: 0, gap: 6 }}>
                <Text style={piezas.etiqueta}>Qué</Text>
                <Desplegable titulo="Qué compraste" valor={f.id} opciones={opciones} onChange={(id) => cambiar(i, { id })} />
              </View>
              <View style={[styles.renglon, { flex: angosta ? undefined : 1.8 }]}>
                <Campo
                  etiqueta={f.id ? `Cantidad, ${calculo.unidad(f.id)}` : 'Cantidad'}
                  value={f.cantidad}
                  onChangeText={(cantidad) => cambiar(i, { cantidad })}
                  keyboardType="decimal-pad"
                  maxLength={8}
                  estilo={{ flex: 1 }}
                />
                <Campo
                  etiqueta="Pagaste, $"
                  value={f.monto}
                  onChangeText={(monto) => cambiar(i, { monto })}
                  keyboardType="number-pad"
                  maxLength={12}
                  placeholder="Si lo sabés"
                  estilo={{ flex: 1.2 }}
                />
                <BotonIcono
                  icono="close"
                  etiqueta="Quitar renglón"
                  onPress={() => setFilas(filas.length > 1 ? filas.filter((_, j) => j !== i) : [VACIA])}
                />
              </View>
            </View>
            {pie(i) ? <Text style={styles.nota}>{pie(i)}</Text> : null}
          </View>
        ))}
        <BotonNeutro texto="Agregar otra cosa" icono="add" onPress={() => setFilas([...filas, VACIA])} />
        {nuevo ? (
          <View style={piezas.recuadro}>
            <Campo etiqueta="Nombre" value={nuevo.nombre} onChangeText={(nombre) => setNuevo({ ...nuevo, nombre })} maxLength={40} placeholder="Ej: Nuggets" />
            <View style={piezas.opciones}>
              {UNIDADES.map((u) => (
                <Opcion key={u} texto={u} elegida={nuevo.unidad === u} onPress={() => setNuevo({ ...nuevo, unidad: u })} />
              ))}
            </View>
            <View style={piezas.dosBotones}>
              <Button label="Descartar" variante="contorno" onPress={() => setNuevo(null)} style={piezas.medio} />
              <Button label={ocupado ? '…' : 'Agregar'} disabled={ocupado} onPress={() => void agregar()} style={piezas.medio} />
            </View>
          </View>
        ) : (
          <Enlace texto="No está en la lista" onPress={() => setNuevo({ nombre: '', unidad: 'kg' })} />
        )}
        <Campo
          etiqueta="Total que pagaron, $ (si no sabés el precio de cada cosa)"
          value={total}
          onChangeText={(t) => {
            limpiar();
            setTotal(t);
          }}
          keyboardType="number-pad"
          maxLength={12}
          placeholder="Ej: 120000"
        />
        <View style={piezas.linea}>
          <Text style={[piezas.ayuda, { flex: 1 }]}>Sumar al stock. Apagalo si ya contaste con esta compra adentro.</Text>
          <Interruptor valor={suma} onCambio={setSuma} etiqueta="Sumar al stock" />
        </View>
        {reparto.error && leerPesos(total) ? <Text style={piezas.error}>{reparto.error}</Text> : null}
        <Aviso aviso={aviso} />
        <View style={piezas.linea}>
          <Text style={piezas.texto}>Total</Text>
          <Text style={styles.total}>{formatPrice(totalCompra)}</Text>
        </View>
        <Button label={ocupado ? '…' : 'Guardar compra'} disabled={ocupado} onPress={() => void guardar()} />
      </Caja>
      <Caja titulo="Compras cargadas" icono="time-outline" style={dosColumnas && { flex: 1 }}>
        {compras.length === 0 ? <Text style={piezas.ayuda}>Todavía no cargaste ninguna.</Text> : null}
        {compras.slice(0, 30).map((r, i) => (
          <FilaRegistro
            key={r.id}
            registro={r}
            primera={i === 0}
            titulo={r.lugar ?? 'Compra'}
            detalle={`${fechaCorta(r.creadoEn)}: ${r.detalle.map((d) => calculo.nombre(d.id).toLowerCase()).join(', ')}${r.detalle.some((d) => d.aproximado) ? ' (precios aproximados)' : ''}`}
            valor={formatPrice(r.detalle.reduce((acc, d) => acc + (d.monto ?? 0), 0))}
            onBorrar={async (id) => {
              await borrarCosto(id);
              await Promise.all([recargar(), cargarRellenos()]);
            }}
          />
        ))}
      </Caja>
    </View>
  );
}

const GRUPOS = [
  { id: 'principal', titulo: 'Lo principal', icono: 'restaurant-outline', ayuda: 'Con esto ya tenés una primera idea de cuánto cuesta cada producto.' },
  { id: 'condimento', titulo: 'Verduras y condimentos', icono: 'leaf-outline', ayuda: 'Si no sabés alguno, dejalo vacío y sumalo después.' },
  { id: 'envase', titulo: 'Envases y bolsas', icono: 'bag-handle-outline', ayuda: 'Si viene en paquete, poné el precio del paquete y cuántos trae. Ej: $5.000 por 100.' },
  { id: 'producto', titulo: 'Lo que se compra hecho', icono: 'cube-outline', ayuda: 'Productos de tu menú que no se preparan en el local.' },
] as const;
const ETIQUETA: Record<string, string> = { kg: 'Kg', litros: 'Litros', rollos: 'Rollos', 'unid.': 'Unidades' };

// Cuánto sale cada cosa, sin haberla comprado. No cambia el stock.
function SoloCosto({ datos, calculo, registrar, recargar }: PropsCostos) {
  const { dosColumnas } = usePagina();
  const [escrito, setEscrito] = useState<Record<string, { monto: string; cantidad: string }>>({});
  const { ocupado, aviso, ejecutar, limpiar } = useGuardado();

  const leer = (id: string) => {
    const e = escrito[id];
    const monto = leerPesos(e?.monto ?? '');
    const cantidad = leerCantidad(e?.cantidad ?? '1');
    return monto && cantidad ? { id, monto, cantidad } : null;
  };
  const listos = Object.keys(escrito).flatMap((id) => leer(id) ?? []);
  const cambiar = (id: string, c: Partial<{ monto: string; cantidad: string }>) => {
    limpiar();
    setEscrito({ ...escrito, [id]: { ...(escrito[id] ?? { monto: '', cantidad: '1' }), ...c } });
  };
  const guardar = async () => {
    const bien = await ejecutar(async () => {
      await registrar({ tipo: 'costo', detalle: listos });
      await recargar();
    }, listos.length === 1 ? 'Costo guardado.' : 'Costos guardados.');
    if (bien) setEscrito({});
  };

  const fila = (id: string, i: number) => {
    const nuevo = leer(id);
    const hoy = calculo.precio(id);
    return (
      <View key={id} style={[styles.costo, i > 0 && styles.linea]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={piezas.texto}>{calculo.nombre(id)}</Text>
          <Text style={[styles.nota, nuevo ? { color: colors.acento } : !hoy && { color: '#F3A483' }]}>
            {nuevo ? `${formatPrice(nuevo.monto / nuevo.cantidad)} por ${calculo.por(id)}` : hoy ? `Hoy ${formatPrice(hoy)} por ${calculo.por(id)}` : 'Falta'}
          </Text>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={piezas.etiqueta}>Sale, $</Text>
          <CampoFila monto etiqueta={`Cuánto sale ${calculo.nombre(id)}, en pesos`} valor={escrito[id]?.monto ?? ''} onCambio={(monto) => cambiar(id, { monto })} ancho={104} />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={piezas.etiqueta}>{ETIQUETA[calculo.unidad(id)] ?? 'Cantidad'}</Text>
          <CampoFila etiqueta={`Por cuánto, en ${calculo.unidad(id)}`} valor={escrito[id]?.cantidad ?? '1'} onCambio={(cantidad) => cambiar(id, { cantidad })} ancho={72} />
        </View>
      </View>
    );
  };
  const grupo = (g: (typeof GRUPOS)[number]) => {
    const ids = calculo.insumos.filter((id) => calculo.grupo(id) === g.id);
    if (ids.length === 0) return null;
    return (
      <Caja key={g.id} titulo={g.titulo} icono={g.icono}>
        <Text style={piezas.ayuda}>{g.ayuda}</Text>
        <View>{ids.map(fila)}</View>
      </Caja>
    );
  };
  const guardados = datos.registros.filter((r) => r.tipo === 'costo').reverse();
  const guardarBoton = (
    <View style={{ gap: 8 }}>
      <Aviso aviso={aviso} />
      <Button
        label={ocupado ? '…' : listos.length > 1 ? `Guardar ${listos.length} costos` : 'Guardar costo'}
        disabled={ocupado || listos.length === 0}
        onPress={() => void guardar()}
      />
    </View>
  );

  return (
    <>
      <Text style={piezas.intro}>
        Escribí lo que sepas, aunque sea aproximado. No suma stock, y cuando cargues una compra se actualiza con lo que pagaste.
      </Text>
      <View style={dosColumnas ? styles.columnas : styles.pila}>
        <View style={[styles.pila, dosColumnas && { flex: 1 }]}>
          {grupo(GRUPOS[0])}
          {guardarBoton}
          {dosColumnas ? grupo(GRUPOS[3]) : null}
          {dosColumnas ? grupo(GRUPOS[2]) : null}
        </View>
        <View style={[styles.pila, dosColumnas && { flex: 1 }]}>
          {grupo(GRUPOS[1])}
          {dosColumnas ? null : grupo(GRUPOS[2])}
          {dosColumnas ? null : grupo(GRUPOS[3])}
          {dosColumnas ? null : guardarBoton}
          {guardados.length > 0 ? (
            <Caja titulo="Costos que escribiste" icono="time-outline">
              {guardados.slice(0, 20).map((r, i) => (
                <FilaRegistro
                  key={r.id}
                  registro={{ ...r, mueveStock: false }}
                  primera={i === 0}
                  titulo={fechaCorta(r.creadoEn)}
                  detalle={r.detalle.map((d) => `${calculo.nombre(d.id)}: ${formatPrice((d.monto ?? 0) / d.cantidad)}`).join('. ')}
                  onBorrar={async (id) => {
                    await borrarCosto(id);
                    await recargar();
                  }}
                />
              ))}
            </Caja>
          ) : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  columnas: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  pila: { gap: 18 },
  pilaChica: { gap: 10 },
  renglon: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  compra: { gap: 6, borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 12 },
  costo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  total: { color: colors.acento, fontSize: 22, lineHeight: 28, fontWeight: '700' },
});
