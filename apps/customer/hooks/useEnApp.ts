import { useInstalacion } from './useInstalacion';

// ¿Es la app instalada (o el APK), y no la página en el navegador? Solo ahí
// hay ingreso, sellos, cupones y barra de abajo.
export function useEnApp(): boolean {
  return useInstalacion().abiertaComoApp;
}
