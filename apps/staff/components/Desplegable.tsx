import { Selector } from '@sabor/ui';

export interface DesplegableProps {
  titulo: string;
  valor: string;
  opciones: { id: string; label: string }[];
  onChange: (id: string) => void;
  /** Para lugares angostos, en la web. */
  compacto?: boolean;
}

// En el celular abre la lista desde abajo; en la web es el desplegable del navegador.
export function Desplegable({ compacto: _, ...props }: DesplegableProps) {
  return <Selector {...props} />;
}
