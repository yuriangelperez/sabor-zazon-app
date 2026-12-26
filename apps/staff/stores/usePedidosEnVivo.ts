import { useEffect } from 'react';
import { Platform, Vibration } from 'react-native';
import { create } from 'zustand';
import { useAudioPlayer } from 'expo-audio';
import { useAlRecargar } from '@sabor/ui';
import type { EstadoPedido, Pedido } from '@sabor/types';
import { cambiarEstadoPedido, getCancelaciones, getPedidosActivos, marcarCancelacionVista, mensajeError, responderTransferencia, suscribirPedidos } from '@sabor/api-client';

import { avisarEnEscritorio } from '../services/notificaciones';
import { useSonidoStore } from './useSonidoStore';

const sonidoNuevoPedido = require('../assets/sonidos/nuevo_pedido.mp3');
const REPETIR_MS = 5000; // suena hasta que alguien abre el pedido

let reproducir: () => void = () => {};
let callar: () => void = () => {};
/** El sonido de pedido nuevo, una vez (botón "Probar"). */
export const probarSonido = () => reproducir();

// Pedidos que ya se anunciaron (o que ya estaban en pantalla), para que un
// pago aprobado no suene dos veces si Mercado Pago avisa más de una vez.
const anunciados = new Set<number>();
// Cancelaciones que ya se mostraron, para avisar una sola vez de cada una.
const canceladosAnunciados = new Set<string>();

interface PedidosEnVivoStore {
  pedidos: Pedido[];
  cargando: boolean;
  error: string | null;
  conectado: boolean;
  ultimoNuevo: number | null; // número del último pedido que entró (para el aviso)
  cancelados: Pedido[]; // los canceló el cliente y el local todavía no lo vio
  ultimoCancelado: number | null;
  cargar: () => Promise<void>;
  cambiarEstado: (id: string, estado: EstadoPedido) => Promise<void>;
  responderTransferencia: (id: string, respuesta: 'confirmada' | 'no_llego') => Promise<void>;
  /** Deja de sonar en este dispositivo; el pedido sigue por aceptar. */
  descartarAviso: () => void;
  descartarCancelado: () => void;
  cancelacionVista: (id: string) => Promise<void>;
}

export const usePedidosEnVivoStore = create<PedidosEnVivoStore>()((set, get) => ({
  pedidos: [],
  cargando: true,
  error: null,
  conectado: false,
  ultimoNuevo: null,
  cancelados: [],
  ultimoCancelado: null,

  cargar: async () => {
    const avisado = get().ultimoNuevo;
    try {
      const [pedidos, cancelados] = await Promise.all([getPedidosActivos(), getCancelaciones()]);
      // Si ya lo atendieron desde otro dispositivo, acá deja de sonar.
      if (avisado != null && avisado === get().ultimoNuevo && !pedidos.some((p) => p.numero === avisado && p.estado === 'por_aceptar')) {
        set({ ultimoNuevo: null });
      }
      pedidos.forEach((p) => anunciados.add(p.numero));
      const recien = cancelados.filter((p) => !canceladosAnunciados.has(p.id));
      recien.forEach((p) => canceladosAnunciados.add(p.id));
      set({ pedidos, cancelados, error: null, ...(recien.length ? { ultimoCancelado: recien[recien.length - 1].numero } : {}) });
    } catch (err) {
      set({ error: mensajeError(err, 'No se pudieron cargar los pedidos.') });
    } finally {
      set({ cargando: false });
    }
  },

  // Cambio optimista: se ve al instante y se revierte si falla.
  cambiarEstado: async (id, estado) => {
    const anteriores = get().pedidos;
    // Al aceptarlo deja de sonar en el momento, sin esperar a la base.
    const atendido = anteriores.some((p) => p.id === id && p.numero === get().ultimoNuevo);
    set({
      pedidos: anteriores.map((p) => (p.id === id ? { ...p, estado } : p)),
      ...(atendido ? { ultimoNuevo: null } : {}),
    });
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
  descartarCancelado: () => set({ ultimoCancelado: null }),

  cancelacionVista: async (id) => {
    const anteriores = get().cancelados;
    set({ cancelados: anteriores.filter((p) => p.id !== id), ultimoCancelado: null });
    try {
      await marcarCancelacionVista(id);
    } catch (err) {
      set({ cancelados: anteriores, error: mensajeError(err, 'No se pudo guardar.') });
    }
  },
}));

// Se monta una sola vez (layout de las pestañas): carga los pedidos, escucha
// en tiempo real y suena/vibra con cada pedido nuevo (RF-09 / RF-11).
export function usePedidosEnVivo() {
  const reproductor = useAudioPlayer(sonidoNuevoPedido);
  useAlRecargar(() => usePedidosEnVivoStore.getState().cargar());

  const sonando = usePedidosEnVivoStore((s) => s.ultimoNuevo);
  const conSonido = useSonidoStore((s) => s.activo);

  useEffect(() => {
    reproducir = () => {
      try {
        void reproductor.seekTo(0);
        reproductor.play();
      } catch {
        // En la web el navegador puede bloquear el sonido hasta que se toque la pantalla.
      }
    };
    callar = () => {
      try {
        reproductor.pause();
      } catch {
        // El reproductor ya no está (se cerró la pantalla).
      }
    };
    return () => {
      reproducir = () => {};
      callar = () => {};
    };
  }, [reproductor]);

  useEffect(() => {
    if (sonando == null || !conSonido) return;
    reproducir();
    const repetir = setInterval(() => reproducir(), REPETIR_MS);
    return () => {
      clearInterval(repetir);
      callar(); // el sonido dura casi 8 segundos: se corta, no se deja terminar
    };
  }, [sonando, conSonido]);

  // Una cancelación suena una vez, para que en la cocina dejen de prepararlo.
  const cancelado = usePedidosEnVivoStore((s) => s.ultimoCancelado);
  useEffect(() => {
    if (cancelado == null) return;
    if (Platform.OS !== 'web') Vibration.vibrate([0, 400, 200, 400]);
    if (useSonidoStore.getState().activo) reproducir();
  }, [cancelado]);

  useEffect(() => {
    const { cargar } = usePedidosEnVivoStore.getState();
    void cargar();

    const desuscribir = suscribirPedidos((evento) => {
      const esNuevo = (evento.tipo === 'nuevo' || evento.tipo === 'pagado') && !anunciados.has(evento.numero);
      if (esNuevo) {
        anunciados.add(evento.numero);
        usePedidosEnVivoStore.setState({ ultimoNuevo: evento.numero });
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
  }, []);
}
