package id.remolife.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;

/** Memindai kode QR dari komputer, lalu menampilkan antarmuka yang dikirim komputer itu. */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 1;
    private static final int PINUS = 0xff0f2a24, TUTS = 0xff285248, MARIGOLD = 0xfff6b93b, GADING = 0xfff3f1e3, SAMAR = 0xffa9c0b4;
    private SharedPreferences prefs;
    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> fileResult;
    private boolean unlocked;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("remolife", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(PINUS);
        // Android 15 menggambar di bawah bilah sistem dan keyboard; beri jarak sendiri.
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return view.onApplyWindowInsets(insets);
        });
        setContentView(root);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (prefs.getBoolean("lock", false) && !unlocked) askUnlock();
        else if (root.getChildCount() == 0) open();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // Kunci lagi saat kembali, kecuali sedang memilih berkas.
        if (prefs.getBoolean("lock", false) && fileResult == null) {
            unlocked = false;
            if (web != null) web.setVisibility(View.INVISIBLE);
        }
    }

    private void open() {
        String address = prefs.getString("address", "");
        if (valid(address)) showRemote(address);
        else showStart(null);
    }

    /** https (tunnel/server penghubung) bebas; http hanya dengan token panjang di bagian #. */
    static boolean valid(String text) {
        Uri u = Uri.parse(text);
        if (u.getHost() == null || u.getHost().isEmpty()) return false;
        String f = u.getFragment();
        if ("https".equals(u.getScheme())) return f == null || f.length() >= 16;
        return "http".equals(u.getScheme()) && f != null && f.length() >= 16;
    }

    private void use(String text) {
        String address = text.trim();
        if (!valid(address)) {
            showStart("Itu bukan alamat RemoLife.");
            return;
        }
        prefs.edit().putString("address", address).apply();
        showRemote(address);
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private void clear() {
        root.removeAllViews();
        if (web != null) { web.destroy(); web = null; }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void showStart(String problem) {
        clear();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView title = new TextView(this);
        title.setText("RemoLife");
        title.setTextSize(40);
        title.setTextColor(GADING);
        title.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        box.addView(title);
        TextView note = new TextView(this);
        note.setText(problem != null ? problem
                : "Buka RemoLife di komputer, lalu pindai kode QR yang tampil.");
        note.setTextSize(16);
        note.setTextColor(problem != null ? MARIGOLD : SAMAR);
        note.setPadding(0, dp(12), 0, dp(24));
        box.addView(note);

        box.addView(button("Pindai kode QR", true, () -> new IntentIntegrator(this)
                .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE).setBeepEnabled(false)
                .setPrompt("Arahkan ke kode QR di layar komputer").setOrientationLocked(false).initiateScan()));
        box.addView(button("Ketik alamat", false, this::typeAddress));
        if (valid(prefs.getString("address", "")))
            box.addView(button("Sambung ke komputer terakhir", false, () -> showRemote(prefs.getString("address", ""))));
        box.addView(button(prefs.getBoolean("lock", false) ? "Kunci aplikasi: aktif" : "Kunci aplikasi: mati", false, () -> {
            boolean on = !prefs.getBoolean("lock", false);
            if (on && !canLock()) {
                Toast.makeText(this, "Atur dulu kunci layar di Android", Toast.LENGTH_LONG).show();
                return;
            }
            unlocked = true;
            prefs.edit().putBoolean("lock", on).apply();
            showStart(null);
        }));
        root.addView(box, new FrameLayout.LayoutParams(Math.min(dp(420), getResources().getDisplayMetrics().widthPixels),
                FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER_HORIZONTAL));
    }

    private Button button(String text, boolean main, Runnable action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(main ? PINUS : GADING);
        b.setStateListAnimator(null);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(main ? MARIGOLD : TUTS);
        shape.setCornerRadius(dp(14));
        b.setBackground(shape);
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(52));
        size.topMargin = dp(10);
        b.setLayoutParams(size);
        b.setOnClickListener(v -> action.run());
        return b;
    }

    private void typeAddress() {
        EditText field = new EditText(this);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        field.setHint("http://…/#…");
        new AlertDialog.Builder(this).setTitle("Alamat dari komputer").setView(field)
                .setPositiveButton("Sambung", (d, w) -> use(field.getText().toString()))
                .setNegativeButton("Batal", null).show();
    }

    private void showRemote(String address) {
        clear();
        Uri home = Uri.parse(address);
        web = new WebView(this);
        web.setBackgroundColor(PINUS);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void leave() { runOnUiThread(() -> showStart(null)); }
        }, "RemoLifeApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                // Tidak boleh pindah ke situs lain: jembatan RemoLifeApp hanya untuk komputer ini.
                return !(String.valueOf(u.getHost()).equals(home.getHost()) && u.getPort() == home.getPort()
                        && String.valueOf(u.getScheme()).equals(home.getScheme()));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) fail();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) fail();
            }

            private void fail() {
                root.post(() -> showStart("Komputer tidak terjangkau. Pastikan RemoLife berjalan, lalu coba lagi."));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (fileResult != null) fileResult.onReceiveValue(null);
                fileResult = result;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).setType("*/*")
                        .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                startActivityForResult(pick, PICK_FILE);
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, android.webkit.JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                        .setPositiveButton("Ya", (d, w) -> result.confirm())
                        .setNegativeButton("Batal", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
        });
        root.addView(web);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web.loadUrl(address);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_FILE) {
            Uri[] files = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    files = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    files = new Uri[]{data.getData()};
                }
            }
            if (fileResult != null) fileResult.onReceiveValue(files);
            fileResult = null;
            return;
        }
        IntentResult scan = IntentIntegrator.parseActivityResult(request, result, data);
        if (scan != null && scan.getContents() != null) use(scan.getContents());
        else super.onActivityResult(request, result, data);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) super.onBackPressed();
        else web.evaluateJavascript("window.remolifeBack ? remolifeBack() : false",
                handled -> { if (!"true".equals(handled)) showStart(null); });
    }

    private boolean canLock() {
        android.app.KeyguardManager k = getSystemService(android.app.KeyguardManager.class);
        return k != null && k.isDeviceSecure() && Build.VERSION.SDK_INT >= 29;
    }

    @android.annotation.SuppressLint("NewApi") // dijaga oleh canLock()
    private void askUnlock() {
        if (!canLock()) { unlocked = true; if (root.getChildCount() == 0) open(); return; }
        BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(this).setTitle("Buka RemoLife");
        if (Build.VERSION.SDK_INT >= 30) {
            prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        } else {
            prompt.setDeviceCredentialAllowed(true);
        }
        prompt.build().authenticate(new CancellationSignal(), getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        unlocked = true;
                        if (web != null) web.setVisibility(View.VISIBLE);
                        else open();
                    }

                    @Override
                    public void onAuthenticationError(int code, CharSequence text) { finish(); }
                });
    }
}
