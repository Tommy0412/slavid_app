package com.tommy0412.slavid;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.animation.AlphaAnimation;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.RequiresApi;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {

    static {
        System.loadLibrary("native-lib");
        System.loadLibrary("node");
    }

    public static boolean _startedNodeAlready = false;
    private WebView webView;
    private View mCustomView;
    private WebChromeClient.CustomViewCallback mCustomViewCallback;
    private int mOriginalSystemUiVisibility;
    private ExecutorService executorService;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Initialize thread pool for background operations
        executorService = Executors.newFixedThreadPool(2);

        // ---------------- Layout setup with overlay ----------------
        FrameLayout rootLayout = new FrameLayout(this);
        webView = new WebView(this);
        ProgressBar loadingSpinner = new ProgressBar(this);
        loadingSpinner.setIndeterminate(true);

        FrameLayout.LayoutParams spinnerParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT);
        spinnerParams.gravity = Gravity.CENTER;

        rootLayout.addView(webView);
        rootLayout.addView(loadingSpinner, spinnerParams);
        setContentView(rootLayout);

        // ---------------- TV REMOTE BACK ----------------
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (mCustomView != null) {
                    // Exit fullscreen video first
                    webView.getWebChromeClient().onHideCustomView();
                } else if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    // Nothing left to go back to: run the default behavior (leave app)
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });

        // ---------------- Android TV Focus & Performance ----------------
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        // Enable hardware acceleration for smooth video rendering
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        // ---------------- WebView Settings ----------------
        WebSettings webSettings = webView.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);

        // Android 15: Check if database API is still needed (it's deprecated)
        // Only enable if legacy web content requires it
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            webSettings.setDatabaseEnabled(true);
        }

        webSettings.setAllowFileAccess(true);
        webSettings.setAllowContentAccess(true);
        // More secure mixed content mode for Android 15
        webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        webSettings.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Android TV optimizations
        webSettings.setMediaPlaybackRequiresUserGesture(false); // Autoplay video
        webSettings.setBuiltInZoomControls(false);
        webSettings.setDisplayZoomControls(false);
        webSettings.setSupportZoom(false);

        // Enhanced security: Consider using a more privacy-friendly user agent
        String originalUA = webSettings.getUserAgentString();
        String enhancedUA = originalUA + " AndroidTV/" + Build.MODEL;
        webSettings.setUserAgentString(enhancedUA);

        // Enhanced privacy settings for Android 15
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptThirdPartyCookies(webView, false);
        webSettings.setSavePassword(false);
        webSettings.setSaveFormData(false);

        WebView.setWebContentsDebuggingEnabled(true);

        // ---------------- Enable Fullscreen Video ----------------
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (mCustomView != null) {
                    callback.onCustomViewHidden();
                    return;
                }

                mCustomView = view;
                mOriginalSystemUiVisibility = getWindow().getDecorView().getSystemUiVisibility();

                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));

                // Android 15: Use WindowInsetsController for better immersive mode
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    getWindow().setDecorFitsSystemWindows(false);
                    getWindow().getInsetsController().hide(WindowInsets.Type.statusBars() |
                            WindowInsets.Type.navigationBars());
                    getWindow().getInsetsController().setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                } else {
                    // Fallback for older versions
                    getWindow().getDecorView().setSystemUiVisibility(
                            View.SYSTEM_UI_FLAG_FULLSCREEN
                                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
                }
                mCustomViewCallback = callback;
            }

            @Override
            public void onHideCustomView() {
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.removeView(mCustomView);
                mCustomView = null;

                // Restore original UI visibility
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    getWindow().setDecorFitsSystemWindows(true);
                    getWindow().getInsetsController().show(WindowInsets.Type.statusBars() |
                            WindowInsets.Type.navigationBars());
                } else {
                    getWindow().getDecorView().setSystemUiVisibility(mOriginalSystemUiVisibility);
                }

                if (mCustomViewCallback != null)
                    mCustomViewCallback.onCustomViewHidden();
                mCustomViewCallback = null;
            }
        });

        // ---------------- Keep links inside WebView ----------------
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString().toLowerCase();
                String host = uri.getHost();

                // Provjera za Telegram, GitHub ili tvoj landing page
                boolean isExternal = (host != null && (host.contains("t.me") ||
                        host.contains("github.com") ||
                        host.contains("slavid.pages.dev")));

                // Ako je eksterni link ili direktan APK, šalji u vanjski browser
                if (isExternal || url.endsWith(".apk")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                        view.getContext().startActivity(intent);
                        return true;
                    } catch (Exception e) {
                        return false;
                    }
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Animacija nestajanja spinnera
                AlphaAnimation fadeOut = new AlphaAnimation(1.0f, 0.0f);
                fadeOut.setDuration(600);
                fadeOut.setFillAfter(true);
                loadingSpinner.startAnimation(fadeOut);

                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    loadingSpinner.setVisibility(View.GONE);
                }, 700);
            }
        });

        // ---------------- App storage paths ----------------
        String nodeDir = getFilesDir().getAbsolutePath() + "/nodejs-project";

        // ---------------- Copy assets on APK update ----------------
        if (wasAPKUpdated()) {
            // Execute asset copying on background thread for Android 15
            executorService.execute(() -> {
                copyFolderOnUpdate("nodejs-project", nodeDir);
                runOnUiThread(this::saveLastUpdateTime);
            });
        }

        // ---------------- Start Node.js backend ----------------
        if (!_startedNodeAlready) {
            _startedNodeAlready = true;
            executorService.execute(() -> startNodeWithArguments(new String[] { "node", nodeDir + "/index.js" }));
        }

        // ---------------- Delay before loading WebView ----------------
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            webView.loadUrl("http://127.0.0.1:4000/");
        }, 5000);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (executorService != null) {
            executorService.shutdown();
        }
        if (webView != null) {
            webView.destroy();
        }
    }

    // ---------------- Node.js native call ----------------
    public native int startNodeWithArguments(String[] arguments);

    // ---------------- APK update logic (updated for Android 15) ----------------
    private boolean wasAPKUpdated() {
        SharedPreferences prefs = getSharedPreferences("APP_PREFS", Context.MODE_PRIVATE);
        long previous = prefs.getLong("APK_LAST_UPDATE", 0);
        long lastUpdate = 1;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                // Android 13+ uses PackageManager.GET_PACKAGE_INFO flag
                PackageInfo pInfo = getPackageManager().getPackageInfo(
                        getPackageName(),
                        PackageManager.PackageInfoFlags.of(0));
                lastUpdate = pInfo.lastUpdateTime;
            } else {
                // Fallback for older versions
                @SuppressWarnings("deprecation")
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                lastUpdate = pInfo.lastUpdateTime;
            }
        } catch (PackageManager.NameNotFoundException e) {
            e.printStackTrace();
        }
        return lastUpdate != previous;
    }

    private void saveLastUpdateTime() {
        long lastUpdate = 1;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                PackageInfo pInfo = getPackageManager().getPackageInfo(
                        getPackageName(),
                        PackageManager.PackageInfoFlags.of(0));
                lastUpdate = pInfo.lastUpdateTime;
            } else {
                // Fallback for older versions
                @SuppressWarnings("deprecation")
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                lastUpdate = pInfo.lastUpdateTime;
            }
        } catch (PackageManager.NameNotFoundException e) {
            e.printStackTrace();
        }

        SharedPreferences prefs = getSharedPreferences("APP_PREFS", Context.MODE_PRIVATE);
        prefs.edit().putLong("APK_LAST_UPDATE", lastUpdate).apply();
    }

    private void copyFolderOnUpdate(String assetFolder, String destPath) {
        File folder = new File(destPath);
        if (folder.exists())
            deleteFolderRecursively(folder);
        copyAssetFolder(getAssets(), assetFolder, destPath);
    }

    // ---------------- Utility Methods ----------------
    private static boolean deleteFolderRecursively(File file) {
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteFolderRecursively(child);
                }
            }
        }
        return file.delete();
    }

    private static boolean copyAssetFolder(AssetManager am, String fromAssetPath, String toPath) {
        try {
            String[] files = am.list(fromAssetPath);
            if (files == null || files.length == 0)
                return copyAsset(am, fromAssetPath, toPath);

            new File(toPath).mkdirs();
            for (String f : files)
                copyAssetFolder(am, fromAssetPath + "/" + f, toPath + "/" + f);
            return true;
        } catch (IOException e) {
            e.printStackTrace();
            return false;
        }
    }

    private static boolean copyAsset(AssetManager am, String fromAssetPath, String toPath) {
        try (InputStream in = am.open(fromAssetPath);
                OutputStream out = new FileOutputStream(toPath)) {

            byte[] buffer = new byte[1024];
            int read;
            while ((read = in.read(buffer)) != -1)
                out.write(buffer, 0, read);

            return true;
        } catch (IOException e) {
            e.printStackTrace();
            return false;
        }
    }
}