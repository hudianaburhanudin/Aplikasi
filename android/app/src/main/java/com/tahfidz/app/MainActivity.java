package com.tahfidz.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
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
    private void startSpeech(String lang) {
        stopSpeech(false);
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { fail("service-not-allowed"); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingLang = lang;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            return;
        }
        begin(lang);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code != REQ_MIC) return;
        String lang = pendingLang;
        pendingLang = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED && lang != null) begin(lang);
        else fail("not-allowed");
    }

    private void begin(String lang) {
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
                if (sid != sessionId) return;
                String code = null;   // diam/tidak cocok bukan kesalahan: aplikasi web akan memulai ulang sendiri
                if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) code = "not-allowed";
                else if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) code = "network";
                else if (error == SpeechRecognizer.ERROR_AUDIO) code = "audio-capture";
                if (code != null) js("window.__nativeSpeech&&window.__nativeSpeech._error(" + JSONObject.quote(code) + ")");
                endSession(sid);
            }

            @Override
            public void onPartialResults(Bundle partial) {
                if (sid == sessionId) emit(partial, false);
            }

            @Override
            public void onResults(Bundle results) {
                if (sid != sessionId) return;
                emit(results, true);
                endSession(sid);
            }
        });

        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        web.setKeepScreenOn(true);   // layar tetap menyala saat melafalkan
        recognizer.startListening(i);
    }

    private void emit(Bundle b, boolean isFinal) {
        if (b == null) return;
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (r == null || r.isEmpty()) return;
        js("window.__nativeSpeech&&window.__nativeSpeech._result(" + JSONObject.quote(r.get(0)) + "," + isFinal + ")");
    }

    /** Sesi berakhir (diam, hasil akhir, atau galat): beri tahu JS agar memulai ulang bila masih mendengarkan. */
    private void endSession(final int sid) {
        main.post(() -> {
            if (sid != sessionId) return;
            release();
            js("window.__nativeSpeech&&window.__nativeSpeech._end()");
        });
    }

    private void stopSpeech(boolean emitEnd) {
        boolean had = recognizer != null;
        sessionId++;   // abaikan callback sesi lama
        release();
        if (had && emitEnd) js("window.__nativeSpeech&&window.__nativeSpeech._end()");
    }

    private void fail(String code) {
        js("window.__nativeSpeech&&window.__nativeSpeech._error(" + JSONObject.quote(code) + ")");
        js("window.__nativeSpeech&&window.__nativeSpeech._end()");
    }

    private void release() {
        web.setKeepScreenOn(false);
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (Exception ignored) { }
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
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
        release();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
