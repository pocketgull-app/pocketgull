// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC
package app.pocketgull.twa;

import android.os.Bundle;
import android.view.WindowManager;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Hardened Trusted Web Activity launcher enforcing FLAG_SECURE so Android
 * App Switcher / Recents thumbnails and background screen captures never
 * expose clinical session content or splash transitions.
 */
public class SecureLauncherActivity extends LauncherActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        super.onCreate(savedInstanceState);
    }
}
