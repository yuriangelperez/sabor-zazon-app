import { useEffect } from 'react';
import { useAlRecargar } from '@sabor/ui';

import { useStockStore } from '../stores/useStockStore';

const CADA_MS = 60_000;

// Mantiene al día lo que queda de cada relleno. Va una sola vez, en el layout.
export function useCargarStock() {
  const cargar = useStockStore((s) => s.cargar);
  useEffect(() => {
    void cargar();
    const intervalo = setInterval(() => void cargar(), CADA_MS);
    return () => clearInterval(intervalo);
  }, [cargar]);
  useAlRecargar(cargar);
}
