import type { PedidoInformePedidosYa, UsoPedidosYa } from '@sabor/types';

// Lee el informe de pedidos de PedidosYa (orderDetails.csv).

/** "Arepa De Pabellón " → "arepa de pabellon". */
export function normalizarNombre(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function leerCsv(texto: string): string[][] {
  const contenido = texto.replace(/^\ufeff/, '');
  // Si se abrió y se guardó con Excel en castellano, queda separado con punto y coma.
  const primera = contenido.slice(0, contenido.indexOf('\n') + 1 || undefined);
  const separador = primera.split(';').length > primera.split(',').length ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < contenido.length; i++) {
    const c = contenido[i];
    if (entreComillas) {
      if (c !== '"') celda += c;
      else if (contenido[i + 1] === '"') {
        celda += '"';
        i++;
      } else entreComillas = false;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) {
      fila.push(celda);
      celda = '';
    } else if (c === '\n') {
      filas.push([...fila, celda]);
      fila = [];
      celda = '';
    } else if (c !== '\r') celda += c;
  }
  if (celda || fila.length) filas.push([...fila, celda]);
  return filas.filter((f) => f.some((x) => x.trim() !== ''));
}

/** "14.998,00" → 14998. */
function leerMonto(texto: string): number {
  const t = texto.trim();
  if (!t) return 0;
  if (!/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(t)) throw new Error(`No se entiende el monto "${t}" del informe.`);
  return Number(t.replace(/\./g, '').replace(',', '.'));
}

/** "2026-12-20 10:44", o "20/12/2026 10:44" si pasó por Excel. */
function leerFecha(texto: string): string {
  const t = texto.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]} ${iso[4].padStart(2, '0')}:${iso[5]}`;
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})/.exec(t);
  if (local) return `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')} ${local[4].padStart(2, '0')}:${local[5]}`;
  throw new Error(`No se entiende la fecha "${t}" del informe.`);
}

// La cocción y las salsas no usan rellenos.
const OPCION_SIN_RELLENO = /^(asad[ao]s?|frit[ao]s?|salsas?\b.*)$/;

/** "1 Tequeños x20, 1 Arepa Catira [1 Asada, 2 Salsa de ajo]" → lo que hay que descontar. */
export function leerArticulos(texto: string): UsoPedidosYa[] {
  const usos = new Map<string, number>();
  const sumar = (nombre: string, n: number) => usos.set(nombre, (usos.get(nombre) ?? 0) + n);
  // Las comas separan productos solo afuera de los corchetes y antes de un número.
  for (const parte of texto.split(/,\s*(?=\d+\s)(?![^[]*\])/)) {
    if (!parte.trim()) continue;
    const m = /^\s*(\d+)\s+(.+?)\s*(?:\[(.*)\])?\s*$/s.exec(parte);
    if (!m) throw new Error(`No se entiende el producto "${parte.trim()}" del informe.`);
    const cantidad = Number(m[1]);
    const producto = normalizarNombre(m[2]);
    sumar(producto, cantidad);
    for (const opcion of (m[3] ?? '').split(/,\s*(?=\d+\s)/)) {
      const o = /^\s*(\d+)\s+(.+?)\s*$/.exec(opcion);
      if (!o) continue;
      const nombre = normalizarNombre(o[2]);
      if (!OPCION_SIN_RELLENO.test(nombre)) sumar(`${producto} > ${nombre}`, cantidad * Number(o[1]));
    }
  }
  return [...usos].map(([nombre, cantidad]) => ({ nombre, cantidad }));
}

/** Cuántos tequeños dice el nombre: "tequenos fritos x10" → 10, "6 tequenos y 2 arepas" → 6. */
export function tequenosEnNombre(nombre: string): number | null {
  const n = /^(\d+) teque/.exec(nombre)?.[1] ?? /^teque.*\bx ?(\d+)$/.exec(nombre)?.[1];
  return n && Number(n) > 0 ? Number(n) : null;
}

/** Los pedidos del informe. Tira un error con un mensaje para mostrar si no es ese archivo. */
export function leerInformePedidosYa(texto: string): PedidoInformePedidosYa[] {
  const [cabeza = [], ...filas] = leerCsv(texto);
  const columnas = new Map(cabeza.map((c, i) => [normalizarNombre(c), i]));
  const necesarias = [
    'nro de pedido', 'estado del pedido', 'fecha del pedido', 'total parcial', 'comision',
    'ingreso estimado', 'articulos del pedido',
  ];
  if (necesarias.some((c) => !columnas.has(c))) {
    throw new Error('Este archivo no es el informe de pedidos de PedidosYa. Tiene que ser el CSV que se llama orderDetails.');
  }
  const pedidos = new Map<string, PedidoInformePedidosYa>();
  for (const fila of filas) {
    const de = (columna: string) => fila[columnas.get(columna) ?? -1]?.trim() ?? '';
    const numero = de('nro de pedido');
    if (!/^\d+$/.test(numero)) {
      throw new Error(`El número de pedido "${numero}" está dañado. Descargá el informe de nuevo y subilo sin abrirlo con Excel.`);
    }
    const estado = de('estado del pedido');
    const articulos = de('articulos del pedido');
    pedidos.set(numero, {
      numero,
      fecha: leerFecha(de('fecha del pedido')),
      estado,
      cancelado: de('cancelado el') !== '' || /cancel|rechaz/i.test(estado),
      preparado: /^entregado$/i.test(estado) || de('retirado del local el') !== '' || de('lista para retiro') !== '',
      vendido: leerMonto(de('total parcial')),
      comision: leerMonto(de('comision')),
      pagoEnLinea: leerMonto(de('comision por pago en linea')),
      cargoPlus: leerMonto(de('descuento financiado por usted')),
      impuestos: leerMonto(de('impuesto')),
      neto: leerMonto(de('ingreso estimado')),
      articulos,
      usos: leerArticulos(articulos),
    });
  }
  if (pedidos.size === 0) throw new Error('El informe no tiene pedidos.');
  return [...pedidos.values()];
}
