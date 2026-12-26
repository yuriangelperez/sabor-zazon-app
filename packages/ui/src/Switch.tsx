import { Switch as RNSwitch, type SwitchProps } from 'react-native';

import { colors } from './theme';

// En la web, el círculo encendido tiene su propio color (verde agua de
// fábrica) y no sigue a `thumbColor`: acá es siempre el mismo.
const SOLO_WEB = { activeThumbColor: colors.textPrimary };

export function Switch(props: SwitchProps) {
  return <RNSwitch thumbColor={colors.textPrimary} {...SOLO_WEB} {...props} />;
}
