// Cuenta del cliente en la app (función `mi_cuenta`, migración 0009).
export type TipoCupon = 'arepa' | 'tequenos';

export interface CuponSellos {
  id: string;
  tipo: TipoCupon;
}

export interface MiCuenta {
  email: string | null;
  nombre: string | null;
  celular: string | null;
  sellos: number; // en la tarjeta actual
  sellosPorTarjeta: number;
  premio: TipoCupon; // lo que da la tarjeta actual
  cupones: CuponSellos[]; // sin usar
  pedidos: { id: string; numero: number; codigo: string; creadoEn: string }[];
}
