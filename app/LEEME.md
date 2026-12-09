# App Android de Montenegro Multimedia

La app es **la misma página** que se publica en GitHub Pages, metida dentro de una
APK con [Capacitor](https://capacitorjs.com). La página se programa en `../web`
(Svelte) y se compila a un solo archivo, `web/dist/index.html`. Cada vez que cambia
la página se vuelve a compilar la APK; no hay que mantener dos versiones.

## Qué hace distinto la app

La página detecta que está dentro de la app (`ES_APP` en `web/src/lib/app/puente.ts`)
y conecta estas funciones con el teléfono mediante el plugin `MontenegroPlugin.java`:

| En el navegador            | En la app                                                   |
|----------------------------|-------------------------------------------------------------|
| Imprimir                   | Servicio de impresión de Android (o "Guardar como PDF")     |
| Descargar PDF / respaldo   | Se guarda en **Descargas/Montenegro** y abre "Compartir"    |
| Abrir WhatsApp / Maps      | Se abre la app correspondiente                              |
| Avisos de eventos          | Notificaciones de Android                                   |
| Botón "atrás"              | Cierra ventanas → regresa a Inicio → minimiza la app        |
| Color de la barra          | Las barras del teléfono toman el color de fondo de la app   |

La librería de PDF (html2pdf) va dentro de la APK para que funcione sin internet.

## Compilar

Requisitos: Node 22+, Java 21 y el SDK de Android en `/opt/android-sdk`
(el entorno de Claude Code "montenegroadminC-N-R" los instala solo).

```bash
cd app
FIRMA_PROPS=/ruta/a/firma.properties ./construir-apk.sh
```

El script compila primero la página (`web`), la copia a `www/` con la librería de
PDF y luego arma la APK. Queda en `app/salida/Montenegro-vX.Y.Z-AAAA-MM-DD.apk`,
con la versión de `web/package.json`.

## La llave de firma (¡importante!)

Android solo deja instalar una APK nueva **encima** de la anterior (sin perder los
datos) si las dos están firmadas con **la misma llave**. Por eso:

- La llave (`montenegro-firma.jks` + `firma.properties`) **no se sube** a este
  repositorio porque es público. Guárdala en un lugar seguro (Drive, correo).
- Para compilar en otra sesión, entrega esos dos archivos y ajusta la ruta de
  `storeFile` dentro de `firma.properties`.
- Si la llave se pierde, habrá que desinstalar la app una vez e instalar la nueva
  (los datos se recuperan de Firebase o de un respaldo).

## Ícono

`recursos/logo.jpg` es el logo original. Para regenerar íconos y pantalla de inicio:

```bash
python3 scripts/generar-iconos.py recursos/logo.jpg
```
