package com.montenegromultimedia.panel;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Funciones del teléfono que la página necesita y que un WebView no trae por sí solo.
 * Desde la página se usan así: Capacitor.Plugins.Montenegro.print(), .saveFile({...}), etc.
 */
@CapacitorPlugin(
    name = "Montenegro",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class MontenegroPlugin extends Plugin {

    private static final String CANAL_AVISOS = "avisos_eventos";
    private int siguienteIdAviso = 1000;

    // ---------- Imprimir (contratos, notas 10x15) ----------
    @PluginMethod
    public void print(PluginCall call) {
        final String titulo = call.getString("title", "Montenegro Multimedia");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter adaptador = webView.createPrintDocumentAdapter(titulo);
                pm.print(titulo, adaptador, new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo abrir la impresión: " + e.getMessage());
            }
        });
    }

    // ---------- Guardar archivo en Descargas y ofrecer compartir ----------
    @PluginMethod
    public void saveFile(PluginCall call) {
        String nombre = limpiarNombre(call.getString("filename", "archivo"));
        String datos = call.getString("data", "");
        String tipo = call.getString("mime", "application/octet-stream");
        boolean compartir = Boolean.TRUE.equals(call.getBoolean("share", true));
        try {
            byte[] bytes = Base64.decode(datos, Base64.DEFAULT);
            String guardadoEn = guardarEnDescargas(nombre, tipo, bytes);

            // Copia temporal para el menú "Compartir" (WhatsApp, Drive, correo...)
            File carpeta = new File(getContext().getCacheDir(), "compartir");
            if (!carpeta.exists()) carpeta.mkdirs();
            File temporal = new File(carpeta, nombre);
            try (FileOutputStream fos = new FileOutputStream(temporal)) {
                fos.write(bytes);
            }

            final String aviso = guardadoEn != null ? "Guardado en " + guardadoEn : "Archivo listo";
            getActivity().runOnUiThread(() -> Toast.makeText(getContext(), aviso, Toast.LENGTH_LONG).show());

            if (compartir) {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", temporal);
                Intent enviar = new Intent(Intent.ACTION_SEND);
                enviar.setType(tipo);
                enviar.putExtra(Intent.EXTRA_STREAM, uri);
                enviar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent selector = Intent.createChooser(enviar, "Compartir " + nombre);
                selector.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(selector);
            }

            JSObject res = new JSObject();
            res.put("savedTo", guardadoEn);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo guardar el archivo: " + e.getMessage());
        }
    }

    private String guardarEnDescargas(String nombre, String tipo, byte[] bytes) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues valores = new ContentValues();
                valores.put(MediaStore.Downloads.DISPLAY_NAME, nombre);
                valores.put(MediaStore.Downloads.MIME_TYPE, tipo);
                valores.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Montenegro");
                Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
                if (uri == null) return null;
                try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
                    if (os == null) return null;
                    os.write(bytes);
                }
                return "Descargas/Montenegro";
            } else {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return null;
                File f = new File(dir, nombre);
                try (FileOutputStream fos = new FileOutputStream(f)) {
                    fos.write(bytes);
                }
                return f.getAbsolutePath();
            }
        } catch (Exception e) {
            return null;
        }
    }

    private String limpiarNombre(String n) {
        String limpio = n == null ? "" : n.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return limpio.isEmpty() ? "archivo" : limpio;
    }

    // ---------- Abrir WhatsApp, Maps, Google Calendar, etc. ----------
    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url", "");
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No hay una app para abrir este enlace.");
        }
    }

    // ---------- Avisos (notificaciones) ----------
    @PluginMethod
    public void checkNotifications(PluginCall call) {
        call.resolve(estadoAvisos());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "despuesDePermiso");
        } else {
            call.resolve(estadoAvisos());
        }
    }

    @PermissionCallback
    private void despuesDePermiso(PluginCall call) {
        call.resolve(estadoAvisos());
    }

    private JSObject estadoAvisos() {
        boolean activos = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            activos = false;
        }
        JSObject res = new JSObject();
        res.put("permission", activos ? "granted" : "default");
        return res;
    }

    @PluginMethod
    public void notify(PluginCall call) {
        String titulo = call.getString("title", "Montenegro Multimedia");
        String cuerpo = call.getString("body", "");
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CANAL_AVISOS) == null) {
                NotificationChannel canal = new NotificationChannel(CANAL_AVISOS, "Avisos de eventos", NotificationManager.IMPORTANCE_HIGH);
                canal.setDescription("Recordatorios de eventos, entregas y cobros");
                nm.createNotificationChannel(canal);
            }
        }
        Intent abrir = new Intent(ctx, MainActivity.class);
        abrir.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CANAL_AVISOS)
            .setSmallIcon(R.drawable.ic_stat_montenegro)
            .setColor(Color.parseColor("#00B4D8"))
            .setContentTitle(titulo)
            .setContentText(cuerpo)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(cuerpo))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);
        try {
            NotificationManagerCompat.from(ctx).notify(siguienteIdAviso++, b.build());
            call.resolve();
        } catch (SecurityException e) {
            call.reject("Los avisos no están permitidos.");
        }
    }

    // ---------- Color de las barras del teléfono según el estilo elegido ----------
    @PluginMethod
    public void setBarColor(PluginCall call) {
        String color = call.getString("color", "#1c1814");
        getActivity().runOnUiThread(() -> {
            try {
                int c = Color.parseColor(color);
                Window w = getActivity().getWindow();
                View decor = w.getDecorView();
                decor.setBackgroundColor(c);
                boolean fondoClaro = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 150;
                WindowInsetsControllerCompat ctl = new WindowInsetsControllerCompat(w, decor);
                ctl.setAppearanceLightStatusBars(fondoClaro);
                ctl.setAppearanceLightNavigationBars(fondoClaro);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    // ---------- Actualizar la app desde la misma app (sin desinstalar) ----------
    // La página revisa actualizacion.json en GitHub Pages; si hay versión nueva, aquí se descarga la APK,
    // se comprueba (huella SHA-256, que sea esta app, que sea más nueva y que tenga la MISMA firma) y se abre
    // la pantalla de Android «¿Actualizar esta app?». Android tampoco acepta una APK con otra firma.
    private static final String PREFIJO_ACTUALIZACION = "https://montenegromultim5-jpg.github.io/montenegroadminC-N-R/descargas/";
    private static final long MAXIMO_APK = 150L * 1024 * 1024;
    private volatile String estadoDescarga = "nada"; // nada | descargando | listo | error
    private volatile long bajados = 0;
    private volatile long totalDescarga = 0;
    private volatile String errorDescarga = "";
    private volatile long codigoDescargado = 0;
    private volatile String versionDescargada = "";

    @PluginMethod
    public void infoApp(PluginCall call) {
        try {
            PackageInfo pi = paqueteInstalado(0);
            JSObject r = new JSObject();
            r.put("versionCode", PackageInfoCompat.getLongVersionCode(pi));
            r.put("versionName", pi.versionName);
            r.put("puedeInstalar", puedeInstalar());
            call.resolve(r);
        } catch (Exception e) {
            call.reject("No se pudo leer la versión de la app.");
        }
    }

    @PluginMethod
    public void estadoActualizacion(PluginCall call) {
        if ("nada".equals(estadoDescarga)) revisarDescargaPrevia();
        call.resolve(estadoJS());
    }

    @PluginMethod
    public void descargarActualizacion(PluginCall call) {
        final String url = call.getString("url", "");
        final String sha = call.getString("sha256", "").toLowerCase(Locale.ROOT);
        final String version = call.getString("version", "");
        if (!url.startsWith(PREFIJO_ACTUALIZACION) || !url.endsWith(".apk") || url.contains("..") || url.contains("?") || url.contains("#")
            || !sha.matches("[0-9a-f]{64}")) {
            call.reject("La dirección de la actualización no es válida.");
            return;
        }
        synchronized (this) {
            if ("descargando".equals(estadoDescarga)) {
                call.resolve(estadoJS());
                return;
            }
            estadoDescarga = "descargando";
            bajados = 0;
            totalDescarga = 0;
            errorDescarga = "";
        }
        new Thread(() -> descargar(url, sha, version), "montenegro-actualizacion").start();
        call.resolve(estadoJS());
    }

    @PluginMethod
    public void instalarActualizacion(PluginCall call) {
        if (!"listo".equals(estadoDescarga)) revisarDescargaPrevia();
        if (!"listo".equals(estadoDescarga)) {
            call.reject("Primero hay que descargar la actualización.", "SIN_DESCARGA");
            return;
        }
        if (!puedeInstalar()) {
            // Android pide, una sola vez, permitir que Montenegro instale su propia actualización
            Intent permiso = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            startActivityForResult(call, permiso, "despuesDePermisoInstalar");
            return;
        }
        abrirInstalador(call);
    }

    @ActivityCallback
    private void despuesDePermisoInstalar(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        if (!puedeInstalar()) {
            call.reject("Sin el permiso «Permitir de esta fuente» Android no deja actualizar.", "SIN_PERMISO");
            return;
        }
        abrirInstalador(call);
    }

    private void abrirInstalador(PluginCall call) {
        try {
            File apk = archivoActualizacion();
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent instalar = new Intent(Intent.ACTION_VIEW);
            instalar.setDataAndType(uri, "application/vnd.android.package-archive");
            instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(instalar);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo abrir el instalador de Android: " + e.getMessage());
        }
    }

    private boolean puedeInstalar() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private PackageInfo paqueteInstalado(int banderas) throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), banderas);
    }

    private File archivoActualizacion() {
        File dir = new File(getContext().getCacheDir(), "actualizacion");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "Montenegro-actualizacion.apk");
    }

    private JSObject estadoJS() {
        JSObject r = new JSObject();
        r.put("estado", estadoDescarga);
        r.put("bajados", bajados);
        r.put("total", totalDescarga);
        r.put("error", errorDescarga);
        r.put("versionCode", codigoDescargado);
        r.put("version", versionDescargada);
        r.put("puedeInstalar", puedeInstalar());
        return r;
    }

    private void descargar(String url, String shaEsperado, String version) {
        File destino = archivoActualizacion();
        File parcial = new File(destino.getParentFile(), "descarga.parcial");
        destino.delete();
        parcial.delete();
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(url).openConnection();
            con.setConnectTimeout(20000);
            con.setReadTimeout(30000);
            con.setUseCaches(false);
            con.setInstanceFollowRedirects(false);
            int codigo = con.getResponseCode();
            if (codigo != 200) throw new Exception("el servidor respondió " + codigo);
            long total = con.getContentLengthLong();
            if (total > MAXIMO_APK) throw new Exception("el archivo es demasiado grande");
            totalDescarga = Math.max(0, total);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(parcial)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                long suma = 0;
                while ((n = in.read(buf)) > 0) {
                    suma += n;
                    if (suma > MAXIMO_APK) throw new Exception("el archivo es demasiado grande");
                    md.update(buf, 0, n);
                    out.write(buf, 0, n);
                    bajados = suma;
                }
            }
            if (!shaEsperado.equals(hex(md.digest()))) throw new Exception("la descarga llegó incompleta o cambiada");
            long nuevo = revisarApk(parcial);
            if (!parcial.renameTo(destino)) throw new Exception("no se pudo guardar la descarga");
            codigoDescargado = nuevo;
            versionDescargada = version;
            estadoDescarga = "listo";
        } catch (Exception e) {
            parcial.delete();
            destino.delete();
            errorDescarga = e.getMessage() == null ? "error desconocido" : e.getMessage();
            estadoDescarga = "error";
        } finally {
            if (con != null) con.disconnect();
        }
    }

    /** Revisa que la APK sea de esta app, más nueva y con la misma firma. Devuelve su versionCode. */
    @SuppressWarnings("deprecation")
    private long revisarApk(File apk) throws Exception {
        PackageManager pm = getContext().getPackageManager();
        int banderas = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo nuevo = pm.getPackageArchiveInfo(apk.getAbsolutePath(), banderas);
        if (nuevo == null) throw new Exception("el archivo no es una app válida");
        if (!getContext().getPackageName().equals(nuevo.packageName)) throw new Exception("el archivo es de otra app");
        PackageInfo actual = paqueteInstalado(banderas);
        long codigoNuevo = PackageInfoCompat.getLongVersionCode(nuevo);
        if (codigoNuevo <= PackageInfoCompat.getLongVersionCode(actual)) throw new Exception("ya tienes esta versión o una más nueva");
        Set<String> firmasNuevas = huellas(nuevo);
        // Si Android no deja leer la firma del archivo, la revisa él mismo al instalar (y rechaza una distinta)
        if (!firmasNuevas.isEmpty() && !firmasNuevas.equals(huellas(actual))) throw new Exception("la actualización no tiene la firma de Montenegro");
        return codigoNuevo;
    }

    @SuppressWarnings("deprecation")
    private Set<String> huellas(PackageInfo pi) throws Exception {
        Signature[] firmas = null;
        if (Build.VERSION.SDK_INT >= 28) {
            if (pi.signingInfo != null) firmas = pi.signingInfo.hasMultipleSigners() ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory();
        } else {
            firmas = pi.signatures;
        }
        Set<String> r = new HashSet<>();
        if (firmas == null) return r;
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        for (Signature f : firmas) r.add(hex(md.digest(f.toByteArray())));
        return r;
    }

    /** Si la app se cerró o reinició (p. ej., al dar el permiso), la descarga ya revisada sigue lista. */
    private void revisarDescargaPrevia() {
        File apk = archivoActualizacion();
        if (!apk.exists()) return;
        try {
            codigoDescargado = revisarApk(apk);
            PackageInfo nuevo = getContext().getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            versionDescargada = nuevo != null && nuevo.versionName != null ? nuevo.versionName : "";
            estadoDescarga = "listo";
        } catch (Exception e) {
            apk.delete(); // ya se instaló (o no sirve): se borra
        }
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x));
        return sb.toString();
    }
}
