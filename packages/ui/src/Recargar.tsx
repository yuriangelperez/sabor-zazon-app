import { useState } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';

import { recargarDatos } from './datosRecargables';
import { colors } from './theme';

// Deslizar hacia abajo para recargar. Va en `refreshControl` de cualquier
// lista: `<ScrollView refreshControl={<Recargar />}>`. Qué se recarga lo dice
// cada pantalla con `useAlRecargar`. La versión de la web es Recargar.web.tsx.
export function Recargar(props: Partial<RefreshControlProps>) {
  const [recargando, setRecargando] = useState(false);
  const recargar = async () => {
    setRecargando(true);
    await recargarDatos();
    setRecargando(false);
  };

  return (
    <RefreshControl
      {...props}
      refreshing={recargando}
      onRefresh={() => void recargar()}
      tintColor={colors.acento}
      colors={[colors.acento]}
      progressBackgroundColor={colors.surfaceAlt}
    />
  );
}
