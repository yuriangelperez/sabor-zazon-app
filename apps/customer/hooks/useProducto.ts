import { useCallback, useEffect, useState } from 'react';
import { useAlRecargar } from '@sabor/ui';
import type { Producto } from '@sabor/types';
import { getIngredientes, getProductoById, mensajeError } from '@sabor/api-client';
import { aplicarIngredientesAgotados, estaDisponible } from '@sabor/utils';

export function useProducto(id: string | undefined) {
  const [producto, setProducto] = useState<Producto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const traer = useCallback(async () => {
    const [p, ingredientes] = await Promise.all([getProductoById(id ?? ''), getIngredientes()]);
    const conStock = p ? aplicarIngredientesAgotados([p], ingredientes)[0] : null;
    // Un producto pausado se trata como inexistente para el cliente.
    return conStock && estaDisponible(conStock) ? conStock : null;
  }, [id]);

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setError(null);

    traer()
      .then((p) => {
        if (!cancelado) setProducto(p);
      })
      .catch((err) => {
        if (!cancelado) setError(mensajeError(err, 'No se pudo cargar el producto.'));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [traer]);

  // Si no cambió nada queda el mismo, para no borrar los rellenos ya elegidos.
  useAlRecargar(async () => {
    const nuevo = await traer();
    setProducto((anterior) => (JSON.stringify(anterior) === JSON.stringify(nuevo) ? anterior : nuevo));
  });

  return { producto, cargando, error };
}
