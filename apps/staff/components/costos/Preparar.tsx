import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { DatosCostos } from '@sabor/types';
import { borrarCosto } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import {
  comoSeEscribio, enSuUnidad, enumerar, faltaPrincipal, formatPrice, leerCantidad, medidaUsada, numeroCorto, pasarA, PREPARACIONES, RELLENO_DE,
  type Calculadora, type Escrito,
} from '@sabor/utils';

import { LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { Caja } from '../Caja';
import { Desplegable } from '../Desplegable';
import { Campo, Interruptor, Opcion, piezas } from '../piezas';
import { Aviso, BotonIcono, CampoFila, fechaCorta, FilaRegistro, useGuardado, type PropsCostos } from './comun';
import { ElegirMedida, PesoPieza } from './medida';

type Usado = Escrito & { id: string };

// Cada cosa en la unidad que se usó la última vez; si no, lo que es menos de un kg va en gramos.
function deTanda(datos: DatosCostos, c: Calculadora, id: string): Usado[] {
  return Object.entries(c.tanda(id).usa).map(([i, n]) => {
    const unidad = c.unidad(i);
    const { medida, pesa } = medidaUsada(datos, i, unidad, true);
    const suya = { cantidad: numeroCorto(n, 3), medida: unidad, pesa };
    const chica = n < 1 ? { kg: 'gramos', litros: 'ml' }[unidad] : undefined;
    return { id: i, ...pasarA(i, unidad, suya, medida === unidad && chica ? chica : medida) };
  });
}

// Lo que se usó y cuánto salió: de ahí sale cuánto cuesta cada bolsa, cada masa o cada tequeño.
export function Preparar({ datos, calculo, registrar, recargar }: PropsCostos) {
  const { dosColumnas, angosta } = usePagina();
  const cargarRellenos = useRellenosStore((s) => s.cargar);
  const [prepara, setPrepara] = useState('prep-carne');
  const [usa, setUsa] = useState(() => deTanda(datos, calculo, 'prep-carne'));
  const [salio, setSalio] = useState('');
  const [mueve, setMueve] = useState(true);
  const { ocupado, aviso, ejecutar, avisar, limpiar } = useGuardado();
  const p = PREPARACIONES[prepara];

  const elegir = (id: string) => {
    limpiar();
    setPrepara(id);
    setUsa(deTanda(datos, calculo, id));
    setSalio('');
  };
  const usado = usa.flatMap((u) => {
    const unidad = calculo.unidad(u.id);
    const cantidad = enSuUnidad(u.id, unidad, u);
    return cantidad ? [{ id: u.id, cantidad, ...comoSeEscribio(u.id, unidad, u) }] : [];
  });
  const total = usado.reduce((acc, u) => acc + u.cantidad * calculo.precio(u.id), 0);
  const cuantos = leerCantidad(salio);
  const ids = usado.map((u) => u.id);
  const falta = faltaPrincipal(calculo, ids);
  const otros = calculo.falta(ids).filter((i) => !falta.includes(i));

  const guardar = async () => {
    if (usado.length === 0) return avisar('Agregá al menos una cosa que usaron.');
    if (!cuantos) return avisar('Falta poner cuánto salió.');
    if (usa.some((u) => u.cantidad.trim() && !/^0+([.,]0*)?$/.test(u.cantidad.trim()) && !enSuUnidad(u.id, calculo.unidad(u.id), u))) {
      return avisar('Hay una cantidad que no se entiende, o falta cuánto pesa cada una.');
    }
    const bien = await ejecutar(async () => {
      await registrar({ tipo: 'preparacion', prepara, salio: cuantos, detalle: usado, mueveStock: mueve });
      await Promise.all([recargar(), cargarRellenos()]);
    }, `${p.nombre}: guardado.`);
    if (bien) setSalio('');
  };

  const sueltos = [...(prepara === 'prep-picado' ? [] : ['prep-picado']), ...calculo.insumos.filter((i) => calculo.grupo(i) !== 'producto')].filter(
    (i) => !usa.some((u) => u.id === i)
  );
  const hechas = datos.registros.filter((r) => r.tipo === 'preparacion' && r.prepara && PREPARACIONES[r.prepara]).reverse();

  return (
    <>
      <Caja titulo="¿Qué prepararon?" icono="restaurant-outline">
        <View style={piezas.opciones}>
          {Object.entries(PREPARACIONES).map(([id, x]) => (
            <Opcion key={id} texto={x.nombre} elegida={prepara === id} onPress={() => elegir(id)} />
          ))}
        </View>
        {prepara === 'prep-picado' ? (
          <Text style={piezas.ayuda}>
            Pesá el picado cuando está listo. Después, en la carne y en el pollo, ponés cuántos kg de picado usaron en cada uno. Lo que sobra queda para la próxima.
          </Text>
        ) : null}
      </Caja>
      <View style={dosColumnas ? styles.columnas : styles.pila}>
        <Caja titulo="Lo que usaron" icono="list-outline" style={dosColumnas && { flex: 1 }}>
          <Text style={piezas.ayuda}>
            {calculo.tanda(prepara).ejemplo
              ? prepara === 'prep-pollo' && !calculo.tanda('prep-carne').ejemplo
                ? 'Son las cantidades de la carne, con pollo. Cambiá solo lo distinto.'
                : 'Son cantidades de ejemplo. Cambialas por lo que usaron.'
              : 'Viene cargado lo de la última vez. Cambiá solo lo distinto.'}
          </Text>
          <View>
            {usa.map((u, i) => {
              const unidad = calculo.unidad(u.id);
              const nombre = calculo.nombre(u.id);
              const cuesta = (enSuUnidad(u.id, unidad, u) ?? 0) * calculo.precio(u.id);
              const cambiar = (c: Partial<Escrito>) => {
                limpiar();
                setUsa(usa.map((x) => (x.id === u.id ? { ...x, ...c } : x)));
              };
              return (
                <View key={u.id} style={[{ gap: 8, paddingVertical: 8 }, i > 0 && styles.linea]}>
                  <View style={[styles.fila, angosta && { flexWrap: 'wrap' }]}>
                    <View style={angosta ? { width: '100%' } : { flex: 1, minWidth: 0 }}>
                      <Text style={piezas.texto}>{nombre}</Text>
                      <Text style={styles.nota}>{cuesta ? formatPrice(cuesta) : 'Sin costo'}</Text>
                    </View>
                    <CampoFila etiqueta={`Cuánto usaron de ${nombre}`} valor={u.cantidad} onCambio={(cantidad) => cambiar({ cantidad })} ancho={70} />
                    <ElegirMedida id={u.id} nombre={nombre} unidad={unidad} medida={u.medida} onCambio={(medida) => cambiar(pasarA(u.id, unidad, u, medida))} ancho={106} />
                    <BotonIcono icono="close" etiqueta={`Quitar ${nombre}`} onPress={() => setUsa(usa.filter((x) => x.id !== u.id))} />
                  </View>
                  <PesoPieza id={u.id} nombre={nombre} unidad={unidad} escrito={u} onCambio={(pesa) => cambiar({ pesa })} />
                </View>
              );
            })}
          </View>
          <Desplegable
            titulo="Agregar algo más"
            valor=""
            opciones={[{ id: '', label: 'Agregar algo más' }, ...sueltos.map((id) => ({ id, label: calculo.nombre(id) }))]}
            onChange={(id) => id && setUsa([...usa, { id, cantidad: '', ...medidaUsada(datos, id, calculo.unidad(id), true) }])}
          />
        </Caja>
        <View style={[styles.pila, dosColumnas && { flex: 1 }]}>
          <Caja titulo="¿Cuánto salió?" icono="scale-outline">
            <Campo
              etiqueta={`${p.nombre}, en ${p.unidad}`}
              value={salio}
              onChangeText={(t) => {
                limpiar();
                setSalio(t);
              }}
              keyboardType="decimal-pad"
              maxLength={7}
              placeholder="Contá o pesá al terminar"
            />
            {falta.length > 0 ? (
              <Text style={[piezas.ayuda, { color: '#F3A483' }]}>Falta el costo de {enumerar(calculo, falta)}. Podés guardar igual y cargarlo después.</Text>
            ) : (
              <View style={styles.resultado}>
                <View style={{ flex: 1 }}>
                  <Text style={piezas.ayuda}>Toda la tanda</Text>
                  <Text style={styles.valor}>{formatPrice(total)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={piezas.ayuda}>Cada {p.una}</Text>
                  <Text style={[styles.valor, { color: colors.acento }]}>{cuantos ? formatPrice(total / cuantos) : '–'}</Text>
                </View>
              </View>
            )}
            {falta.length === 0 && otros.length > 0 ? <Text style={piezas.ayuda}>Todavía no suma: {enumerar(calculo, otros, 6)}.</Text> : null}
            <View style={piezas.linea}>
              <Text style={[piezas.ayuda, { flex: 1 }]}>
                {RELLENO_DE[prepara] ? 'Sumar a Rellenos y descontar lo usado. Apagalo si ya lo contaste ahí.' : 'Actualizar el stock con esta preparación.'}
              </Text>
              <Interruptor valor={mueve} onCambio={setMueve} etiqueta="Actualizar el stock" />
            </View>
            <Aviso aviso={aviso} />
            <Button label={ocupado ? '…' : 'Guardar preparación'} disabled={ocupado} onPress={() => void guardar()} />
          </Caja>
          <Caja titulo="Últimas preparaciones" icono="time-outline">
            {hechas.length === 0 ? <Text style={piezas.ayuda}>Todavía no cargaste ninguna.</Text> : null}
            {hechas.slice(0, 20).map((r, i) => (
              <FilaRegistro
                key={r.id}
                registro={r}
                primera={i === 0}
                titulo={PREPARACIONES[r.prepara!].nombre}
                detalle={`${fechaCorta(r.creadoEn)}, salieron ${numeroCorto(r.salio!, 2)} ${PREPARACIONES[r.prepara!].unidad}`}
                onBorrar={async (id) => {
                  await borrarCosto(id);
                  await Promise.all([recargar(), cargarRellenos()]);
                }}
              />
            ))}
          </Caja>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  columnas: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  pila: { gap: 18 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  resultado: { flexDirection: 'row', gap: 12 },
  valor: { color: colors.textPrimary, fontSize: 22, lineHeight: 30, fontWeight: '700' },
});
