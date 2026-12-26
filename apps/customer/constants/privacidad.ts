import { LOCAL } from './local';

// Política de privacidad (/privacidad). Si cambia qué datos se guardan o qué
// servicio los recibe, hay que actualizarla.
export const PRIVACIDAD_ACTUALIZADA = 'Diciembre 2026';

export const PRIVACIDAD: { titulo: string; texto: string }[] = [
  {
    titulo: '1. Quiénes somos',
    texto: `${LOCAL.nombre}, ${LOCAL.calle}, ${LOCAL.localidad}, es responsable de los datos que nos das en saborysazon.xyz y en la app.`,
  },
  {
    titulo: '2. Qué datos guardamos',
    texto:
      'Al pedir: tu nombre, tu celular, la dirección y su ubicación en el mapa si elegís delivery, lo que pediste, tus observaciones y la forma de pago. Si creás una cuenta: tu correo, tus direcciones guardadas, tus sellos y tus cupones. Si activás los avisos: el identificador que nos da tu navegador para enviártelos. No guardamos los datos de tu tarjeta.',
  },
  {
    titulo: '3. Si entrás con Google',
    texto:
      'Google nos pasa tu nombre, tu correo y tu foto de perfil. Los usamos solo para crear tu cuenta y reconocerte cuando volvés. No vemos tu contraseña ni accedemos a tus correos, contactos o archivos.',
  },
  {
    titulo: '4. Para qué los usamos',
    texto:
      'Para preparar, cobrar y entregar tu pedido, avisarte cómo va, sumar tus sellos y responderte. Si activaste los avisos, también para contarte promociones; las podés apagar en Cuenta.',
  },
  {
    titulo: '5. Con quién los compartimos',
    texto:
      'No vendemos tus datos ni los usamos para publicidad de otros. Solo los reciben quienes hacen falta para que esto funcione: la persona que lleva tu pedido (nombre, celular y dirección), Mercado Pago si pagás por ahí, los servicios de mapas que ubican tu dirección, WhatsApp cuando nos escribimos, Google si entrás con tu cuenta o ves sus mapas, y las empresas que alojan la página, la base de datos y los correos. Algunas guardan la información fuera de Argentina.',
  },
  {
    titulo: '6. Cuánto tiempo los guardamos',
    texto:
      'Los datos de tu cuenta, mientras la tengas. Los pedidos, el tiempo necesario para la administración del local y las obligaciones legales. El carrito y tus últimos pedidos también quedan en tu propio equipo; se borran si limpiás los datos del navegador.',
  },
  {
    titulo: '7. Tus derechos',
    texto: `Podés pedirnos ver, corregir o borrar tus datos y tu cuenta por WhatsApp al ${LOCAL.whatsapps[0].etiqueta}. Tenés derecho a acceder a tus datos en forma gratuita cada seis meses, o antes si acreditás un interés legítimo (artículo 14, inciso 3, de la Ley 25.326). La Agencia de Acceso a la Información Pública, órgano de control de esa ley, recibe las denuncias y reclamos de quienes vean afectados sus derechos sobre protección de datos personales.`,
  },
  {
    titulo: '8. Cambios',
    texto: 'Si cambiamos esta política, publicamos la versión nueva en esta página con su fecha.',
  },
];
