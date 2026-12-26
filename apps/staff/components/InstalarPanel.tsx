import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Text, useInstalacion, type Equipo } from '@sabor/ui';

import { Caja } from './Caja';
import { piezas } from './piezas';

const PASOS: Record<Equipo, string> = {
  android: 'En Chrome, tocá los tres puntos de arriba y elegí “Instalar app” o “Agregar a la pantalla principal”.',
  iphone: 'En Safari, tocá “Compartir” y elegí “Agregar a inicio”.',
  compu: 'En Chrome o Edge, tocá el ícono de instalar al final de la barra de direcciones.',
};

// El panel como app, con su ícono y sin la barra del navegador. Solo en la web.
export function InstalarPanel() {
  const { instalada, equipo, puedeInstalar, instalar } = useInstalacion();
  if (instalada) return null;
  return (
    <Caja titulo="Instalar el panel" icono="download-outline">
      <Text style={piezas.ayuda}>Queda con su ícono, como cualquier programa, y abre en su propia ventana.</Text>
      {puedeInstalar ? (
        <Button
          label="Instalar"
          icono={<Ionicons name="download-outline" size={20} color={colors.sobreAcento} />}
          onPress={() => void instalar()}
          style={{ minHeight: 48, paddingVertical: 8 }}
        />
      ) : (
        <Text style={piezas.texto}>{PASOS[equipo]}</Text>
      )}
    </Caja>
  );
}
