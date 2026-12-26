import { useEffect } from 'react';
import { Platform, Vibration } from 'react-native';
import { create } from 'zustand';
import { useAudioPlayer } from 'expo-audio';
import type { EstadoPedido, Pedido } from '@sabor/types';
import { cambiarEstadoPedido, getPedidosActivos, mensajeError, responderTransferencia, suscribirPedidos } from '@sabor/api-client';

import { avisarEnEscritorio } from '../services/notificaciones';

const sonidoNuevoPedido = require('../assets/sonidos/nuevo_pedido.mp3');

// Pedidos que ya se anunciaron (o que ya estaban en pantalla), para que un
// pago aprobado no suene dos veces si Mercado Pago avisa más de una vez.
const anunciados = new Set<number>();

interface PedidosEnVivoStore {
  pedidos: Pedido[];
  cargando: boolean;
  error: string | null;
  conectado: boolean;
  ultimoNuevo: number | null; // número del último pedido que entró (para el aviso)
  cargar: () => Promise<void>;
  cambiarEstado: (id: string, estado: EstadoPedido) => Promise<void>;
  responderTransferencia: (id: string, respuesta: 'confirmada' | 'no_llego') => Promise<void>;
  descartarAviso: () => void;
}

export const usePedidosEnVivoStore = create<PedidosEnVivoStore>()((set, get) => ({
  pedidos: [],
  cargando: true,
  error: null,
  conectado: false,
  ultimoNuevo: null,

  cargar: async () => {
    try {
      const pedidos = await getPedidosActivos();
      pedidos.forEach((p) => anunciados.add(p.numero));
      set({ pedidos, error: null });
    } catch (err) {
      set({ error: mensajeError(err, 'No se pudieron cargar los pedidos.') });
    } finally {
      set({ cargando: false });
    }
  },

  // Cambio optimista: se ve al instante y se revierte si falla.
  cambiarEstado: async (id, estado) => {
    const anteriores = get().pedidos;
    set({ pedidos: anteriores.map((p) => (p.id === id ? { ...p, estado } : p)) });
    try {
      await cambiarEstadoPedido(id, estado);
      await get().cargar();
    } catch (err) {
      set({ pedidos: anteriores, error: mensajeError(err, 'No se pudo actualizar el pedido.') });
    }
  },

  responderTransferencia: async (id, respuesta) => {
    const anteriores = get().pedidos;
    set({ pedidos: anteriores.map((p) => (p.id === id ? { ...p, transferencia: respuesta } : p)) });
    try {
      await responderTransferencia(id, respuesta);
      await get().cargar();
    } catch (err) {
      set({ pedidos: anteriores, error: mensajeError(err, 'No se pudo actualizar el pago.') });
    }
  },

  descartarAviso: () => set({ ultimoNuevo: null }),
}));

// Se monta una sola vez (layout de las pestañas): carga los pedidos, escucha
// en tiempo real y suena/vibra con cada pedido nuevo (RF-09 / RF-11).
export function usePedidosEnVivo() {
  const reproductor = useAudioPlayer(sonidoNuevoPedido);

  useEffect(() => {
    const { cargar } = usePedidosEnVivoStore.getState();
    void cargar();

    const desuscribir = suscribirPedidos((evento) => {
      const esNuevo = (evento.tipo === 'nuevo' || evento.tipo === 'pagado') && !anunciados.has(evento.numero);
      if (esNuevo) {
        anunciados.add(evento.numero);
        usePedidosEnVivoStore.setState({ ultimoNuevo: evento.numero });
        try {
          reproductor.seekTo(0);
          reproductor.play();
        } catch {
          // En la web el navegador puede bloquear el sonido hasta que se toque la pantalla.
        }
        if (Platform.OS !== 'web') Vibration.vibrate([0, 400, 200, 400]);
        else avisarEnEscritorio(evento.numero);
      }
      void usePedidosEnVivoStore.getState().cargar();
    });
    usePedidosEnVivoStore.setState({ conectado: true });

    // Respaldo por si se corta el WebSocket (ej. el celular se bloqueó).
    const respaldo = setInterval(() => void usePedidosEnVivoStore.getState().cargar(), 30_000);

    return () => {
      desuscribir();
      clearInterval(respaldo);
      usePedidosEnVivoStore.setState({ conectado: false });
    };
  }, [reproductor]);
}
