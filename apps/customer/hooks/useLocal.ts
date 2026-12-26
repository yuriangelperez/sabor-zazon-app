import { useCallback, useEffect, useState } from 'react';
import type { ConfiguracionLocal } from '@sabor/types';
import { getConfiguracion, getLocalAbierto, suscribirConfiguracion } from '@sabor/api-client';
import { localAbierto } from '@sabor/utils';

// Estado del local (RF-07 / RF-13): abierto según horario, pausa manual y
// compu principal prendida. Se actualiza al instante si recepción "cierra la
// tienda", y el cierre manual vence solo en la próxima apertura.
export function useLocal() {
  const [config, setConfig] = useState<ConfiguracionLocal | null>(null);
  const [abiertoEnBase, setAbiertoEnBase] = useState(false);

  const cargar = useCallback(() => {
    Promise.all([getConfiguracion(), getLocalAbierto()])
      .then(([nueva, abierto]) => {
        setConfig(nueva);
        setAbiertoEnBase(abierto);
      })
      // Un corte momentáneo no cambia lo último que se supo del local.
      .catch(() => {});
  }, []);

  useEffect(() => {
    cargar();
    const desuscribir = suscribirConfiguracion(cargar);
    // Que la compu principal se apague no genera ningún evento: hay que
    // consultar. De paso abre y cierra a la hora del horario.
    const intervalo = setInterval(cargar, 30_000);
    return () => {
      desuscribir();
      clearInterval(intervalo);
    };
  }, [cargar]);

  const abierto = config != null && abiertoEnBase && localAbierto(config);

  return { config, abierto, cargando: config == null };
}
