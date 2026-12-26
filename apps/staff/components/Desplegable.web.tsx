import { createElement } from 'react';
import { colors, fonts } from '@sabor/ui';

import { BORDE_CAMPO } from '../constants/panel';
import type { DesplegableProps } from './Desplegable';

const estilo = {
  width: '100%',
  minHeight: 46,
  boxSizing: 'border-box',
  padding: '0 12px',
  borderRadius: 8,
  border: `1px solid ${BORDE_CAMPO}`,
  background: colors.background,
  color: colors.textPrimary,
  colorScheme: 'dark',
  fontFamily: fonts.regular,
  fontSize: 16,
};

export function Desplegable({ titulo, valor, opciones, onChange }: DesplegableProps) {
  return createElement(
    'select',
    {
      'aria-label': titulo,
      value: valor,
      onChange: (e: { target: { value: string } }) => onChange(e.target.value),
      style: estilo,
    },
    opciones.map((o) => createElement('option', { key: o.id, value: o.id }, o.label))
  );
}
