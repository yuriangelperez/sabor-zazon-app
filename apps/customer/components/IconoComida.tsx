import { Image, type ColorValue, type ImageSourcePropType } from 'react-native';
import { colors } from '@sabor/ui';

// Íconos propios de comida venezolana que Ionicons no tiene. Son blancos y
// se pintan del color que haga falta.
const ICONOS = {
  arepa: require('../assets/images/iconos/arepa.png'),
  empanada: require('../assets/images/iconos/empanada.png'),
  tequeno: require('../assets/images/iconos/tequeno.png'),
  carne: require('../assets/images/iconos/carne.png'),
  pollo: require('../assets/images/iconos/pollo.png'),
  porotos: require('../assets/images/iconos/porotos.png'),
  queso: require('../assets/images/iconos/queso.png'),
} satisfies Record<string, ImageSourcePropType>;

export type NombreIconoComida = keyof typeof ICONOS;

interface IconoComidaProps {
  nombre: NombreIconoComida;
  size?: number;
  color?: ColorValue;
}

export function IconoComida({ nombre, size = 20, color = colors.textPrimary }: IconoComidaProps) {
  return <Image source={ICONOS[nombre]} tintColor={color} style={{ width: size, height: size }} accessible={false} />;
}
