import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { DetalleCosto, UnidadInsumo } from '@sabor/types';
import { agregarInsumo, borrarCosto } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import {
  comoSeEscribio, enSuUnidad, formatPrice, leerPesos, medidaUsada, numeroCorto, pieza, repartirCompra,
  type Calculadora, type Escrito,
} from '@sabor/utils';

import { LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { Caja } from '../Caja';
import { Desplegable } from '../Desplegable';
import { BotonNeutro, Campo, Enlace, Interruptor, Opcion, piezas } from '../piezas';
import { Aviso, BotonIcono, CampoFila, fechaCorta, FilaRegistro, useGuardado, type PropsCostos } from './comun';
import { ElegirMedida, PesoPieza } from './medida';

const VACIA = { id: '', cantidad: '', medida: '', pesa: '', monto: '' };
const UNIDADES: UnidadInsumo[] = ['kg', 'litros', 'unid.'];

/** "$800 por cabeza, $16.000 por kg"; `n` es la cantidad en la unidad de la cosa. */
function precioPor(c: Calculadora, id: string, monto: number, n: number, e: Escrito): string {
  const una = pieza(id, c.unidad(id), e.medida);
  const cada = una && enSuUnidad(id, c.unidad(id), { ...e, cantidad: '1' });
  const suya = `${formatPrice(monto / n)} por ${c.por(id)}`;
  return cada ? `${formatPrice((monto / n) * cada)} por ${una}, ${suya}` : suya;
}
function comoFue(c: Calculadora, d: DetalleCosto): string {
  const monto = d.monto ?? 0;
  if (!d.escrito) return `${c.nombre(d.id)}: ${formatPrice(monto / d.cantidad)} por ${c.por(d.id)}`;
  return `${c.nombre(d.id)}: ${formatPrice(monto)} por ${numeroCorto(d.escrito.cantidad, 2)} ${d.escrito.medida}`;
}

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
  const enBase = (f: typeof VACIA) => (f.id ? enSuUnidad(f.id, calculo.unidad(f.id), f) : null);
  const completas = escritas.length > 0 && escritas.every(enBase);
  const leidas = escritas.map((f) => ({ id: f.id, cantidad: enBase(f) ?? 0, monto: leerPesos(f.monto) }));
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
    const cantidad = enBase(f);
    const monto = d?.monto ?? leerPesos(f.monto);
    if (!f.id || !cantidad || !monto) return '';
    const unidad = monto / cantidad;
    const precio = precioPor(calculo, f.id, monto, cantidad, f);
    if (d?.aproximado) return `Aproximado: ${formatPrice(monto)}, a ${precio}`;
    const antes = calculo.pagado[f.id]?.slice(-1)[0];
    if (!antes) return precio;
    const cambio = Math.round((unidad / antes - 1) * 100);
    return `${precio}, ${cambio === 0 ? 'igual' : `${Math.abs(cambio)}% ${cambio > 0 ? 'más' : 'menos'}`} que la última vez`;
  };

  const guardar = async () => {
    if (!completas) return avisar('Falta elegir qué compraste, la cantidad o cuánto pesa cada una.');
    if (!reparto.detalle) return avisar(reparto.error ?? 'Falta cuánto pagaste.');
    const bien = await ejecutar(async () => {
      const detalle = reparto.detalle!.map((d, i) => ({ ...d, ...comoSeEscribio(d.id, calculo.unidad(d.id), escritas[i]) }));
      await registrar({ tipo: 'compra', lugar, detalle, mueveStock: suma });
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
    const medida = nuevo.unidad === 'unid.' ? 'unidades' : nuevo.unidad;
    setFilas(libre < 0 ? [...filas, { ...VACIA, id, medida }] : filas.map((f, i) => (i === libre ? { ...f, id, medida } : f)));
    setNuevo(null);
  };

  const quitar = (i: number) => (
    <BotonIcono icono="close" etiqueta="Quitar renglón" onPress={() => setFilas(filas.length > 1 ? filas.filter((_, j) => j !== i) : [VACIA])} />
  );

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
              <View style={[styles.renglon, { flex: angosta ? undefined : 1 }]}>
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Text style={piezas.etiqueta}>Qué</Text>
                  <Desplegable
                    titulo="Qué compraste"
                    valor={f.id}
                    opciones={opciones}
                    onChange={(id) => cambiar(i, { id, ...(id ? medidaUsada(datos, id, calculo.unidad(id)) : null) })}
                  />
                </View>
                {angosta ? quitar(i) : null}
              </View>
              <View style={[styles.renglon, { flex: angosta ? undefined : 2.6 }]}>
                <Campo
                  etiqueta="Cantidad"
                  value={f.cantidad}
                  onChangeText={(cantidad) => cambiar(i, { cantidad })}
                  keyboardType="decimal-pad"
                  maxLength={8}
                  estilo={{ flex: 0.8 }}
                />
                {f.id ? (
                  <View style={{ flex: 1.35, minWidth: 0, gap: 6 }}>
                    <Text style={piezas.etiqueta}>Unidad</Text>
                    <ElegirMedida id={f.id} nombre={calculo.nombre(f.id)} unidad={calculo.unidad(f.id)} medida={f.medida} onCambio={(medida) => cambiar(i, { medida })} />
                  </View>
                ) : null}
                <Campo
                  etiqueta="Pagaste, $"
                  value={f.monto}
                  onChangeText={(monto) => cambiar(i, { monto })}
                  keyboardType="number-pad"
                  maxLength={12}
                  placeholder="Si sabés"
                  estilo={{ flex: 1.1 }}
                />
                {angosta ? null : quitar(i)}
              </View>
            </View>
            {f.id ? <PesoPieza id={f.id} nombre={calculo.nombre(f.id)} unidad={calculo.unidad(f.id)} escrito={f} onCambio={(pesa) => cambiar(i, { pesa })} /> : null}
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
  { id: 'condimento', titulo: 'Verduras y condimentos', icono: 'leaf-outline', ayuda: 'Elegí si el precio es por kg, por gramos o por unidad. Si no sabés alguno, dejalo vacío y sumalo después.' },
  { id: 'envase', titulo: 'Envases y bolsas', icono: 'bag-handle-outline', ayuda: 'Si viene en paquete, poné el precio del paquete y cuántos trae. Ej: $5.000 por 100.' },
  { id: 'producto', titulo: 'Lo que se compra hecho', icono: 'cube-outline', ayuda: 'Productos de tu menú que no se preparan en el local.' },
] as const;

// La cantidad que viene puesta: nadie sabe cuánto sale un gramo.
const porDefecto = (medida: string) => (medida === 'gramos' || medida === 'ml' ? '100' : '1');

// Cuánto sale cada cosa, sin haberla comprado. No cambia el stock.
function SoloCosto({ datos, calculo, registrar, recargar }: PropsCostos) {
  const { dosColumnas } = usePagina();
  const [escrito, setEscrito] = useState<Record<string, Escrito & { monto: string }>>({});
  const { ocupado, aviso, ejecutar, limpiar } = useGuardado();

  const de = (id: string) => {
    if (escrito[id]) return escrito[id];
    const usada = medidaUsada(datos, id, calculo.unidad(id));
    return { monto: '', cantidad: porDefecto(usada.medida), ...usada };
  };
  const leer = (id: string): DetalleCosto | null => {
    const e = de(id);
    const monto = leerPesos(e.monto);
    const cantidad = enSuUnidad(id, calculo.unidad(id), e);
    return monto && cantidad ? { id, monto, cantidad, ...comoSeEscribio(id, calculo.unidad(id), e) } : null;
  };
  const listos = Object.keys(escrito).flatMap((id) => leer(id) ?? []);
  const cambiar = (id: string, c: Partial<Escrito & { monto: string }>) => {
    limpiar();
    setEscrito({ ...escrito, [id]: { ...de(id), ...c } });
  };
  const guardar = async () => {
    const bien = await ejecutar(async () => {
      await registrar({ tipo: 'costo', detalle: listos });
      await recargar();
    }, listos.length === 1 ? 'Costo guardado.' : 'Costos guardados.');
    if (bien) setEscrito({});
  };

  const fila = (id: string, i: number) => {
    const e = de(id);
    const nuevo = leer(id);
    const hoy = calculo.precio(id);
    const nombre = calculo.nombre(id);
    const unidad = calculo.unidad(id);
    const cambiarMedida = (medida: string) =>
      cambiar(id, { medida, cantidad: e.cantidad === porDefecto(e.medida) ? porDefecto(medida) : e.cantidad });
    return (
      <View key={id} style={[styles.costo, i > 0 && styles.linea]}>
        <View style={styles.costoFila}>
          <View style={styles.costoNombre}>
            <Text style={piezas.texto}>{nombre}</Text>
            <Text style={[styles.nota, nuevo ? { color: colors.acento } : !hoy && { color: '#F3A483' }]}>
              {nuevo ? precioPor(calculo, id, nuevo.monto!, nuevo.cantidad, e) : hoy ? `Hoy ${formatPrice(hoy)} por ${calculo.por(id)}` : 'Falta'}
            </Text>
          </View>
          <View style={styles.costoCampos}>
            <View style={{ gap: 4 }}>
              <Text style={piezas.etiqueta}>Sale, $</Text>
              <CampoFila monto etiqueta={`Cuánto sale ${nombre}, en pesos`} valor={e.monto} onCambio={(monto) => cambiar(id, { monto })} ancho={96} />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={piezas.etiqueta}>Por</Text>
              <CampoFila etiqueta={`Por cuánto de ${nombre}`} valor={e.cantidad} onCambio={(cantidad) => cambiar(id, { cantidad })} ancho={64} />
            </View>
            <ElegirMedida id={id} nombre={nombre} unidad={unidad} medida={e.medida} onCambio={cambiarMedida} ancho={108} />
          </View>
        </View>
        <PesoPieza id={id} nombre={nombre} unidad={unidad} escrito={e} onCambio={(pesa) => cambiar(id, { pesa })} />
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
                  detalle={r.detalle.map((d) => comoFue(calculo, d)).join('. ')}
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
  costo: { gap: 8, paddingVertical: 9 },
  costoFila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 },
  costoNombre: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
  costoCampos: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  total: { color: colors.acento, fontSize: 22, lineHeight: 28, fontWeight: '700' },
});
