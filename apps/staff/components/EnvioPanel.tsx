import { useState } from 'react';
import { View } from 'react-native';
import type { ConfiguracionLocal, TarifaEnvio } from '@sabor/types';
import { guardarTarifaEnvio, mensajeError } from '@sabor/api-client';
import { Button, Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { useRepartidorStore } from '../stores/useRepartidorStore';
import { Caja } from './Caja';
import { Campo, Interruptor, piezas } from './piezas';

const soloNumeros = (v: string) => v.replace(/\D/g, '');
// "6,5" → "6.5", con un decimal como mucho.
const soloDecimal = (v: string) => v.replace(',', '.').replace(/[^\d.]/g, '').replace(/^(\d*\.?\d?).*$/, '$1');

// La misma cuenta que saborsazon.costo_envio (0005_envio_por_km.sql).
function costoEnvio(base: number, porKm: number, km: number): number {
  return Math.ceil((base + porKm * km) / 100) * 100;
}

// Tarifa del envío por km. Un cambio vale para los pedidos que entren desde
// ese momento (el total lo calcula la base de datos).
export function EnvioPanel({ config, onGuardado }: { config: ConfiguracionLocal; onGuardado: () => Promise<void> }) {
  const [campos, setCampos] = useState<{ base: string; porKm: string; kmMaximo: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);

  const base = campos?.base ?? String(config.envioBase);
  const porKm = campos?.porKm ?? String(config.envioPorKm);
  const kmMaximo = campos?.kmMaximo ?? String(config.envioKmMaximo);
  const cambiar = (cambio: Partial<{ base: string; porKm: string; kmMaximo: string }>) =>
    setCampos({ base, porKm, kmMaximo, ...cambio });

  const tarifa: TarifaEnvio = {
    deliveryActivo: config.deliveryActivo,
    envioBase: Number(base),
    envioPorKm: Number(porKm),
    envioKmMaximo: Number(kmMaximo),
  };
  const valida = base !== '' && porKm !== '' && tarifa.envioKmMaximo > 0 && tarifa.envioKmMaximo < 1000;
  const cambiada =
    tarifa.envioBase !== config.envioBase ||
    tarifa.envioPorKm !== config.envioPorKm ||
    tarifa.envioKmMaximo !== config.envioKmMaximo;

  // `soloSwitch`: prende o apaga el delivery con la tarifa guardada, sin
  // tocar lo que se esté editando en los campos.
  const guardar = async (nueva: TarifaEnvio, ok: string, soloSwitch = false) => {
    setGuardando(true);
    setAviso(null);
    try {
      await guardarTarifaEnvio(nueva);
      await onGuardado();
      if (!soloSwitch) setCampos(null);
      setAviso({ texto: ok });
    } catch (err) {
      setAviso({ texto: mensajeError(err, 'No se pudo guardar.'), error: true });
    } finally {
      setGuardando(false);
    }
  };

  const ejemplo = valida
    ? `Así queda: ${[1, 3, tarifa.envioKmMaximo]
        .filter((km, i, todos) => km <= tarifa.envioKmMaximo && todos.indexOf(km) === i)
        .map((km) => `${String(km).replace('.', ',')} km, ${formatPrice(costoEnvio(tarifa.envioBase, tarifa.envioPorKm, km))}`)
        .join('; ')}. Más lejos no hay envío.`
    : 'Completá los tres valores.';

  return (
    <Caja titulo="Envíos" icono="bicycle-outline">
      <View style={piezas.linea}>
        <Text style={piezas.texto}>Hacer delivery</Text>
        <Interruptor
          etiqueta="Hacer delivery"
          valor={config.deliveryActivo}
          disabled={guardando}
          onCambio={(deliveryActivo) =>
            void guardar(
              {
                deliveryActivo,
                envioBase: config.envioBase,
                envioPorKm: config.envioPorKm,
                envioKmMaximo: config.envioKmMaximo,
              },
              deliveryActivo ? 'El delivery vuelve a aparecer al pedir.' : 'Sin delivery: los clientes solo pueden retirar.',
              true
            )
          }
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Campo etiqueta="Base, $" estilo={{ flex: 1 }} value={base} onChangeText={(v) => cambiar({ base: soloNumeros(v) })} keyboardType="number-pad" maxLength={6} />
        <Campo etiqueta="Por km, $" estilo={{ flex: 1 }} value={porKm} onChangeText={(v) => cambiar({ porKm: soloNumeros(v) })} keyboardType="number-pad" maxLength={6} />
        <Campo
          etiqueta="Hasta, km"
          estilo={{ flex: 1 }}
          value={kmMaximo.replace('.', ',')}
          onChangeText={(v) => cambiar({ kmMaximo: soloDecimal(v) })}
          keyboardType="decimal-pad"
          maxLength={5}
        />
      </View>
      <Text style={valida ? piezas.ayuda : piezas.error}>{ejemplo}</Text>
      {cambiada ? (
        <View style={piezas.dosBotones}>
          <Button label="Descartar" variante="contorno" disabled={guardando} onPress={() => setCampos(null)} style={piezas.medio} />
          <Button
            label={guardando ? '…' : 'Guardar'}
            disabled={!valida || guardando}
            onPress={() => void guardar(tarifa, 'Tarifa de envío actualizada.')}
            style={piezas.medio}
          />
        </View>
      ) : null}
      {aviso ? <Text style={aviso.error ? piezas.error : piezas.exito}>{aviso.texto}</Text> : null}
      <WhatsAppDelivery />
    </Caja>
  );
}

// Se guarda en este dispositivo: es el chat que abre "Avisar al delivery".
export function WhatsAppDelivery() {
  const { whatsapp, setWhatsapp } = useRepartidorStore();
  return (
    <Campo
      etiqueta="WhatsApp del delivery"
      value={whatsapp}
      onChangeText={setWhatsapp}
      keyboardType="phone-pad"
      maxLength={16}
      placeholder="Con código de país: 5491112345678"
    />
  );
}
