package com.junaxyz.arusaku;

import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** A page that never reports back must not leave the user staring at the logo. */
    private static final long SPLASH_LIMIT_MS = 5000;

    private volatile boolean drawn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        long limit = SystemClock.uptimeMillis() + SPLASH_LIMIT_MS;
        splash.setKeepOnScreenCondition(() -> !drawn && SystemClock.uptimeMillis() < limit);

        registerPlugin(AruSakuPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Hidden until the page has read the user's choice.
        AruSakuPlugin.setPrivate(this, true);
    }

    void onDrawn() {
        drawn = true;
    }
}
