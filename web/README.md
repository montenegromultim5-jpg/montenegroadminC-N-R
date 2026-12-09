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
npm run build     # genera dist/index.html
npm run check     # revisión de tipos (svelte-check)
npm test          # pruebas de la lógica: dinero, fechas, cobros, sincronización
```

Para publicar la página: `npm run build` y copiar `dist/index.html` a `../index.html`.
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

## Datos y compatibilidad

Los datos se guardan en el mismo lugar y con la misma forma que la versión anterior
(`localStorage` `montenegro_multimedia_v5` y Firebase en `montenegro_suite`), así que
la versión 1 y la 2 pueden abrir los mismos datos. Cada registro lleva un `_mod`
(fecha de su último cambio) para que dos dispositivos puedan editar a la vez sin
borrarse el trabajo: la nube se mezcla registro por registro.

Los textos de fábrica (plantillas de contrato, paquetes, productos y costos) y los
logos se sacaron de la versión anterior con `scripts/extraer-de-version-anterior.mjs`;
el logo se recortó después a su tamaño.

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
