package com.tahfidz.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.util.ArrayList;

/**
 * Membungkus tahfidz.html (di assets) dalam WebView. WebView Android tidak punya Web Speech API,
 * jadi pengenalan ucapan dijembatani ke android.speech.SpeechRecognizer lewat objek JS "AndroidBridge".
 */
public class MainActivity extends Activity {
    private static final int REQ_MIC = 7;
    private static final String URL = "https://appassets.androidplatform.net/assets/tahfidz.html";

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private SpeechRecognizer recognizer;
    private int sessionId = 0;
    private String pendingLang = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F0F10);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setNegativeButton("Batal", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.confirm())
                        .show();
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.loadUrl(URL);
    }

    /** Dipanggil dari JavaScript (thread latar), jadi dipindah ke thread utama. */
    private class Bridge {
        @JavascriptInterface
        public void postMessage(final String json) {
            main.post(() -> handle(json));
        }
    }

    private void handle(String json) {
        try {
            JSONObject m = new JSONObject(json);
            String cmd = m.optString("cmd");
            if ("start".equals(cmd)) startSpeech(m.optString("lang", "ar-SA"));
            else if ("stop".equals(cmd)) stopSpeech(true);
            else if ("haptic".equals(cmd)) haptic();
        } catch (Exception ignored) { }
    }

    // ===== pengenalan ucapan =====
    // Android mengakhiri sesi tiap jeda singkat. Agar bacaan tidak terputus, sesi dimulai ulang di sisi native
    // (tanpa melalui JavaScript, tanpa bunyi bip) selama pengguna masih "mendengarkan".
    private boolean wantListen = false;
    private String curLang = "ar-SA";
    private int failStreak = 0;
    private boolean muted = false;

    private void startSpeech(String lang) {
        stopSpeech(false);
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { fail("service-not-allowed"); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingLang = lang;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            return;
        }
        wantListen = true;
        curLang = lang;
        failStreak = 0;
        web.setKeepScreenOn(true);   // layar tetap menyala saat melafalkan
        mute(true);
        begin();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code != REQ_MIC) return;
        String lang = pendingLang;
        pendingLang = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED && lang != null) startSpeech(lang);
        else fail("not-allowed");
    }

    private void begin() {
        if (!wantListen) return;
        final int sid = ++sessionId;
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float rmsdB) { }
            @Override public void onBufferReceived(byte[] buffer) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int eventType, Bundle params) { }

            @Override
            public void onError(int error) {
                if (sid != sessionId || !wantListen) return;
                switch (error) {
                    case SpeechRecognizer.ERROR_NO_MATCH:           // 7: tidak ada ucapan yang cocok
                    case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:     // 6: diam
                        restartSoon(sid, 60); break;
                    case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                        fatal("not-allowed"); break;
                    case SpeechRecognizer.ERROR_AUDIO:
                        fatal("audio-capture"); break;
                    case 12: case 13:   // ERROR_LANGUAGE_NOT_SUPPORTED / ERROR_LANGUAGE_UNAVAILABLE (API 31+)
                        fatal("language-not-supported"); break;
                    default:            // jaringan, server, sibuk, klien: coba lagi beberapa kali
                        if (++failStreak > 4) fatal(error == SpeechRecognizer.ERROR_NETWORK
                                || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ? "network" : "aborted");
                        else restartSoon(sid, 500);
                }
            }

            @Override
            public void onPartialResults(Bundle partial) {
                if (sid == sessionId) { failStreak = 0; emit(partial, false); }
            }

            @Override
            public void onResults(Bundle results) {
                if (sid != sessionId || !wantListen) return;
                failStreak = 0;
                emit(results, true);
                restartSoon(sid, 40);
            }
        });

        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, curLang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        // Beri jeda lebih panjang sebelum sesi dianggap selesai (dihormati sebagian perangkat).
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 3000L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 10000L);
        // Sengaja tidak memaksa mode offline: paket bahasa Arab offline sering belum diunduh dan membuat pengenalan gagal.
        recognizer.startListening(i);
        js("window.__nativeSpeech&&window.__nativeSpeech._start&&window.__nativeSpeech._start()");
    }

    /** Mulai ulang sesi di sisi native (transkrip JS direset lewat _start). */
    private void restartSoon(final int sid, long delayMs) {
        main.postDelayed(() -> {
            if (sid != sessionId || !wantListen) return;
            destroyRecognizer();
            begin();
        }, delayMs);
    }

    private void emit(Bundle b, boolean isFinal) {
        if (b == null) return;
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (r == null || r.isEmpty()) return;
        js("window.__nativeSpeech&&window.__nativeSpeech._result(" + JSONObject.quote(r.get(0)) + "," + isFinal + ")");
    }

    private void stopSpeech(boolean emitEnd) {
        boolean had = wantListen || recognizer != null;
        wantListen = false;
        sessionId++;   // abaikan callback sesi lama
        destroyRecognizer();
        mute(false);
        web.setKeepScreenOn(false);
        if (had && emitEnd) js("window.__nativeSpeech&&window.__nativeSpeech._end()");
    }

    private void fatal(String code) {
        wantListen = false;
        sessionId++;
        destroyRecognizer();
        mute(false);
        web.setKeepScreenOn(false);
        fail(code);
    }

    private void fail(String code) {
        js("window.__nativeSpeech&&window.__nativeSpeech._error(" + JSONObject.quote(code) + ")");
        js("window.__nativeSpeech&&window.__nativeSpeech._end()");
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (Exception ignored) { }
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
    }

    /** Membisukan bunyi bip pengenal suara selama mendengarkan; dipulihkan saat berhenti. */
    private void mute(boolean on) {
        if (on == muted) return;
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            int dir = on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE;
            am.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, dir, 0);
            am.adjustStreamVolume(AudioManager.STREAM_SYSTEM, dir, 0);
            muted = on;
        } catch (Exception ignored) { }
    }

    // ===== haptik =====
    private void haptic() {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(60, VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(60);
    }

    private void js(final String code) {
        main.post(() -> web.evaluateJavascript(code, null));
    }

    // ===== tombol Kembali: biarkan aplikasi web menutup sheet/menu/layar dulu =====
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.__onBack?window.__onBack():false)", value -> {
            if (!"true".equals(value)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        stopSpeech(true);   // hentikan mikrofon saat aplikasi ke latar belakang
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        stopSpeech(false);
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
