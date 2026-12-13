package com.seafarerassistant.app;

import android.graphics.Color;
import android.os.Build;
import android.view.Window;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Paints the system navigation bar with the in-app theme's --color-bg (src/app/systemBars.ts).
 * Android 15+ (API 35) draws apps edge to edge and ignores the bar colour, so the colour is set
 * only below 35; the icon appearance (dark icons on the light Day bar) is set on every version.
 */
@CapacitorPlugin(name = "NavigationBarColor")
public class NavigationBarColorPlugin extends Plugin {

    private static final int EDGE_TO_EDGE_API = 35;

    @PluginMethod
    public void setColor(PluginCall call) {
        String hex = call.getString("color");
        boolean darkIcons = Boolean.TRUE.equals(call.getBoolean("darkIcons", false));
        if (hex == null || !hex.matches("^#[0-9A-Fa-f]{6}$")) {
            call.reject("color must be #RRGGBB");
            return;
        }
        final int color = Color.parseColor(hex);
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (Build.VERSION.SDK_INT < EDGE_TO_EDGE_API) {
                window.setNavigationBarColor(color);
            }
            new WindowInsetsControllerCompat(window, window.getDecorView()).setAppearanceLightNavigationBars(darkIcons);
            call.resolve();
        });
    }
}
