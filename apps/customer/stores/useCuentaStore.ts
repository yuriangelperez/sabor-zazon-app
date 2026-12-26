import { create } from 'zustand';
import type { MiCuenta } from '@sabor/types';
import { cerrarSesion, getMiCuenta, getSesion, onCambioSesion } from '@sabor/api-client';

import { desuscribir, renovarAvisos } from '../services/avisos';
import { usePedidosStore } from './usePedidosStore';

interface CuentaStore {
  /** null mientras se lee la sesión guardada. */
  conSesion: boolean | null;
  cuenta: MiCuenta | null;
  cargar: () => Promise<void>;
  salir: () => Promise<void>;
}

export const useCuentaStore = create<CuentaStore>()((set) => ({
  conSesion: null,
  cuenta: null,

  cargar: async () => {
    const sesion = await getSesion();
    if (!sesion) {
      set({ conSesion: false, cuenta: null });
      return;
    }
    set({ conSesion: true });
    const cuenta = await getMiCuenta();
    if (!cuenta) return;
    set({ cuenta });
    void renovarAvisos().catch(() => {}); // sin red: se reintenta al abrir el pedido
    // Los datos y los pedidos de la cuenta aparecen aunque sea otro celular.
    const guardados = usePedidosStore.getState();
    if (cuenta.nombre && cuenta.celular) guardados.guardarDatos(cuenta.nombre, cuenta.celular);
    guardados.sumarPedidos(cuenta.pedidos);
  },

  salir: async () => {
    // Este celular deja de recibir los avisos de la cuenta que sale.
    await desuscribir().catch(() => {});
    await cerrarSesion();
    usePedidosStore.getState().borrarTodo();
    set({ conSesion: false, cuenta: null });
  },
}));

// Se llama una sola vez, al arrancar la app.
export function escucharCuenta(): () => void {
  const cargar = () => void useCuentaStore.getState().cargar().catch(() => {}); // sin red: queda lo último
  cargar();
  return onCambioSesion((sesion) => {
    if (sesion) setTimeout(cargar, 0); // dentro del aviso, supabase todavía tiene la sesión tomada
    else useCuentaStore.setState({ conSesion: false, cuenta: null });
  });
}
