import { useEffect, useRef } from 'react';

const cargas = new Set<() => unknown>();
const MINIMO_MS = 600; // menos que eso parece que no pasó nada
const MAXIMO_MS = 10_000; // sin conexión no queda girando para siempre

const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** Se vuelve a llamar cuando la persona desliza hacia abajo para recargar. */
export function useAlRecargar(carga: () => unknown) {
  const ultima = useRef(carga);
  useEffect(() => {
    ultima.current = carga;
  });
  useEffect(() => {
    const llamar = () => ultima.current();
    cargas.add(llamar);
    return () => {
      cargas.delete(llamar);
    };
  }, []);
}

// Trae los datos de nuevo sin volver a armar la pantalla: lo que se estaba
// escribiendo queda como estaba. Cada carga muestra su propio error.
export async function recargarDatos(): Promise<void> {
  const todas = Promise.allSettled([...cargas].map(async (carga) => carga()));
  await Promise.all([Promise.race([todas, esperar(MAXIMO_MS)]), esperar(MINIMO_MS)]);
}
