import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { borrarCosto } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import { enumerar, faltaPrincipal, formatPrice, leerCantidad, numeroCorto, PREPARACIONES, RELLENO_DE, type Calculadora } from '@sabor/utils';

import { LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { Caja } from '../Caja';
import { Desplegable } from '../Desplegable';
import { Campo, Interruptor, Opcion, piezas } from '../piezas';
import { Aviso, BotonIcono, CampoFila, fechaCorta, FilaRegistro, useGuardado, type PropsCostos } from './comun';

const deTanda = (c: Calculadora, id: string) => Object.entries(c.tanda(id).usa).map(([i, n]) => ({ id: i, cantidad: numeroCorto(n, 3) }));

// Lo que se usó y cuánto salió: de ahí sale cuánto cuesta cada bolsa, cada masa o cada tequeño.
export function Preparar({ datos, calculo, registrar, recargar }: PropsCostos) {
  const { dosColumnas } = usePagina();
  const cargarRellenos = useRellenosStore((s) => s.cargar);
  const [prepara, setPrepara] = useState('prep-carne');
  const [usa, setUsa] = useState(() => deTanda(calculo, 'prep-carne'));
  const [salio, setSalio] = useState('');
  const [mueve, setMueve] = useState(true);
  const { ocupado, aviso, ejecutar, avisar, limpiar } = useGuardado();
  const p = PREPARACIONES[prepara];

  const elegir = (id: string) => {
    limpiar();
    setPrepara(id);
    setUsa(deTanda(calculo, id));
    setSalio('');
  };
  const usado = usa.flatMap((u) => {
    const cantidad = leerCantidad(u.cantidad);
    return cantidad ? [{ id: u.id, cantidad }] : [];
  });
  const total = usado.reduce((acc, u) => acc + u.cantidad * calculo.precio(u.id), 0);
  const cuantos = leerCantidad(salio);
  const ids = usado.map((u) => u.id);
  const falta = faltaPrincipal(calculo, ids);
  const otros = calculo.falta(ids).filter((i) => !falta.includes(i));

  const guardar = async () => {
    if (usado.length === 0) return avisar('Agregá al menos una cosa que usaron.');
    if (!cuantos) return avisar('Falta poner cuánto salió.');
    if (usa.some((u) => u.cantidad.trim() && !/^0+([.,]0*)?$/.test(u.cantidad.trim()) && !leerCantidad(u.cantidad))) {
      return avisar('Hay una cantidad que no se entiende.');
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
            {calculo.tanda(prepara).ejemplo ? 'Son cantidades de ejemplo. Cambialas por lo que usaron.' : 'Viene cargado lo de la última vez. Cambiá solo lo distinto.'}
          </Text>
          <View>
            {usa.map((u, i) => {
              const cuesta = (leerCantidad(u.cantidad) ?? 0) * calculo.precio(u.id);
              return (
                <View key={u.id} style={[styles.fila, i > 0 && styles.linea]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={piezas.texto}>{calculo.nombre(u.id)}</Text>
                    <Text style={styles.nota}>{cuesta ? formatPrice(cuesta) : 'Sin costo'}</Text>
                  </View>
                  <CampoFila
                    etiqueta={`Cuánto usaron de ${calculo.nombre(u.id)}, en ${calculo.unidad(u.id)}`}
                    valor={u.cantidad}
                    onCambio={(cantidad) => {
                      limpiar();
                      setUsa(usa.map((x) => (x.id === u.id ? { ...x, cantidad } : x)));
                    }}
                    ancho={86}
                  />
                  <Text style={[styles.nota, { width: 46 }]}>{calculo.unidad(u.id)}</Text>
                  <BotonIcono icono="close" etiqueta={`Quitar ${calculo.nombre(u.id)}`} onPress={() => setUsa(usa.filter((x) => x.id !== u.id))} />
                </View>
              );
            })}
          </View>
          <Desplegable
            titulo="Agregar algo más"
            valor=""
            opciones={[{ id: '', label: 'Agregar algo más' }, ...sueltos.map((id) => ({ id, label: calculo.nombre(id) }))]}
            onChange={(id) => id && setUsa([...usa, { id, cantidad: '' }])}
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
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  resultado: { flexDirection: 'row', gap: 12 },
  valor: { color: colors.textPrimary, fontSize: 22, lineHeight: 30, fontWeight: '700' },
});
