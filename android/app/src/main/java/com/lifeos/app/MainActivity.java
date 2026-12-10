package com.lifeos.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // إضافة الصوت الخاصة بالتطبيق (تحويل الكلام لنص + النطق). لازم تتسجل قبل super.onCreate.
        registerPlugin(LifeVoicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
