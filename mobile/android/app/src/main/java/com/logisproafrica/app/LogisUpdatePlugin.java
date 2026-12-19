package com.logisproafrica.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "LogisUpdate")
public class LogisUpdatePlugin extends Plugin {
    private static final String BASE = "https://github.com/gdeyedianemarleine/logis-Pro-Africa/releases/download/v";
    private final AtomicBoolean busy = new AtomicBoolean();

    @SuppressWarnings("deprecation")
    private PackageInfo installed() throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
    }

    private boolean directDistribution() throws PackageManager.NameNotFoundException {
        String[] permissions = getContext().getPackageManager()
            .getPackageInfo(getContext().getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
        return permissions != null && Arrays.asList(permissions).contains("android.permission.REQUEST_INSTALL_PACKAGES");
    }

    @PluginMethod
    public void version(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("version", installed().versionName);
            result.put("playStore", !directDistribution());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Version Android indisponible.", e);
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            if (!directDistribution()) {
                Intent market = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + getContext().getPackageName()));
                market.setPackage("com.android.vending");
                getActivity().startActivity(market);
                call.resolve();
                return;
            }
        } catch (Exception e) {
            call.reject("Google Play indisponible sur cet appareil.", e);
            return;
        }
        String version = call.getString("version", "");
        String sha = call.getString("sha256", "");
        if (!version.matches("[0-9]+[.][0-9]+[.][0-9]+") || !sha.matches("[a-fA-F0-9]{64}")) {
            call.reject("Version ou empreinte invalide.");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())));
                call.reject("Autorisez cette source dans Android, puis relancez l’installation.");
            } catch (Exception e) {
                call.reject("Installation bloquée par Android.", e);
            }
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("Installation déjà en cours.");
            return;
        }
        new Thread(() -> {
            try {
                File apk = download(version, sha);
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(intent);
                call.resolve();
            } catch (Exception e) {
                call.reject("Échec du téléchargement, de la validation ou de l’ouverture du paquet Android.", e);
            } finally {
                busy.set(false);
            }
        }, "logis-update").start();
    }

    @SuppressWarnings("deprecation")
    private File download(String version, String sha) throws Exception {
        File file = new File(getContext().getCacheDir(), "logis-" + sha + ".apk");
        HttpsURLConnection conn = (HttpsURLConnection) new URL(BASE + version + "/logis-pro-africa-release.apk").openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(60000);
        try {
            if (conn.getResponseCode() != 200 || !"https".equals(conn.getURL().getProtocol())) {
                throw new java.io.IOException("HTTP " + conn.getResponseCode());
            }
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(file)) {
                byte[] buf = new byte[65536];
                int total = 0;
                for (int n; (n = in.read(buf)) != -1;) {
                    total += n;
                    if (total > 256 * 1024 * 1024) throw new java.io.IOException("APK trop grand");
                    digest.update(buf, 0, n);
                    out.write(buf, 0, n);
                }
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format("%02x", b & 255));
            if (!sha.equalsIgnoreCase(hex.toString())) throw new SecurityException("SHA-256");
            PackageInfo app = installed();
            PackageInfo next = getContext().getPackageManager().getPackageArchiveInfo(file.getPath(), PackageManager.GET_SIGNATURES);
            if (next == null || !app.packageName.equals(next.packageName) || !version.equals(next.versionName)
                || PackageInfoCompat.getLongVersionCode(next) <= PackageInfoCompat.getLongVersionCode(app)
                || app.signatures == null || app.signatures.length == 0 || !Arrays.equals(app.signatures, next.signatures)) {
                throw new SecurityException("APK incompatible");
            }
            return file;
        } catch (Exception e) {
            file.delete();
            throw e;
        } finally {
            conn.disconnect();
        }
    }
}
