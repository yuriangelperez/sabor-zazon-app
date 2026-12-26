export function formatPrice(amount: number, currency: string = 'ARS'): string {
  // Sin el espacio que se agrega después del signo: "$9.449".
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount).replace(/\s/g, '');
}
