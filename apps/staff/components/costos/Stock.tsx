import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { contarRelleno } from '@sabor/api-client';
import { Button, colors, Text } from '@sabor/ui';
import { formatPrice, leerCantidad, numeroCorto, PREPARACIONES, RELLENO_DE } from '@sabor/utils';

import { BORDE_CAMPO, LINEA, usePagina } from '../../constants/panel';
import { useRellenosStore } from '../../stores/useRellenosStore';
import { Caja } from '../Caja';
import { Enlace, piezas } from '../piezas';
import { Aviso, CampoFila, useGuardado, type PropsCostos } from './comun';

// Las masas se hacen en el momento: no se cuentan.
const SIN_CONTAR = ['prep-arepa', 'prep-empanada'];
const leer = (t: string) => (/^0+([.,]0*)?$/.test(t.trim()) ? 0 : leerCantidad(t));

// Cuánto hay de cada cosa. Lo que también está en Rellenos es el mismo número.
export function Stock({ calculo, registrar, recargar, irA }: PropsCostos) {
  const { dosColumnas, angosta } = usePagina();
  const cargarRellenos = useRellenosStore((s) => s.cargar);
  const [escrito, setEscrito] = useState<Record<string, string>>({});
  const { ocupado, aviso, ejecutar, limpiar } = useGuardado();

  const valor = (id: string) => escrito[id] ?? (calculo.stock(id) == null ? '' : numeroCorto(calculo.stock(id)!, 2));
  const cambiados = Object.keys(escrito).filter((id) => {
    const t = escrito[id].trim();
    if (!t) return false;
    const n = leer(t);
    return n == null || Math.abs(n - (calculo.stock(id) ?? -1)) > 0.004;
  });
  const entero = (id: string) => id === 'prep-tequenos';
  const mal = cambiados.filter((id) => leer(escrito[id]) == null || (entero(id) && !Number.isInteger(leer(escrito[id]))));

  const escribir = (id: string, t: string) => {
    limpiar();
    setEscrito({ ...escrito, [id]: t });
  };
  const mover = (id: string, paso: number) => escribir(id, numeroCorto(Math.max(0, (leer(valor(id)) ?? 0) + paso), 2));

  const guardar = async () => {
    const compartidos = cambiados.filter((id) => RELLENO_DE[id]);
    const propios = cambiados.filter((id) => !RELLENO_DE[id]);
    const bien = await ejecutar(async () => {
      for (const id of compartidos) await contarRelleno(RELLENO_DE[id], leer(escrito[id])!);
      if (propios.length) await registrar({ tipo: 'conteo', detalle: propios.map((id) => ({ id, cantidad: leer(escrito[id])! })) });
      await Promise.all([cargarRellenos(), recargar()]);
    }, 'Stock guardado.');
    if (bien) setEscrito({});
  };

  const fila = (id: string, i: number) => {
    const hay = calculo.stock(id);
    const cambio = cambiados.includes(id);
    return (
      <View key={id} style={[styles.fila, i > 0 && styles.linea]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={piezas.texto}>{calculo.nombre(id)}</Text>
          <Text style={[styles.nota, cambio && { color: mal.includes(id) ? '#F2A29A' : colors.acento }]}>
            {mal.includes(id)
              ? entero(id) ? 'Escribí un número entero' : 'Escribí un número'
              : cambio
                ? `Antes ${hay == null ? 'sin contar' : numeroCorto(hay, 2)}`
                : hay == null
                  ? 'Sin contar'
                  : calculo.precio(id)
                    ? `${formatPrice(calculo.precio(id))} por ${calculo.por(id)}`
                    : 'Falta el costo'}
          </Text>
        </View>
        <Paso icono="remove" etiqueta={`Restar 1 a ${calculo.nombre(id)}`} onPress={() => mover(id, -1)} />
        <CampoFila etiqueta={`Cuánto hay de ${calculo.nombre(id)}, en ${calculo.unidad(id)}`} valor={valor(id)} onCambio={(t) => escribir(id, t)} ancho={72} ayuda="–" />
        <Paso icono="add" etiqueta={`Sumar 1 a ${calculo.nombre(id)}`} onPress={() => mover(id, 1)} />
        <Text style={[styles.nota, { width: angosta ? 48 : 70 }]} numberOfLines={1}>
          {calculo.unidad(id)}
        </Text>
      </View>
    );
  };
  const de = (...grupos: string[]) => calculo.insumos.filter((id) => grupos.includes(calculo.grupo(id)));

  return (
    <>
      <Text style={piezas.intro}>
        Contalo solo si querés saber cuánto queda: para los costos no hace falta. Las compras suman y las preparaciones descuentan solas.
      </Text>
      <View style={dosColumnas ? styles.columnas : styles.pila}>
        <Caja titulo="Materias primas" icono="basket-outline" style={dosColumnas && { flex: 1 }}>
          <View>{de('principal', 'condimento').map(fila)}</View>
        </Caja>
        <View style={[styles.pila, dosColumnas && { flex: 1 }]}>
          <Caja titulo="Lo que ya está preparado" icono="restaurant-outline">
            <View>{Object.keys(PREPARACIONES).filter((id) => !SIN_CONTAR.includes(id)).map(fila)}</View>
            <Text style={piezas.ayuda}>La carne, el pollo, los porotos, el queso y los tequeños son los mismos de Rellenos: los pedidos los descuentan solos.</Text>
            <Enlace rol="link" texto="Ver Rellenos" despues="chevron-forward" onPress={() => router.navigate('/rellenos')} />
          </Caja>
          <Caja titulo="Envases, bolsas y otros" icono="bag-handle-outline">
            <View>{de('envase', 'producto').map(fila)}</View>
            <Text style={piezas.ayuda}>Las ventas no descuentan los envases: contalos cuando quieras saber cuántos quedan.</Text>
          </Caja>
        </View>
      </View>
      <Aviso aviso={aviso} />
      {cambiados.length > 0 ? (
        <View style={piezas.dosBotones}>
          <Button label="Descartar" variante="contorno" disabled={ocupado} onPress={() => setEscrito({})} style={piezas.medio} />
          <Button
            label={ocupado ? '…' : cambiados.length === 1 ? 'Guardar 1 cambio' : `Guardar ${cambiados.length} cambios`}
            disabled={ocupado || mal.length > 0}
            onPress={() => void guardar()}
            style={piezas.medio}
          />
        </View>
      ) : (
        <Enlace texto="Escribir cuánto cuesta cada cosa" despues="chevron-forward" onPress={() => irA('compras', true)} />
      )}
    </>
  );
}

function Paso({ icono, etiqueta, onPress }: { icono: 'add' | 'remove'; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} style={styles.paso}>
      <Ionicons name={icono} size={18} color={colors.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  columnas: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  pila: { gap: 18 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  linea: { borderTopWidth: 1, borderTopColor: LINEA },
  nota: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  paso: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: BORDE_CAMPO },
});
