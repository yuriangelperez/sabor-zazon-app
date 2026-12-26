import { Text } from '@sabor/ui';
import { formatPrice } from '@sabor/utils';

import { piezas } from './piezas';

// Ventas, envíos y propinas se muestran por separado; acá va la suma.
export function TotalCobrado({ monto }: { monto: number }) {
  return (
    <Text style={piezas.ayuda}>
      En total cobraste <Text style={piezas.fuerte}>{formatPrice(monto)}</Text>, con los envíos y las propinas.
    </Text>
  );
}
