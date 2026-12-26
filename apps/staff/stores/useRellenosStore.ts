import { useEffect } from 'react';
import { create } from 'zustand';
import { useAlRecargar } from '@sabor/ui';
import type { RellenoLocal, Rendimiento } from '@sabor/types';
import { getRellenos, mensajeError, suscribirRellenos } from '@sabor/api-client';

interface RellenosStore {
  rellenos: RellenoLocal[];
  rendimientos: Rendimiento[];
  cargando: boolean;
  error: string | null;
  cargar: () => Promise<void>;
}

// Cuánto hay de cada relleno: lo usan Rellenos, el Tablero, los pedidos
// ("Usa 1,5 bolsas…") y el número de la barra de secciones.
export const useRellenosStore = create<RellenosStore>()((set) => ({
  rellenos: [],
  rendimientos: [],
  cargando: true,
  error: null,
  cargar: async () => {
    try {
      set({ ...(await getRellenos()), error: null });
    } catch (err) {
      set({ error: mensajeError(err, 'No se pudieron cargar los rellenos.') });
    } finally {
      set({ cargando: false });
    }
  },
}));

// Se monta una sola vez (layout de las pestañas).
export function useRellenosEnVivo() {
  useAlRecargar(() => useRellenosStore.getState().cargar());
  useEffect(() => {
    const { cargar } = useRellenosStore.getState();
    void cargar();
    return suscribirRellenos(() => void cargar());
  }, []);
}
