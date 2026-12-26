import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ImagenProducto, Punto } from '@sabor/types';

export interface PedidoGuardado {
  id: string;
  numero: number;
  codigo: string;
  creadoEn: string;
  imagen?: ImagenProducto; // foto del primer producto
}

// Dirección de un delivery anterior, en las mismas partes que pide el checkout.
export interface DireccionGuardada {
  calle: string;
  altura: string;
  sinNumero: boolean;
  localidad: string;
  detalle: string;
  pin: Punto | null; // si la marcó en el mapa
}

const MAXIMO_DIRECCIONES = 3;
const claveDireccion = (d: DireccionGuardada) => `${d.calle}|${d.altura}|${d.localidad}`.toLowerCase();

interface PedidosStore {
  pedidos: PedidoGuardado[];
  // Datos del último checkout, para no tipearlos de nuevo la próxima vez.
  nombre: string;
  celular: string;
  direcciones: DireccionGuardada[]; // la última usada primero
  guardarPedido: (pedido: PedidoGuardado) => void;
  guardarDatos: (nombre: string, celular: string) => void;
  guardarDireccion: (direccion: DireccionGuardada) => void;
  quitarDireccion: (direccion: DireccionGuardada) => void;
  quitarPedidos: (ids: string[]) => void;
  /** Suma los de la cuenta que no estén (hechos desde otro dispositivo). */
  sumarPedidos: (pedidos: PedidoGuardado[]) => void;
  borrarTodo: () => void;
}

// Pedidos hechos desde este dispositivo, para poder volver a su seguimiento.
export const usePedidosStore = create<PedidosStore>()(
  persist(
    (set) => ({
      pedidos: [],
      nombre: '',
      celular: '',
      direcciones: [],
      guardarPedido: (pedido) => set((s) => ({ pedidos: [pedido, ...s.pedidos].slice(0, 20) })),
      guardarDatos: (nombre, celular) => set({ nombre, celular }),
      guardarDireccion: (direccion) =>
        set((s) => ({
          direcciones: [direccion, ...s.direcciones.filter((d) => claveDireccion(d) !== claveDireccion(direccion))].slice(
            0,
            MAXIMO_DIRECCIONES
          ),
        })),
      quitarDireccion: (direccion) =>
        set((s) => ({ direcciones: s.direcciones.filter((d) => claveDireccion(d) !== claveDireccion(direccion)) })),
      // Pedidos que ya no existen en la base (ej. borrados por el local).
      quitarPedidos: (ids) => set((s) => ({ pedidos: s.pedidos.filter((p) => !ids.includes(p.id)) })),
      sumarPedidos: (nuevos) =>
        set((s) => {
          const faltan = nuevos.filter((n) => !s.pedidos.some((p) => p.id === n.id));
          if (faltan.length === 0) return s;
          return {
            pedidos: [...s.pedidos, ...faltan].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).slice(0, 20),
          };
        }),
      borrarTodo: () => set({ pedidos: [], nombre: '', celular: '', direcciones: [] }),
    }),
    {
      name: 'sabor-pedidos',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
