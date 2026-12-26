import { Platform } from 'react-native';

// En la web no existe el driver nativo y React Native avisa por consola.
export const USAR_DRIVER_NATIVO = Platform.OS !== 'web';
