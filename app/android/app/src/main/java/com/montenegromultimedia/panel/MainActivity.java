package com.montenegromultimedia.panel;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Puente propio: imprimir, guardar/compartir archivos, abrir enlaces y avisos.
        registerPlugin(MontenegroPlugin.class);
        super.onCreate(savedInstanceState);

        // La página ya está diseñada para leerse bien en el celular. Si el teléfono tiene la
        // letra agrandada (Ajustes > Pantalla > Tamaño de fuente), Android agrandaba también el
        // texto de la app, la página se salía de la pantalla y había que hacer zoom.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }

        // Botón "atrás" del teléfono: primero cierra ventanas o regresa a Inicio (lo decide la página);
        // si ya está en Inicio, manda la app al fondo sin cerrarla.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    moveTaskToBack(true);
                    return;
                }
                getBridge().getWebView().evaluateJavascript(
                    "(function(){try{return (window.__appAtras && window.__appAtras()) ? '1' : '0';}catch(e){return '0';}})()",
                    valor -> {
                        if (!"\"1\"".equals(valor)) {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }
}
