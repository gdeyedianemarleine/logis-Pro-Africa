package com.logisproafrica.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.List;

// Une seule dictée à la fois. Toutes les opérations SpeechRecognizer sont sur le fil UI.
@CapacitorPlugin(name = "LogisVoice", permissions = {
    @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
})
public final class LogisVoicePlugin extends Plugin {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private PluginCall active;
    private SpeechRecognizer engine;
    private final Runnable timeout = () -> fail("Délai de dictée dépassé.", "TIMEOUT");

    @PluginMethod
    public void listen(PluginCall call) {
        ui.post(() -> {
            if (active != null) {
                call.reject("Dictée en cours.", "BUSY");
                return;
            }
            active = call;
            if (getPermissionState("microphone") == PermissionState.GRANTED) start(call);
            else requestPermissionForAlias("microphone", call, "authorized");
        });
    }

    @PermissionCallback
    private void authorized(PluginCall call) {
        if (active != call) return;
        if (getPermissionState("microphone") != PermissionState.GRANTED)
            fail("Autorisez le microphone pour dicter.", "PERMISSION_DENIED");
        else start(call);
    }

    private void start(PluginCall call) {
        boolean allowNetwork = Boolean.TRUE.equals(call.getBoolean("allowNetwork", false));
        try {
            if (!allowNetwork) {
                if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                    fail("Dictée locale indisponible. Vérifiez le pack français.", "OFFLINE_UNAVAILABLE");
                    return;
                }
                engine = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            } else {
                engine = SpeechRecognizer.createSpeechRecognizer(getContext());
            }
            engine.setRecognitionListener(new RecognitionListener() {
                @Override public void onResults(Bundle results) {
                    if (active != call) return;
                    List<String> words = results == null ? null :
                        results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (words == null || words.isEmpty() || words.get(0) == null || words.get(0).trim().isEmpty()) {
                        fail("Aucun mot reconnu.", "NO_MATCH");
                        return;
                    }
                    JSObject reply = new JSObject();
                    reply.put("text", words.get(0).trim());
                    clear();
                    call.resolve(reply);
                }
                @Override public void onError(int error) {
                    if (active != call) return;
                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)
                        fail("Microphone refusé.", "PERMISSION_DENIED");
                    else if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                        fail("Aucun mot reconnu.", "NO_MATCH");
                    else fail("Moteur de dictée indisponible.", allowNetwork ? "UNAVAILABLE" : "OFFLINE_UNAVAILABLE");
                }
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rms) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle partial) {}
                @Override public void onEvent(int type, Bundle params) {}
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fr-FR")
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            ui.postDelayed(timeout, 30000);
            engine.startListening(intent);
        } catch (RuntimeException ex) {
            fail("Dictée indisponible.", allowNetwork ? "UNAVAILABLE" : "OFFLINE_UNAVAILABLE");
        }
    }

    private void clear() {
        active = null;
        ui.removeCallbacks(timeout);
        if (engine != null) {
            engine.destroy();
            engine = null;
        }
    }

    private void fail(String message, String code) {
        PluginCall call = active;
        if (call == null) return;
        clear();
        call.reject(message, code);
    }

    private void stop() { fail("Dictée annulée.", "CANCELLED"); }

    @PluginMethod
    public void cancel(PluginCall call) {
        ui.post(() -> {
            stop();
            call.resolve();
        });
    }

    @Override protected void handleOnStop() { stop(); }
    @Override protected void handleOnDestroy() { stop(); }
}
