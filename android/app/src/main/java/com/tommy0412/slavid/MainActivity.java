package com.tommy0412.slavid;

import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.net.Uri;
import android.content.Intent;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.animation.AlphaAnimation;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends AppCompatActivity {

    private static final String TAG = "MainActivity";

    static {
        System.loadLibrary("native-lib");
        System.loadLibrary("node");
    }

    public static boolean _startedNodeAlready = false;
    private View mCustomView;
    private WebChromeClient.CustomViewCallback mCustomViewCallback;
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        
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

        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                // 1. If video is fullscreen, exit fullscreen first
                if (mCustomView != null) {
                    WebChromeClient client = webView.getWebChromeClient();
                    if (client != null) {
                        client.onHideCustomView();
                    }
                } 
                // 2. If WebView has history, go back one page
                else if (webView.canGoBack()) {
                    webView.goBack();
                } 
                // 3. Otherwise, finish the app normally
                else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        // Handle window insets for edge-to-edge (avoid content behind system bars)
        ViewCompat.setOnApplyWindowInsetsListener(rootLayout, (v, windowInsets) -> {
            Insets insets = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        // ---------------- WebView Settings ----------------
        WebSettings webSettings = webView.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);
        webSettings.setAllowFileAccess(false);
        webSettings.setAllowContentAccess(false);
        webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webSettings.setCacheMode(WebSettings.LOAD_DEFAULT);
        webSettings.setBuiltInZoomControls(true);
        webSettings.setDisplayZoomControls(false);
        webSettings.setSupportZoom(true);

        // Only enable WebView debugging in debug builds
        boolean isDebuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (isDebuggable) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        // ---------------- Enable Fullscreen Video ----------------
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (mCustomView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
        
                mCustomView = view;
                mCustomViewCallback = callback;
        
                // 1. Manually lock to landscape FIRST
                setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        
                // 2. Add view to DecorView
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));
						
               if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                   getWindow().getAttributes().layoutInDisplayCutoutMode = 
                   android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
               }
		
		
                // 3. Hide bars using the SAFE Compat method
                hideSystemBars();
            }
        
            @Override
            public void onHideCustomView() {
                if (mCustomView == null) return;
        
                // 1. Restore orientation
                setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_USER);
        
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.removeView(mCustomView);
                mCustomView = null;
        
                // 2. Show bars using the SAFE Compat method
                showSystemBars();
        
                if (mCustomViewCallback != null) {
                    mCustomViewCallback.onCustomViewHidden();
                }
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

                boolean isExternal = (host != null && (
                        host.contains("t.me") ||
                        host.contains("github.com") ||
                        host.contains("slavid.pages.dev")
                ));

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
            copyFolderOnUpdate("nodejs-project", nodeDir);
            saveLastUpdateTime();
        }

        // ---------------- Start Node.js backend ----------------
        if (!_startedNodeAlready) {
            _startedNodeAlready = true;
            new Thread(() -> startNodeWithArguments(new String[] { "node", nodeDir + "/index.js" })).start();
        }

        // ---------------- Delay before loading WebView ----------------
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            webView.loadUrl("http://127.0.0.1:4000/");
        }, 3000);
    }

    private void hideSystemBars() {
        Window window = getWindow();
        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, decorView);

        if (controller != null) {
            controller.hide(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
    }

    private void showSystemBars() {
        Window window = getWindow();
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, window.getDecorView());
        if (controller != null) {
            controller.show(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
        }
    }

    // ---------------- Node.js native call ----------------
    public native int startNodeWithArguments(String[] arguments);

    // ---------------- APK update logic ----------------
    private boolean wasAPKUpdated() {
        SharedPreferences prefs = getSharedPreferences("APP_PREFS", Context.MODE_PRIVATE);
        long previous = prefs.getLong("APK_LAST_UPDATE", 0);
        long lastUpdate = 1;
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            lastUpdate = pInfo.lastUpdateTime;
        } catch (PackageManager.NameNotFoundException e) {
            Log.e(TAG, "Package not found when checking APK update time", e);
        }
        return lastUpdate != previous;
    }

    private void saveLastUpdateTime() {
        long lastUpdate = 1;
        try {
            PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            lastUpdate = pInfo.lastUpdateTime;
        } catch (PackageManager.NameNotFoundException e) {
            Log.e(TAG, "Package not found when saving APK update time", e);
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
                for (File child : children)
                    deleteFolderRecursively(child);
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
            Log.e("MainActivity", "Failed to copy asset folder: " + fromAssetPath, e);
            return false;
        }
    }

    private static boolean copyAsset(AssetManager am, String fromAssetPath, String toPath) {
        try (InputStream in = am.open(fromAssetPath);
                OutputStream out = new FileOutputStream(toPath)) {

            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1)
                out.write(buffer, 0, read);

            return true;
        } catch (IOException e) {
            Log.e("MainActivity", "Failed to copy asset: " + fromAssetPath, e);
            return false;
        }
    }
}
