# Sabor y Sazón — Monorepo

Estructura:

- `apps/landing` — Landing en HTML/CSS/JS con los productos; sus botones llevan a la web de pedidos
- `apps/customer` — Web/app de pedidos: menú + carrito + checkout + seguimiento (RF-01 a RF-08)
- `apps/staff` — Portal de recepción de pedidos (RF-09 a RF-13)
- `apps/owner` — Dashboard financiero de la dueña (RF-14 a RF-20)
- `packages/ui` — Theme (colores y Poppins de web-sabor-sazon.vercel.app), encabezado con la bandera y componentes compartidos
- `packages/types` — Tipos compartidos: `Producto`, `Orden`, `Usuario`, `Cupon`
- `packages/api-client` — Cliente único de Supabase
- `packages/utils` — Utilidades (formateo de precios, etc.)

## Primeros pasos (en tu máquina, no acá)

```bash
# 1. Instalar dependencias de todo el workspace
npm install

# 2. Completar las variables de entorno de cada app
cp apps/customer/.env.example apps/customer/.env
cp apps/staff/.env.example apps/staff/.env
cp apps/owner/.env.example apps/owner/.env
# y cargar EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY de tu proyecto Supabase

# 3. Levantar cada app
npm run landing        # landing HTML en http://localhost:3000
npm run customer:web   # web de pedidos, en el navegador (http://localhost:8081)
npm run customer       # app de pedidos, con Expo Go / QR
npm run staff          # recepción: pedidos en vivo + administración del menú
npm run staff:web      # portal de recepción
npm run owner:web      # dashboard financiero
```

## Probar antes de publicar

Los cambios se juntan en la rama `pruebas`, que Vercel no publica. Para verlos:

```bash
git switch pruebas
npm run probar   # trae lo último y abre la página (localhost:8081) y el panel (localhost:8082)
```

Usa la base real: un pedido hecho ahí entra de verdad. Cuando está aprobado, se pasa
`pruebas` a `claude/diseno-nuevo` y se publica una sola vez.

## Base de datos (Supabase)

Todo vive en el esquema `saborsazon` (no choca con otros proyectos en `public`).

1. **SQL Editor** → pegar y ejecutar `supabase/migrations/0001_esquema.sql`.
2. **SQL Editor** → pegar y ejecutar `supabase/seed.sql` (menú, zonas de envío (solo hasta la 0005),
   ingredientes y datos de transferencia). Se puede volver a correr sin duplicar.
3. **Project Settings → Data API → Exposed schemas** → agregar `saborsazon` y guardar.
4. **Project Settings → API** → copiar *Project URL* y *anon public key* en el
   `.env` de cada app (`apps/customer/.env`, `apps/staff/.env`).
   Después de `0001` y `seed`, correr en orden el resto de `supabase/migrations/`.
5. **Ingreso de clientes en la app** (código por correo o Google), en Authentication:
   - *Emails → Magic Link* y *Confirm signup*: pegar `supabase/plantillas/codigo.html`
     (lleva `{{ .Token }}`, el código de 6 números). El largo se elige en *Providers → Email*.
   - *Emails → SMTP*: cargar un servidor propio. El de prueba de Supabase manda
     muy pocos correos por hora.
   - *Providers → Google*: Client ID y Secret de Google Cloud. Si está apagado,
     el botón no aparece.
   - *URL Configuration*: Site URL `https://saborysazon.xyz` y Redirect URL
     `https://saborysazon.xyz/entrar`.
6. **Usuarios de recepción / dueña**: Authentication → Users → *Add user*
   (email + contraseña, marcar *Auto Confirm*). Después, en el SQL Editor:

   ```sql
   update saborsazon.perfiles set rol = 'recepcionista' where email = 'recepcion@tu-mail.com';
   update saborsazon.perfiles set rol = 'duena'         where email = 'duena@tu-mail.com';
   ```

Para cambiar el menú inicial: editar `supabase/catalogo-inicial.ts` y correr
`npm run seed:generar`. Después, el día a día se administra desde la app de staff.

## Por qué esta estructura

- **Cada app es independiente** (bundle propio, login propio) pero comparte
  theme, tipos y el cliente de Supabase vía `packages/*`, así el carrito, el
  producto y la orden se definen una sola vez y no se desincronizan entre
  cliente / staff / dueña.
- Sigue el patrón de `newyou-app`: Expo Router (`app/`), `components/`,
  `hooks/`, `services/`, `stores/` (Zustand), `schemas/` (Zod) dentro de cada
  app.

## Próximos pasos sugeridos (en orden)

1. Crear el proyecto en Supabase y las tablas: `productos`, `opciones_combo`,
   `ordenes`, `items_orden`, `usuarios`, `cupones`, `resenas`.
2. Migrar el contenido de `Web-Sabor-Sazon` a `apps/customer/app/(public)/index.tsx`.
3. Migrar `mockMenu` de `sabor-zazon-app` a Supabase y armar `menuService` en
   `packages/api-client`.
4. Construir `ProductCard`, `QuantityStepper` (`-3+` → agregar) y
   `CategoryTabs` en `packages/ui`.
5. Armar `useCarritoStore` (Zustand + persistencia) en `apps/customer/stores`.
6. Checkout: métodos de pago, delivery/retiro, cupón, propina, PDF.
7. Realtime: `apps/staff` escuchando `ordenes` por Supabase Realtime +
   alerta sonora (RF-11).
8. `apps/owner`: gráficos de ventas, cupones, reembolsos, reseñas.

## Notas de la migración desde los repos actuales

- `sabor-zazon-app` usaba `App.tsx` como entrypoint sin Expo Router: en este
  monorepo cada app usa `index.ts` → `import 'expo-router/entry'` y
  `app/_layout.tsx` como raíz, igual que `newyou-app`.
- El contenido de `src/` de `sabor-zazon-app` se reparte entre
  `apps/customer/{components,hooks,services,stores}` y, si es reutilizable
  por `staff`/`owner`, sube a `packages/`.
# sabor-zazon-app

## Publicar

### Web (Vercel)

Todo sale de un único proyecto de Vercel. El panel tiene su propia dirección
porque, si compartiera la de la página, Chrome no dejaría instalar las dos apps
por separado (los desvíos están en `vercel.json`):

| Dirección | Qué es |
|---|---|
| `https://saborysazon.xyz` | la página y los pedidos (`apps/customer`) |
| `https://panel.saborysazon.xyz/panel` | el panel del local (`apps/staff`); `saborysazon.xyz/panel` y `/admin` llevan ahí |

1. El proyecto de Vercel es `saborysazon`, con **Root Directory** vacío (la raíz
   del repo). `sabor-zazon` es la portada anterior (`apps/landing`). El resto lo toma de `vercel.json`, que corre `npm run build:web` y
   arma las dos apps juntas en `dist/`.
2. **Settings → Environment Variables**: `EXPO_PUBLIC_SUPABASE_URL` y
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (el `.env` no se sube).
3. **Settings → Domains**: agregar `saborysazon.xyz` y `panel.saborysazon.xyz`, y cargar en el proveedor
   del dominio los registros DNS que muestra Vercel.
4. Supabase → Edge Functions → **Secrets**: `APP_URL` = `https://saborysazon.xyz`
   (a dónde vuelve el cliente después de pagar en Mercado Pago).

`apps/landing` es la portada anterior: la reemplaza la página de inicio de
`apps/customer`.

### App instalable (EAS Build)

```bash
npm install -g eas-cli
eas login
cd apps/staff            # o apps/customer
eas init                 # vincula la app con tu cuenta de expo.dev
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value "https://xxxx.supabase.co" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "sb_publishable_..." --visibility plaintext
eas build -p android --profile preview      # APK con link de descarga
```

Sin EAS, en una compu con Java 17 y el SDK de Android: `node scripts/construir-apk.mjs`
(las variables están explicadas en el archivo). La firma no va al repositorio y hay
que usar siempre la misma: con otra, Android no deja actualizar la app instalada.

Esa APK se actualiza sola: cada publicación del sitio deja la última versión en
`/panel/actualizacion` y la app la baja al abrirse. Solo hace falta instalar otra APK
cuando cambia algo compilado de Android (un paquete nativo, permisos, ícono);
`apps/staff/version-nativa.js` lo detecta y las APK viejas no bajan esa versión.

La que se descarga desde Ajustes del panel es `apps/staff/public/app/panel-sabor-y-sazon.apk`:
al armar una nueva, con un `VERSION_APK` más alto, reemplazá ese archivo.

Para la Play Store: repetí `eas env:create` con `--environment production`,
y después `eas build -p android --profile production` + `eas submit -p android`.

### Notificaciones de pedidos (APK de recepción)

Cuando entra un pedido, Supabase manda un push a cada celular de recepción con
sesión iniciada, aunque la app esté cerrada. Una sola vez:

1. Supabase → SQL Editor → correr `supabase/migrations/0002_notificaciones.sql`.
2. [Firebase](https://console.firebase.google.com) → crear proyecto → agregar app
   **Android** con el paquete `com.saborysazon.recepcion` → descargar
   `google-services.json` y guardarlo en `apps/staff/google-services.json`
   (se commitea: EAS solo sube los archivos del repo).
3. Firebase → Configuración del proyecto → Cuentas de servicio →
   **Generar nueva clave privada** (baja un `.json`; ese NO se commitea).
4. `cd apps/staff && eas credentials` → Android → production/preview →
   **Google Service Account → Manage your Google Service Account Key for Push
   Notifications (FCM V1)** → subir el `.json` del paso 3.
5. `eas build -p android --profile preview` e instalar el APK nuevo.

Al entrar, la app pide permiso de notificaciones. El estado se ve en Ajustes →
"Avisos de pedidos". En Expo Go y en la web no hay push (con la app abierta
sigue sonando igual).

### Compu principal (el local cierra si se apaga)

El local solo recibe pedidos si la compu principal está prendida, con internet y
con el panel abierto en el navegador (y la sesión iniciada). Avisa cada 30
segundos; si pasan 2 minutos sin aviso, el local figura cerrado y la base
rechaza los pedidos. Cuando la compu vuelve, se abre solo (dentro del horario).

1. Supabase → SQL Editor → correr `supabase/migrations/0007_compu_principal.sql`.
2. Publicar la página y el panel.
3. En la compu principal: panel → Ajustes → **Compu principal** →
   *Usar esta compu*.

Mientras no elijas una, no cambia nada. Si se rompe, desde cualquier equipo de
recepción (también el celular) podés tocar *Dejar de usarla*. Queda guardada en
ese navegador: si cambiás de navegador o borrás sus datos, elegila de nuevo.

### Mercado Pago (tarjeta y link de pago)

Los pedidos con **Tarjeta** o **Mercado Pago** se pagan en Mercado Pago
(Checkout Pro). Recepción ve el pedido y recibe el aviso recién cuando el
pago se aprueba. El Access Token vive solo en Supabase (Edge Functions), nunca
en la app.

1. Supabase → SQL Editor → correr `supabase/migrations/0003_mercadopago.sql`.
2. [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app)
   → **Crear aplicación** → tipo *Pagos online* → *Checkout Pro*.
   En **Credenciales** copiá el **Access Token** (primero el de prueba).
3. Supabase → Edge Functions → **Secrets** → agregar:
   - `MP_ACCESS_TOKEN` = el Access Token

   Después de pagar, el cliente vuelve a la página desde la que pidió.
4. Subir las funciones (desde la raíz del repo):
   ```bash
   npx supabase login
   npx supabase link --project-ref sotvdadprinmmmhdweyo
   npx supabase functions deploy mp-pago --no-verify-jwt
   npx supabase functions deploy mp-webhook --no-verify-jwt
   ```
5. (Opcional) Mercado Pago → tu app → **Webhooks** → URL
   `https://sotvdadprinmmmhdweyo.supabase.co/functions/v1/mp-webhook`, evento **Pagos**.
   Copiá la clave secreta y guardala en Supabase como `MP_WEBHOOK_SECRET`.
   No es obligatorio: cada pago ya le dice a Mercado Pago a dónde avisar.

**Probar:** con el Access Token de prueba, pagá con una
[tarjeta de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards)
(titular `APRO` = aprobado, `OTHE` = rechazado). Para cobrar de verdad,
cambiá `MP_ACCESS_TOKEN` por el de producción.

### Avisos a los clientes (app instalada)

Estado del pedido, sellos, promociones y "te extrañamos":

1. SQL Editor → correr `supabase/migrations/0010_avisos_clientes.sql`.
2. `npx supabase functions deploy avisos --no-verify-jwt`. No lleva secretos: crea
   sus claves la primera vez que alguien activa los avisos. No borrar la tabla
   `saborsazon.interno`: con claves nuevas todos tendrían que volver a activarlos.

En iPhone solo llegan con la app agregada a la pantalla de inicio (iOS 16.4 o más).

### Panel del local

1. SQL Editor → correr `supabase/migrations/0011_panel_del_local.sql`.
2. Authentication → Users → Add user, con "Auto Confirm User" marcado. Después, en
   `saborsazon.perfiles`, poner su rol: `duena` o `recepcionista`.
3. En **Rellenos**, escribir cuánto hay de cada uno. Hasta que se cuenta, un relleno
   no se descuenta ni se agota solo. Lo que rinde el pollo, el queso y los porotos es
   una estimación: se corrige ahí mismo, tocando la flecha.

Al aceptar un pedido se descuenta lo que usa. Si no alcanza ni para un producto, el
relleno queda agotado y sus productos dejan de ofrecerse hasta contar de nuevo.
Recepción ve los pedidos en curso, el menú y los rellenos. Las ventas, las promociones,
los envíos y los datos para transferir son solo de la dueña.

### Transferencias

Supabase → SQL Editor → correr `supabase/migrations/0008_transferencia.sql`
(se puede correr antes de publicar: no cambia lo que ya funciona). Desde ahí,
el cliente toca "Ya transferí" y recepción confirma con "Llegó el pago".

### Envío por kilómetro (TomTom + OpenStreetMap, gratis)

El cliente escribe su dirección y el checkout muestra el costo del envío:
**base + precio por km** (distancia por calle desde el local, el camino más
corto, redondeado a $100). Más lejos que la distancia máxima no se hace
delivery. La tarifa, la distancia máxima y el switch para apagar el delivery
están en recepción → Ajustes → Envíos.

- La dirección se busca en **TomTom**, que conoce las calles y alturas de la
  zona (OpenStreetMap tiene muchas calles sin nombre alrededor del local). Si
  TomTom no responde o no la encuentra, se busca en OpenStreetMap (Nominatim
  y Photon).
- Si no se encuentra, o quedó mal ubicada, el cliente **marca su casa en un
  mapa** (Leaflet + OpenStreetMap) o usa "Estoy acá" (GPS del celular).
- La distancia la calcula TomTom; si falla, OSRM; si falla, línea recta × 1,3.
- Cada dirección se reusa 30 días sin volver a consultar.

1. Supabase → SQL Editor → correr `supabase/migrations/0005_envio_por_km.sql`
   (reemplaza las zonas; arranca con $1500 + $500/km hasta 6 km y con la
   ubicación del local ya cargada).
2. Crear una cuenta gratis en [developer.tomtom.com](https://developer.tomtom.com)
   (no pide tarjeta), copiar la API key y guardarla en Supabase:
   `npx supabase secrets set TOMTOM_API_KEY=<la key>`.
   Sin la key funciona igual, solo con OpenStreetMap.
3. Subir la función: `npx supabase functions deploy cotizar-envio --no-verify-jwt`

Si el local se muda, copiá las coordenadas nuevas (Google Maps: clic derecho
sobre el local) y:

```sql
update saborsazon.configuracion set local_lat = -34.4517, local_lng = -58.7778 where id = 1;
```

## Pedidos de PedidosYa

1. SQL Editor → correr `supabase/migrations/0013_pedidosya.sql` **antes** de publicar el panel (el tablero lo consulta).
2. En el panel, Tablero → PedidosYa → **Cargar informe**: se sube el `orderDetails.csv` que se descarga de PedidosYa.

Los pedidos se guardan una sola vez por número y descuentan los rellenos, salvo los que son anteriores al último conteo.

## Costos

SQL Editor → correr `supabase/migrations/0014_costos.sql` **antes** de publicar el panel. La sección Costos
es solo de la dueña. El costo de cada cosa es el de la última compra (o el último que se escribió), y lo que
no tiene costo figura como "Falta": nunca se toma como $0. Carne, pollo, porotos, queso y tequeños comparten
el stock de Rellenos.
