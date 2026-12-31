package com.junaxyz.arusaku;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.Display;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager.Authenticators;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** The few things the page cannot do by itself. Its other side is src/native/bridge.ts. */
@CapacitorPlugin(name = "AruSaku")
public class AruSakuPlugin extends Plugin {

    @Override
    public void load() {
        // Shared files cannot be removed right away: nobody reports when the other app is done.
        if (!((MainActivity) getActivity()).isRestored()) clear(outgoing());
    }

    @PluginMethod
    public void ready(PluginCall call) {
        ((MainActivity) getActivity()).onDrawn();
        call.resolve();
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        KeyguardManager keyguard = getContext().getSystemService(KeyguardManager.class);
        if (!keyguard.isDeviceSecure()) {
            // Since Android 13 every phone reads as not secure while the app is streamed to another device.
            // Only on the phone's own screen does it mean that the owner has removed the screen lock.
            int display = ContextCompat.getDisplayOrDefault(getActivity()).getDisplayId();
            resolve(call, display == Display.DEFAULT_DISPLAY ? "unavailable" : "cancelled");
            return;
        }
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(getContext().getString(R.string.unlock_title))
            .setSubtitle(getContext().getString(R.string.unlock_subtitle))
            .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL)
            .setConfirmationRequired(false)
            .build();
        BiometricPrompt.AuthenticationCallback callback = new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                resolve(call, "ok");
            }

            // Every way this can end without success leaves the app locked.
            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence message) {
                resolve(call, "cancelled");
            }
        };
        getActivity().runOnUiThread(() ->
            new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), callback).authenticate(info)
        );
    }

    @PluginMethod
    public void setBackground(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark"));
        int color = getContext().getColor(dark ? R.color.background_dark : R.color.background_light);
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().setBackgroundDrawable(new ColorDrawable(color));
            getBridge().getWebView().setBackgroundColor(color);
            call.resolve();
        });
    }

    @PluginMethod
    public void setPrivate(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
        getActivity().runOnUiThread(() -> {
            setPrivate(getActivity(), on);
            call.resolve();
        });
    }

    static void setPrivate(Activity activity, boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            activity.setRecentsScreenshotEnabled(!on);
        } else if (on) {
            // The only way before Android 13; it also blocks screenshots.
            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            File file = stage(call);
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(call.getString("mime"))
                .putExtra(Intent.EXTRA_TITLE, file.getName());
            startActivityForResult(call, intent, "saved");
        } catch (Exception error) {
            call.reject("File tidak bisa disiapkan. Cek ruang penyimpanan.", error);
        }
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        File file = new File(outgoing(), call.getString("name", ""));
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // Where the user saves may be a cloud folder, so this can take a while. By the end another file may
        // be waiting in the same place, so removing this one is left to the next file or the next start.
        new Thread(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            boolean opened = false;
            // "t" empties an older file first; without it the end of a longer one would stay behind.
            try (InputStream in = new FileInputStream(file); OutputStream out = resolver.openOutputStream(target, "wt")) {
                if (out == null) throw new FileNotFoundException();
                opened = true;
                byte[] buffer = new byte[64 * 1024];
                for (int read; (read = in.read(buffer)) != -1; ) out.write(buffer, 0, read);
                out.flush();
            } catch (Exception error) {
                // Never opened means never touched: it may be an older backup that is still good.
                if (opened) removeIncomplete(resolver, target);
                call.reject("File tidak bisa disimpan di sana. Pilih tempat lain.", error);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }

    /** Half a backup is worse than none: it looks like one. */
    private static void removeIncomplete(ContentResolver resolver, Uri target) {
        try {
            DocumentsContract.deleteDocument(resolver, target);
        } catch (Exception ignored) {
            // Not every storage app allows it; the user is told that saving failed.
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            File file = stage(call);
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".files", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(call.getString("mime"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri));
            getActivity().startActivity(Intent.createChooser(send, file.getName()));
            call.resolve();
        } catch (Exception error) {
            call.reject("File tidak bisa dibagikan.", error);
        }
    }

    @PluginMethod
    public void haptic(PluginCall call) {
        int kind = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
            ? HapticFeedbackConstants.CONFIRM
            : HapticFeedbackConstants.VIRTUAL_KEY;
        getActivity().runOnUiThread(() -> getBridge().getWebView().performHapticFeedback(kind));
        call.resolve();
    }

    @PluginMethod
    public void keep(PluginCall call) {
        AtomicFile file = recovery();
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(call.getString("data", "").getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
            call.resolve();
        } catch (IOException error) {
            // Restores the previous copy.
            file.failWrite(out);
            call.reject("Salinan pemulihan tidak bisa ditulis. Cek ruang penyimpanan.", error);
        }
    }

    @PluginMethod
    public void kept(PluginCall call) {
        JSObject result = new JSObject();
        try {
            result.put("data", new String(recovery().readFully(), StandardCharsets.UTF_8));
        } catch (IOException ignored) {
            // Nothing kept yet.
        }
        call.resolve(result);
    }

    @PluginMethod
    public void forget(PluginCall call) {
        recovery().delete();
        clear(outgoing());
        call.resolve();
    }

    private AtomicFile recovery() {
        return new AtomicFile(new File(getContext().getFilesDir(), "recovery.json"));
    }

    private File outgoing() {
        return new File(getContext().getCacheDir(), "outgoing");
    }

    /**
     * Writes the file where it can be handed over. The contents are then dropped from the call,
     * because Android keeps pending calls in a store that is far too small for a backup.
     */
    private File stage(PluginCall call) throws IOException {
        File folder = outgoing();
        clear(folder);
        Files.createDirectories(folder.toPath());
        File file = new File(folder, new File(call.getString("name", "arusaku")).getName());
        Files.write(file.toPath(), Base64.decode(call.getString("data", ""), Base64.DEFAULT));
        call.getData().remove("data");
        return file;
    }

    private static void clear(File folder) {
        File[] files = folder.listFiles();
        if (files == null) return;
        for (File file : files) {
            // Tried again on the next start.
            if (!file.delete()) file.deleteOnExit();
        }
    }

    private static void resolve(PluginCall call, String result) {
        call.resolve(new JSObject().put("result", result));
    }
}
