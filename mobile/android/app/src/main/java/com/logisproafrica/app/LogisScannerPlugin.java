package com.logisproafrica.app;

import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;

import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.journeyapps.barcodescanner.ScanContract;
import com.journeyapps.barcodescanner.ScanOptions;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Proxy;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

@CapacitorPlugin(name = "LogisScanner")
public final class LogisScannerPlugin extends Plugin {
    private static final int MAX_UPLOAD = 6 * 1024 * 1024;
    private static final int MAX_RESPONSE = 512 * 1024;
    private final AtomicBoolean scanning = new AtomicBoolean();
    private final AtomicBoolean sending = new AtomicBoolean();

    @PluginMethod
    public void scan(PluginCall call) {
        if (!scanning.compareAndSet(false, true)) {
            call.reject("Lecture déjà en cours.");
            return;
        }
        try {
            ScanOptions options = new ScanOptions()
                .setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                .setPrompt("Cadrez le QR d’appairage affiché sur le poste.")
                .setOrientationLocked(false).setBeepEnabled(false)
                .setBarcodeImageEnabled(false).setTimeout(90000);
            startActivityForResult(call, options.createScanIntent(getActivity()), "onScanned");
        } catch (Exception e) {
            scanning.set(false);
            call.reject("Caméra indisponible. Vérifiez les autorisations.");
        }
    }

    @ActivityCallback
    private void onScanned(PluginCall call, ActivityResult result) {
        scanning.set(false);
        if (call == null) return;
        String text = new ScanContract().parseResult(result.getResultCode(), result.getData()).getContents();
        if (text == null || text.isEmpty() || text.length() > 4096) {
            call.reject("Lecture annulée ou QR invalide.");
            return;
        }
        JSObject out = new JSObject();
        out.put("text", text);
        call.resolve(out);
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (!sending.compareAndSet(false, true)) {
            call.reject("Un transfert est déjà en cours.");
            return;
        }
        new Thread(() -> {
            try {
                boolean upload = call.getData().has("body");
                ScannerTarget target = new ScannerTarget(call.getString("host", ""), call.getInt("port", 0),
                    call.getString("fingerprint", ""), call.getString("token", ""), upload);
                byte[] payload = null;
                if (upload) {
                    JSObject body = call.getObject("body");
                    if (body == null) throw new IllegalArgumentException();
                    payload = body.toString().getBytes(StandardCharsets.UTF_8);
                    if (payload.length > MAX_UPLOAD) {
                        call.reject("Envoi limité à 6 Mio.");
                        return;
                    }
                }
                Network wifi = localWifi(target);
                if (wifi == null) {
                    call.reject("Connectez le téléphone au même réseau Wi-Fi que le poste.");
                    return;
                }
                call.resolve(exchange(wifi, target, payload));
            } catch (IllegalArgumentException e) {
                call.reject("Paramètres d’appairage invalides.");
            } catch (javax.net.ssl.SSLException e) {
                call.reject("Certificat du poste non reconnu. Relisez le QR.");
            } catch (Exception e) {
                // Les messages d’exception HTTP peuvent contenir l’URL et son jeton.
                call.reject("Échange local impossible. Vérifiez la connexion et le poste.");
            } finally {
                sending.set(false);
            }
        }, "logis-scanner").start();
    }

    @SuppressWarnings("deprecation")
    private Network localWifi(ScannerTarget target) {
        ConnectivityManager manager = getContext().getSystemService(ConnectivityManager.class);
        // Le Wi-Fi local peut ne pas être le réseau Internet par défaut.
        for (Network network : manager.getAllNetworks()) {
            NetworkCapabilities caps = manager.getNetworkCapabilities(network);
            if (caps == null || !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
            LinkProperties links = manager.getLinkProperties(network);
            if (links == null) continue;
            for (LinkAddress addr : links.getLinkAddresses()) {
                if (target.sameSubnet(addr.getAddress(), addr.getPrefixLength())) return network;
            }
        }
        return null;
    }

    private JSObject exchange(Network wifi, ScannerTarget target, byte[] payload) throws Exception {
        X509TrustManager pin = new X509TrustManager() {
            public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
            public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
                throw new CertificateException();
            }
            public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                if (chain == null || chain.length == 0) throw new CertificateException();
                target.check(chain[0]);
            }
        };
        SSLContext tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[]{pin}, null);
        HttpsURLConnection conn = (HttpsURLConnection) wifi.openConnection(target.url, Proxy.NO_PROXY);
        try {
            conn.setSSLSocketFactory(tls.getSocketFactory());
            conn.setHostnameVerifier((host, session) -> {
                if (!target.host.equals(host)) return false;
                try {
                    target.check((X509Certificate) session.getPeerCertificates()[0]);
                    return true;
                } catch (Exception e) { return false; }
            });
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Connection", "close");
            if (payload != null) {
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setFixedLengthStreamingMode(payload.length);
                try (OutputStream out = conn.getOutputStream()) { out.write(payload); }
            }
            int status = conn.getResponseCode();
            if (status < 200 || (status >= 300 && status < 400) || conn.getContentLength() > MAX_RESPONSE)
                throw new IOException();
            JSObject result = new JSObject();
            result.put("status", status);
            try (InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while (in != null && (count = in.read(buffer)) != -1) {
                    if (bytes.size() + count > MAX_RESPONSE) throw new IOException();
                    bytes.write(buffer, 0, count);
                }
                result.put("data", bytes.size() == 0 ? new JSObject() : new JSObject(bytes.toString("UTF-8")));
            }
            return result;
        } finally {
            conn.disconnect();
        }
    }
}
