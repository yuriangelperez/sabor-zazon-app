import { create } from 'zustand';
import type { StockLocal } from '@sabor/types';
import { getStock } from '@sabor/api-client';

interface StockStore {
  stock: StockLocal | null; // null: no se sabe, y no se limita nada
  cargar: () => Promise<void>;
}

export const useStockStore = create<StockStore>((set) => ({
  stock: null,
  cargar: async () => {
    try {
      set({ stock: await getStock() });
    } catch {
      // Sin conexión queda lo último que se supo; al confirmar controla la base.
    }
  },
}));
