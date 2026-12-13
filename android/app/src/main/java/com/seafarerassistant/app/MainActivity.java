package com.seafarerassistant.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugin: navigation bar colour per in-app theme (src/app/systemBars.ts).
        registerPlugin(NavigationBarColorPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
