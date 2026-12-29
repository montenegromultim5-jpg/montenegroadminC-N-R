// Reglas de seguridad de Firebase Realtime Database para el panel con cuentas.
// Las genera la app con el identificador (uid) del administrador ya escrito, para pegarlas en la consola.
//
//   (todo lo demás)           cerrado: nadie lee ni escribe
//   montenegro_suite/         datos del administrador (mismo lugar de siempre)   solo el administrador
//   equipo/admin              uid del administrador                              lo leen las cuentas, lo escribe el admin
//   equipo/publico            apiKey y nombre del negocio (no son secretos)      lo lee cualquiera (pantalla de entrada)
//   equipo/miembros/<uid>     nombre, correo y si está activo                    el admin; cada quien lee el suyo
//   equipo/datos/<uid>/       datos de cada colaborador                          solo ese colaborador (y el admin lee)
//   equipo/agenda/<uid>       días ocupados de cada quien                        lo leen todos; cada quien escribe el suyo
//   equipo/solicitudes/<uid>  pedidos de autorización de un colaborador          él los crea pendientes; el admin responde
//   estatus/<código>          lo que ve el cliente al escanear el QR             se lee sabiendo el código; no se pueden listar
//
// (2.5) Además de quién puede leer y escribir, cada lugar compartido revisa la forma de lo que se guarda:
// solo los campos que usa la app, textos con largo máximo y códigos de QR con el formato correcto.
// Así nadie puede usar tu base para guardar otras cosas, ni leer un QR adivinando códigos cortos.

type Regla = string | boolean | { [clave: string]: Regla };

const texto = (max: number): Regla => ({ ".validate": `newData.isString() && newData.val().length <= ${max}` });
const numero: Regla = { ".validate": "newData.isNumber()" };
const logico: Regla = { ".validate": "newData.isBoolean()" };
const fecha: Regla = { ".validate": "newData.isString() && (newData.val() === '' || newData.val().matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/))" };
const nadaMas: Regla = { ".validate": false };
/** Códigos del QR: 10 a 40 letras y números (la app los hace de 10). */
const CODIGO = "$codigo.matches(/^[A-Za-z0-9]{10,40}$/)";

export function reglasFirebase(adminUid: string): string {
  const A = `auth.uid === '${adminUid.replace(/[^A-Za-z0-9_-]/g, "")}'`;
  const activo = (uid: string) => `root.child('equipo/miembros/' + ${uid} + '/activo').val() === true`;
  const reglas: Regla = {
    rules: {
      ".read": false,
      ".write": false,
      montenegro_suite: {
        ".read": `auth != null && ${A}`,
        ".write": `auth != null && ${A}`,
      },
      equipo: {
        admin: {
          // solo el propio administrador y los colaboradores activos (una cuenta ajena no ve ni eso)
          ".read": `auth != null && (data.val() === auth.uid || ${activo("auth.uid")})`,
          ".write": `auth != null && ${A}`,
          ".validate": "newData.isString() && newData.val().length <= 128",
        },
        publico: {
          ".read": true,
          ".write": `auth != null && ${A}`,
          ".validate": "newData.hasChildren(['apiKey'])",
          apiKey: { ".validate": "newData.isString() && newData.val().matches(/^AIza[0-9A-Za-z_-]{20,80}$/)" },
          nombre: texto(80),
          negocio: texto(120),
          v: numero,
          $otro: nadaMas,
        },
        miembros: {
          ".read": `auth != null && ${A}`,
          ".write": `auth != null && ${A}`,
          $uid: {
            ".read": "auth != null && auth.uid === $uid",
            ".validate": "$uid.length <= 128 && newData.hasChildren(['nombre', 'correo', 'activo'])",
            nombre: texto(80),
            correo: texto(200),
            telefono: texto(30),
            activo: logico,
            creado: numero,
            $otro: nadaMas,
          },
        },
        datos: {
          $uid: {
            ".read": `auth != null && (${A} || (auth.uid === $uid && ${activo("$uid")}))`,
            ".write": `auth != null && auth.uid === $uid && ${activo("$uid")}`,
          },
        },
        agenda: {
          ".read": `auth != null && (${A} || ${activo("auth.uid")})`,
          $uid: {
            ".write": `auth != null && auth.uid === $uid && (${A} || ${activo("$uid")})`,
            ".validate": "newData.hasChildren(['nombre', 'rol'])",
            nombre: texto(80),
            rol: { ".validate": "newData.val() === 'admin' || newData.val() === 'colaborador'" },
            dias: {
              $fecha: {
                ".validate": "$fecha.matches(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)",
                e: numero,
                s: numero,
                $otro: nadaMas,
              },
            },
            $otro: nadaMas,
          },
        },
        solicitudes: {
          // el admin lee todas de una vez (las reglas de lectura no suben: sin esto no vería ninguna)
          ".read": `auth != null && ${A}`,
          $uid: {
            ".read": `auth != null && auth.uid === $uid`,
            $id: {
              ".write": `auth != null && (${A} || (auth.uid === $uid && ${activo("$uid")} && (!newData.exists() || (newData.child('estado').val() === 'pendiente' && (!data.exists() || data.child('estado').val() === 'pendiente')))))`,
              ".validate": "$id.length <= 64 && newData.hasChildren(['fecha', 'estado'])",
              nombre: texto(80),
              fecha,
              motivo: texto(200),
              estado: { ".validate": "newData.val() === 'pendiente' || newData.val() === 'aprobada' || newData.val() === 'rechazada'" },
              creada: numero,
              respondida: numero,
              respuesta: texto(200),
              $otro: nadaMas,
            },
          },
        },
        $otro: nadaMas,
      },
      estatus: {
        $codigo: {
          ".read": CODIGO,
          ".write": `auth != null && ${CODIGO} && (${A} || (${activo("auth.uid")} && (!data.exists() || data.child('de').val() === auth.uid) && (!newData.exists() || newData.child('de').val() === auth.uid)))`,
          ".validate": "newData.hasChildren(['v', 'tipo', 'paso'])",
          v: numero,
          de: texto(128),
          tipo: { ".validate": "newData.val() === 'contrato' || newData.val() === 'nota'" },
          negocio: texto(120),
          tel: texto(30),
          cliente: texto(80),
          titulo: texto(300),
          folio: texto(40),
          fecha,
          sesion: fecha,
          horaSesion: texto(10),
          entregado: fecha,
          paso: numero,
          act: numero,
          pasos: { ".validate": "newData.hasChildren()" },
          incluye: { ".validate": "newData.hasChildren()" },
          productos: { ".validate": "newData.hasChildren()" },
          dinero: { ".validate": "newData.hasChildren()" },
          $otro: nadaMas,
        },
      },
    },
  };
  return JSON.stringify(reglas, null, 2);
}
