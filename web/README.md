# Panel de Montenegro Multimedia (versión 2)

Contratos, cobros, agenda, notas de venta, rentas de equipo y costos de producción.
Está hecha con [Svelte 5](https://svelte.dev) y TypeScript, y se compila a **un solo
archivo**, `dist/index.html`, que funciona igual:

- publicado en GitHub Pages (como `index.html` en la raíz del repositorio),
- abierto desde el disco, y
- dentro de la app Android (ver `../app/LEEME.md`).

## Comandos

Requisitos: Node 22 o más nuevo.

```bash
npm ci            # instala dependencias (una vez)
npm run dev       # vista en vivo mientras se programa
npm run build     # genera dist/index.html y dist-estatus/estatus.html
npm run check     # revisión de tipos (svelte-check)
npm test          # pruebas de la lógica: dinero, fechas, cobros, sincronización
```

Para publicar la página: `npm run build` y copiar `dist/index.html` a `../index.html`
y `dist-estatus/estatus.html` a `../estatus/index.html` (la página que abre el QR).
La APK se compila con `../app/construir-apk.sh`, que también compila esta carpeta.

## Cómo está organizada

| Carpeta | Qué hay |
|---|---|
| `src/pantallas/` | Una pantalla por sección: Inicio, Contratos, Cobros, Calendario, Notas, Rentas, Costos y Ajustes |
| `src/impresion/` | El contrato y la nota de 10x15 tal como se imprimen o se guardan en PDF |
| `src/lib/dominio/` | Reglas del negocio sin pantalla: dinero, fechas, contratos, cobros, notas, plantillas |
| `src/lib/datos/` | Guardado en el dispositivo, nube (Firebase) y la mezcla de cambios entre dispositivos |
| `src/lib/app/` | Puente con la app Android: imprimir, guardar archivos, avisos, botón atrás |
| `src/estilos/` | Tokens de diseño (colores, tipografía, espacios) y estilos base |
| `src/estatus/` | La página pública que ve el cliente al escanear el QR (`estatus.html`) |

## Datos y compatibilidad

Los datos se guardan en el mismo lugar y con la misma forma que la versión anterior
(`localStorage` `montenegro_multimedia_v5` y Firebase en `montenegro_suite`), así que
la versión 1 y la 2 pueden abrir los mismos datos. Cada registro lleva un `_mod`
(fecha de su último cambio) para que dos dispositivos puedan editar a la vez sin
borrarse el trabajo: la nube se mezcla registro por registro.

Los textos de fábrica (plantillas de contrato, paquetes, productos y costos) y los
logos se sacaron de la versión anterior con `scripts/extraer-de-version-anterior.mjs`;
el logo se recortó después a su tamaño.

## Cuentas, colaboradores y portal del cliente (2.2)

- **Cuentas.** En Ajustes > Cuentas el dueño activa su cuenta (correo y contraseña de
  Firebase Authentication) y la app genera las reglas de seguridad con su `uid` ya puesto
  (`src/lib/datos/reglas.ts`). Con las reglas puestas, solo con sesión se leen los datos.
- **Colaboradores.** Cada colaborador entra con su cuenta y tiene sus propios precios,
  paquetes, contratos y notas en `equipo/datos/<uid>`. El dueño los da de alta, les cambia
  la contraseña o los desactiva.
- **Calendario compartido.** Cada cuenta publica solo qué días tiene ocupados
  (`equipo/agenda/<uid>`, sin nombres de clientes). Si el colaborador quiere un día donde el
  dueño tiene evento, pide autorización (`equipo/solicitudes`) y el contrato se queda
  «en espera» (no se imprime) hasta que el dueño lo autoriza.
- **Portal del cliente.** Contratos y notas llevan un QR con un código de 10 caracteres.
  La app publica en `estatus/<código>` un resumen sin teléfono ni apellidos (paso del
  trabajo, pagos si se permite, lo que incluye) y `estatus.html?c=<código>` lo muestra.
  Las reglas dejan leer un código pero no listar todos.

## Reglas de Firebase más estrictas (2.5)

`lib/datos/reglas.ts` arma las reglas con el uid del administrador (se copian desde
Ajustes > Cuentas > Protección de tu base). Desde la 2.5, además de quién lee y escribe:
la raíz queda cerrada de forma explícita; cada lugar compartido (`equipo/publico`,
`miembros`, `agenda`, `solicitudes`, `estatus`) solo acepta los campos que usa la app, con
textos de largo máximo; y un QR solo se lee con un código de 10 a 40 letras y números.
Lo único que se lee sin cuenta es `equipo/publico` (apiKey y nombre, para la pantalla de
entrada) y `estatus/<código>` (la página del cliente). Si la base está abierta, Inicio lo
avisa (`lib/datos/seguridad.svelte.ts`). Las reglas se probaron en el emulador de Firebase:
el recorrido completo de cuentas y 47 intentos de acceso indebido.

## Cobros por separado (2.3)

Los saldos se llevan en tres cuentas que nunca se suman entre sí: **Eventos** (contratos),
**Personas** (deudas que se anotan a mano: rentas, ediciones, impresiones, préstamos) y
**Notas**. Cobros tiene una pestaña para cada una, con su total; en Personas las deudas se
juntan por persona. En Inicio, "Eventos te deben" y "Personas te deben" son tarjetas
distintas, y "Cobrado en el mes" cuenta solo pagos de eventos y notas (lo que pagan las
personas se ve en su tarjeta). Las funciones están en `lib/dominio/cobros.ts`
(`cobrosPorGrupo`, `deudasPorPersona`) y `lib/dominio/finanzas.ts`.

## Recargos desde que el material está listo (2.4)

Los recargos del 10% por no liquidar (uno cada 30 días) ya no cuentan desde el evento:
empiezan el día en que se marca el material como **Listo para entregar**. Ese día se
guarda en el contrato (`fechaListo`) y se puede corregir en "Listo desde". Mientras el
material está por iniciar, en edición o en selección no corre ningún recargo; si se
regresa a una de esas etapas, el día se borra. Los contratos que ya estaban listos sin
día guardado cuentan desde el evento, como antes. Los recargos fijados a mano se
respetan, y con "Contarlos solos" se vuelve al cálculo automático
(`lib/dominio/contratos.ts`: `estadoDeuda`, `aplicarEtapa`).

## Un color por tipo de cosa

Cada tipo de cosa tiene su color en toda la app (menú, encabezados, etiquetas y tarjetas):
contratos turquesa, cobros y deudas rosa, pagos verde, sesiones y calendario violeta,
notas naranja, rentas azul, costos ámbar y ajustes gris. Los colores están en
`src/estilos/tokens.css` y el mapa de tipo a color en `src/lib/ui/tonos.ts`. Una clase
`.tono-*` cambia el color de todo lo que hay dentro (botón principal, filtros, etiquetas).

## Colores y PDF

Los colores de `src/estilos/tokens.css` van en hex (sRGB): el generador de PDF
(html2canvas) no entiende `oklch()` ni `lab()` y deja la hoja en blanco. Si agregas
colores nuevos a los documentos impresos, úsalos también en hex.

## Seguridad (2.6)

Revisión de riesgos y lo que se cerró:

- **Sin dirección de la base a la vista.** La pantalla de entrada ya no tiene «Otra base de datos» y Ajustes > Nube no muestra la URL cuando hay sesión. La página de estatus siempre lee la base del negocio: un enlace con `&b=otra-base` ya no sirve para mostrar datos falsos con tu logo.
- **Contraseñas nuevas más fuertes:** 8 o más, con letras y números, sin las más usadas ni el propio correo (`problemaContrasena` en `cuenta.ts`). Las que ya existen siguen sirviendo.
- **Sesión que se cierra sola** si cambias la contraseña o desactivas/borras la cuenta (el token ya no se renueva y la app vuelve a la entrada). Para sacar a alguien de todos sus dispositivos: cambia su contraseña o desactívalo.
- **Reglas:** una cuenta ajena creada con la apiKey pública ya no puede leer ni el uid del administrador (`equipo/admin` solo lo leen el admin y los colaboradores activos). Probado en el emulador: 53 intentos de abuso.
- **Política de seguridad (CSP)** en el panel y en la página de estatus (`vite.seguridad.ts`): solo corren los scripts propios (por huella sha256), la página solo puede hablar con Firebase, el acceso de Google y Google Docs, y no acepta plugins ni `<base>`. Si alguien lograra meter código, el navegador no lo ejecuta ni deja mandar los datos a otro servidor. En la APK se quita (Capacitor mete su propio código y ahí solo corren los archivos de la app).
- **No se abre dentro de un marco** de otra página (contra engaños de «toca aquí»).
- **Generador de PDF propio:** `vite.pdf.config.ts` arma `vendor/html2pdf.bundle.min.js` desde el código de html2pdf 0.14 con jsPDF 4.2.1, DOMPurify 3.5.2 y html2canvas 1.4.1 (el archivo armado del paquete traía versiones con fallas conocidas; `npm audit` queda en 0). Se publica junto a la página; ya no se usa cdnjs. Si la página se abre desde un archivo suelto, baja la copia de GitHub Pages con huella SRI.
- **APK:** sin respaldo automático de Android (`allowBackup=false` y `sin_respaldo.xml`), para que la sesión no se copie a otro teléfono.

Para publicar: además de `index.html` y `estatus/index.html`, sube `dist/vendor/html2pdf.bundle.min.js` como `vendor/html2pdf.bundle.min.js` en la raíz de `main`.

Pruebas: `seguridad.test.ts` (contraseñas, CSP, reglas) y, de punta a punta, ataques a la página compilada (script inyectado, `onerror`, envío de datos a otro servidor, marco, base falsa en el estatus, contraseñas débiles, copia del PDF alterada).

## Contratos sin sorpresas (2.7)

- **El anticipo empieza en $0.** Ya no se rellena con la mitad del total (así se colaba un anticipo que nunca se dio). Hay un botón «Dejó la mitad: $X» para ponerlo con un toque.
- **Al editar** se ve y se cambia el anticipo (`anticipoDe` / `fijarAnticipo` en `contratos.ts`): es el primer pago si su nota dice «anticipo». Con 0 se quita. Los demás pagos no se tocan, y no deja que el anticipo más esos pagos pase del total.
- **No se guarda sin querer:** el formulario ya no tiene botón «submit», así que Enter o «Ir» del teclado no guardan.
- **No se sale sin querer:** el editor se «protege» (`Protector` en `ruta.svelte.ts`). Irse con la flecha, el menú, Cancelar, el botón atrás del teléfono o cerrando la pestaña pregunta «¿Salir sin guardar?» (Seguir editando / Guardar / Salir sin guardar, en `SalirSinGuardar.svelte`). La ventana «Contrato anterior» pregunta lo mismo (`puedeCerrar` en `Dialogo.svelte`).
- **Borrador en el dispositivo** (`borrador.ts`): si la app se cierra a medio contrato, al volver a abrirlo ofrece «Seguir con ese». No sube a la nube ni cuenta como contrato.
- Un «nuevo» contrato del mismo cliente y fecha que uno existente se junta con él (como antes) sin borrarle los pagos.

## La app se actualiza sola (2.7)

La página y la APK revisan `actualizacion.json` en la raíz de GitHub Pages al abrir, cada 6 horas y al volver a la app (`lib/app/actualizacion.svelte.ts`). Si hay versión nueva sale un aviso arriba:

- **APK:** «Actualizar» descarga `descargas/Montenegro-vX.apk` dentro de la app (`MontenegroPlugin.java`: `descargarActualizacion`, `estadoActualizacion`, `instalarActualizacion`), revisa su huella SHA-256, que sea esta app, que sea más nueva y que tenga la misma firma, y abre la pantalla de Android «¿Actualizar esta app?». La primera vez Android pide activar «Permitir de esta fuente» para Montenegro. Los datos se quedan. Android no acepta una APK con otra firma, así que aunque alguien cambiara el archivo publicado no podría instalar otra app encima.
- **Página:** «Cargar la versión nueva» recarga.
- «Después» lo esconde un día. En Ajustes › Acerca está «Buscar actualización».

Para publicar una versión:

1. Sube la versión en `web/package.json` y escribe lo nuevo en `app/novedades.json`.
2. `FIRMA_PROPS=/ruta/firma.properties ./construir-apk.sh` (en `app/`).
3. `node app/scripts/publicar-actualizacion.mjs`: copia la APK a `descargas/` (borra la anterior) y escribe `actualizacion.json`.
4. Copia `index.html`, `estatus/index.html` y `vendor/`, y publica todo en `main`. En cuanto GitHub Pages lo sirve, las apps instaladas ven el aviso.

La 2.7.0 se instala a mano una sola vez (encima de la 2.6, sin desinstalar); de ahí en adelante llegan por el aviso.
