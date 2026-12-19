package com.logisproafrica.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LogisUpdatePlugin.class);
        registerPlugin(LogisScannerPlugin.class);
        registerPlugin(LogisVoicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
