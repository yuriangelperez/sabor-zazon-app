import { useState } from 'react';
import { View } from 'react-native';
import type { ConfiguracionLocal } from '@sabor/types';
import { guardarDatosTransferencia, guardarPropinaActiva, mensajeError } from '@sabor/api-client';
import { Button, Text } from '@sabor/ui';

import { Caja } from './Caja';
import { Campo, Interruptor, piezas } from './piezas';

type Datos = { alias: string; cvu: string; titular: string };

// Adónde transfieren los clientes y si se les ofrece dejar propina. Solo la dueña.
export function CobrosPanel({ config, onGuardado }: { config: ConfiguracionLocal; onGuardado: () => Promise<void> }) {
  const guardados: Datos = {
    alias: config.aliasTransferencia ?? '',
    cvu: config.cvu ?? '',
    titular: config.titularCuenta ?? '',
  };
  const [borrador, setBorrador] = useState<Datos | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const datos = borrador ?? guardados;
  const cambiado = datos.alias !== guardados.alias || datos.cvu !== guardados.cvu || datos.titular !== guardados.titular;

  const cvuMal = datos.cvu !== '' && !/^\d{22}$/.test(datos.cvu);
  const falta = !datos.alias.trim() && !datos.cvu;
  const problema = cvuMal ? 'El CVU o CBU tiene 22 números.' : falta ? 'Poné el alias o el CBU: sin eso no te pueden transferir.' : null;

  const guardar = async (accion: () => Promise<void>, ok: string) => {
    setGuardando(true);
    setAviso(null);
    try {
      await accion();
      await onGuardado();
      setAviso({ texto: ok });
      return true;
    } catch (err) {
      setAviso({ texto: mensajeError(err, 'No se pudo guardar.'), error: true });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const campo = (clave: keyof Datos, etiqueta: string, max: number) => (
    <Campo
      etiqueta={etiqueta}
      value={datos[clave]}
      onChangeText={(v) => setBorrador({ ...datos, [clave]: clave === 'cvu' ? v.replace(/\D/g, '') : v })}
      maxLength={max}
      autoCapitalize="none"
      keyboardType={clave === 'cvu' ? 'number-pad' : 'default'}
    />
  );

  return (
    <Caja titulo="Datos para transferir" icono="wallet-outline">
      <Text style={piezas.ayuda}>Es lo que ve el cliente cuando paga por transferencia.</Text>
      {campo('alias', 'Alias', 40)}
      {campo('cvu', 'CVU o CBU', 22)}
      {campo('titular', 'Titular', 80)}
      {cambiado ? (
        <>
          {problema ? <Text style={piezas.error}>{problema}</Text> : null}
          <View style={piezas.dosBotones}>
            <Button label="Descartar" variante="contorno" disabled={guardando} onPress={() => setBorrador(null)} style={piezas.medio} />
            <Button
              label={guardando ? '…' : 'Guardar'}
              disabled={guardando || problema != null}
              onPress={() =>
                void guardar(() => guardarDatosTransferencia(datos), 'Datos para transferir actualizados.').then(
                  (ok) => ok && setBorrador(null)
                )
              }
              style={piezas.medio}
            />
          </View>
        </>
      ) : null}
      <View style={piezas.linea}>
        <Text style={[piezas.texto, { flex: 1 }]}>Ofrecer propina al finalizar</Text>
        <Interruptor
          etiqueta="Ofrecer propina"
          valor={config.propinaActiva}
          disabled={guardando}
          onCambio={(v) => void guardar(() => guardarPropinaActiva(v), v ? 'La propina aparece al finalizar.' : 'Ya no se ofrece propina.')}
        />
      </View>
      {aviso ? <Text style={aviso.error ? piezas.error : piezas.exito}>{aviso.texto}</Text> : null}
    </Caja>
  );
}
