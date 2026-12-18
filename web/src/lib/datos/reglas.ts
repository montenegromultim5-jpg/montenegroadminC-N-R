// Reglas de seguridad de Firebase Realtime Database para el panel con cuentas.
// Las genera la app con el identificador (uid) del administrador ya escrito, para pegarlas en la consola.
//
//   montenegro_suite/         datos del administrador (mismo lugar de siempre)   solo el administrador
//   equipo/admin              uid del administrador                              lo leen las cuentas, lo escribe el admin
//   equipo/publico            apiKey y nombre del negocio (no son secretos)      lo lee cualquiera (pantalla de entrada)
//   equipo/miembros/<uid>     nombre, correo y si está activo                    el admin; cada quien lee el suyo
//   equipo/datos/<uid>/       datos de cada colaborador                          solo ese colaborador (y el admin lee)
//   equipo/agenda/<uid>       días ocupados de cada quien                        lo leen todos; cada quien escribe el suyo
//   equipo/solicitudes/<uid>  pedidos de autorización de un colaborador          él los crea pendientes; el admin responde
//   estatus/<código>          lo que ve el cliente al escanear el QR             se lee sabiendo el código; no se pueden listar

export function reglasFirebase(adminUid: string): string {
  const A = `auth.uid === '${adminUid.replace(/[^A-Za-z0-9_-]/g, "")}'`;
  const activo = (uid: string) => `root.child('equipo/miembros/' + ${uid} + '/activo').val() === true`;
  const reglas = {
    rules: {
      montenegro_suite: {
        ".read": `auth != null && ${A}`,
        ".write": `auth != null && ${A}`,
      },
      equipo: {
        admin: {
          ".read": "auth != null",
          ".write": `auth != null && ${A}`,
        },
        publico: {
          ".read": true,
          ".write": `auth != null && ${A}`,
        },
        miembros: {
          ".read": `auth != null && ${A}`,
          ".write": `auth != null && ${A}`,
          $uid: {
            ".read": "auth != null && auth.uid === $uid",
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
          },
        },
        solicitudes: {
          // el admin lee todas de una vez (las reglas de lectura no suben: sin esto no vería ninguna)
          ".read": `auth != null && ${A}`,
          $uid: {
            ".read": `auth != null && auth.uid === $uid`,
            $id: {
              ".write": `auth != null && (${A} || (auth.uid === $uid && ${activo("$uid")} && (!newData.exists() || (newData.child('estado').val() === 'pendiente' && (!data.exists() || data.child('estado').val() === 'pendiente')))))`,
            },
          },
        },
      },
      estatus: {
        $codigo: {
          ".read": true,
          ".write": `auth != null && (${A} || (${activo("auth.uid")} && (!data.exists() || data.child('de').val() === auth.uid) && (!newData.exists() || newData.child('de').val() === auth.uid)))`,
        },
      },
    },
  };
  return JSON.stringify(reglas, null, 2);
}
