import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { mensajeError } from '@sabor/api-client';
import { useAlRecargar } from '@sabor/ui';

import { apagarAvisos, leerAvisos, prenderAvisos, type EstadoAvisos } from '../services/avisos';

// Avisos de este dispositivo. `estado` es null mientras se averigua.
export function useAvisos() {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null);
  const [promociones, setPromociones] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leer = useCallback(async () => {
    const actual = await leerAvisos();
    setEstado(actual.estado);
    setPromociones(actual.promociones);
  }, []);

  useEffect(() => {
    leer().catch(() => setEstado('sin_soporte')); // sin conexión, o la base todavía no los tiene
    // Al volver de los ajustes del celular, donde se permiten o se bloquean.
    const escucha = AppState.addEventListener('change', (s) => {
      if (s === 'active') leer().catch(() => {});
    });
    return () => escucha.remove();
  }, [leer]);

  useAlRecargar(leer);

  const cambiar = async (tarea: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await tarea();
    } catch (err) {
      setError(mensajeError(err, 'No pudimos cambiar los avisos. Probá de nuevo.'));
    }
    await leer().catch(() => {});
    setOcupado(false);
  };

  return {
    estado,
    promociones,
    ocupado,
    error,
    prender: (conPromociones = true) => cambiar(() => prenderAvisos(conPromociones)),
    apagar: () => cambiar(apagarAvisos),
  };
}
