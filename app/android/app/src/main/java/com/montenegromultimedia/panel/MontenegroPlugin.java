package com.montenegromultimedia.panel;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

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
}
