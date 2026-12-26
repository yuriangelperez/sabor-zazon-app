import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@sabor/ui';
import { describirMomento } from '@sabor/utils';

import { BIEN, MAL } from '../constants/panel';
import { PUEDE_SER_PRINCIPAL, useCompuPrincipalStore } from '../services/compuPrincipal';
import { Caja } from './Caja';
import { piezas } from './piezas';

// Elegir qué compu tiene que estar prendida para que el local reciba pedidos.
export function CompuPrincipalPanel() {
  const { compu, cargando, error, elegirEsta, quitar } = useCompuPrincipalStore();
  const [guardando, setGuardando] = useState(false);

  const ejecutar = async (accion: () => Promise<void>) => {
    setGuardando(true);
    await accion();
    setGuardando(false);
  };

  return (
    <Caja titulo="Compu principal" icono="desktop-outline">
      {cargando ? (
        <Text style={piezas.ayuda}>Cargando…</Text>
      ) : (
        <>
          {compu ? (
            <Text style={[piezas.fuerte, { color: compu.conectada ? BIEN : MAL }]}>
              {compu.esEsta ? 'Es esta compu' : compu.nombre}
              {compu.conectada
                ? ': prendida y conectada.'
                : `: sin conexión desde ${describirMomento(compu.ultimoLatido)}. El local está cerrado.`}
            </Text>
          ) : null}
          <Text style={piezas.ayuda}>
            {compu
              ? 'Si se apaga, se queda sin internet o se cierra el panel en esa compu, el local cierra en unos 2 minutos. Cuando vuelve, abre solo.'
              : 'Elegí la compu que tiene que estar prendida para recibir pedidos. Si se apaga, el local cierra solo.'}
          </Text>
          {!PUEDE_SER_PRINCIPAL && !compu ? (
            <Text style={piezas.ayuda}>Para elegirla, abrí el panel en el navegador de esa compu y entrá a Ajustes.</Text>
          ) : null}
          {compu || PUEDE_SER_PRINCIPAL ? (
            <View style={piezas.dosBotones}>
              {compu ? (
                <Button
                  label="Dejar de usarla"
                  variante="contorno"
                  disabled={guardando}
                  onPress={() => void ejecutar(quitar)}
                  style={styles.boton}
                />
              ) : null}
              {PUEDE_SER_PRINCIPAL && !compu?.esEsta ? (
                <Button
                  label="Usar esta compu"
                  disabled={guardando}
                  onPress={() => void ejecutar(elegirEsta)}
                  style={styles.boton}
                />
              ) : null}
            </View>
          ) : null}
        </>
      )}
      {error ? <Text style={piezas.error}>{error}</Text> : null}
    </Caja>
  );
}

const styles = StyleSheet.create({
  boton: { flex: 1, minHeight: 48, paddingVertical: 8, paddingHorizontal: 8 },
});
