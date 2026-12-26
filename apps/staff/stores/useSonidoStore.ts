import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Si este dispositivo suena con cada pedido nuevo.
export const useSonidoStore = create<{ activo: boolean; setActivo: (v: boolean) => void }>()(
  persist((set) => ({ activo: true, setActivo: (activo) => set({ activo }) }), {
    name: 'sonido-pedidos',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);
