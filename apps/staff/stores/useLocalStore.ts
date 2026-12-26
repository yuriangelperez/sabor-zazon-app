import { useEffect } from 'react';
import { create } from 'zustand';
import { useAlRecargar } from '@sabor/ui';
import type { ConfiguracionLocal } from '@sabor/types';
import { getConfiguracion, mensajeError, suscribirConfiguracion } from '@sabor/api-client';

interface LocalStore {
  config: ConfiguracionLocal | null;
  error: string | null;
  cargar: () => Promise<void>;
}

// Configuración del local para todo el panel (interruptor de arriba y Ajustes).
export const useLocalStore = create<LocalStore>()((set) => ({
  config: null,
  error: null,
  cargar: async () => {
    try {
      set({ config: await getConfiguracion(), error: null });
    } catch (err) {
      set({ error: mensajeError(err) });
    }
  },
}));

// Se monta una sola vez (layout de las pestañas).
export function useLocalEnVivo() {
  useAlRecargar(() => useLocalStore.getState().cargar());
  useEffect(() => {
    const { cargar } = useLocalStore.getState();
    void cargar();
    return suscribirConfiguracion(() => void cargar());
  }, []);
}
