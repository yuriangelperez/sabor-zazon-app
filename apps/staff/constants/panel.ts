import { useWindowDimensions, type ViewStyle } from 'react-native';

// Desde este ancho las secciones van en una barra a la izquierda; más angosto, abajo.
export const ANCHO_BARRA_LATERAL = 900;
// Más angosto que esto, las tarjetas van en una sola columna.
const ANCHO_DOS_COLUMNAS = 1080;

// Gráficos: colores comprobados para daltonismo sobre el fondo de las tarjetas.
export const COLORES_GRAFICO = ['#C98500', '#3987e5', '#d95926', '#199e70'] as const;
export const COLOR_POCO = '#EC835A';

export const LINEA = '#27272A';
export const BORDE_CAMPO = '#3F3F46';
export const BIEN = '#5CC98A';
export const MAL = '#F2A29A';

/** Márgenes de las pantallas del panel y si entran dos columnas. */
export function usePagina() {
  const { width } = useWindowDimensions();
  const angosta = width < ANCHO_BARRA_LATERAL;
  const borde = angosta ? 16 : 28;
  const contenido: ViewStyle = {
    width: '100%',
    maxWidth: 1240,
    paddingHorizontal: borde,
    paddingTop: 4,
    paddingBottom: 40,
    gap: angosta ? 14 : 18,
  };
  return { angosta, borde, contenido, dosColumnas: width > ANCHO_DOS_COLUMNAS };
}
