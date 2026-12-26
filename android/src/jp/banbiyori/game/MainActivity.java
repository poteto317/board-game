package jp.banbiyori.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String SITE = "https://banbiyori.lankylyre128.chatgpt.site";
    private WebView web;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff141522);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bounds = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bounds.left, bounds.top, bounds.right, bounds.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(0xff141522);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.addJavascriptInterface(new Invite(), "Banbiyori");
        web.setWebViewClient(new GameClient());
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
        web.loadUrl(SITE + "/");
    }

    private void goBack() {
        if (web == null) return;
        web.evaluateJavascript("typeof window.banbiyoriBack==='function' && window.banbiyoriBack()",
            used -> { if (!"true".equals(used)) moveTaskToBack(true); });
    }
    @Override public void onBackPressed() { goBack(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() {
        if (web != null) {
            ((FrameLayout)web.getParent()).removeView(web);
            web.removeJavascriptInterface("Banbiyori");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    public final class Invite {
        // Keep authentication and account play in a browser-backed Custom
        // Tab. No OAuth page, credentials or cookies enter the game WebView.
        @JavascriptInterface public boolean openAccount() {
            return launchAccount("/?account=1", true);
        }
        @JavascriptInterface public boolean openFriends() {
            return launchAccount("/?account=1&friends=1", true);
        }
        @JavascriptInterface public boolean openNotifications() {
            // Ask for Web Push permission in the full browser where the
            // account's service worker can receive messages in the background.
            return launchAccount("/?account=1&friends=1&notifications=1", false);
        }
        private boolean launchAccount(String path, boolean inTab) {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + path));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            if (inTab) {
                Bundle extra = new Bundle();
                extra.putBinder("android.support.customtabs.extra.SESSION", null);
                intent.putExtras(extra);
                intent.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xff19192b);
            }
            try {
                startActivity(intent);
                return true;
            } catch (ActivityNotFoundException | SecurityException e) {
                return false;
            }
        }
        @JavascriptInterface public void shareInvite(String code) {
            if (code == null || !code.matches("[0-9]{6}")) return;
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, "ボードゲームで対戦しよう！ 部屋番号 " + code
                    + "\n" + SITE + "/?room=" + code);
                startActivity(Intent.createChooser(send, "対戦相手を招待"));
            });
        }
    }

    private static boolean sameSite(Uri url) {
        return "https".equals(url.getScheme()) && Uri.parse(SITE).getAuthority().equals(url.getAuthority());
    }

    private final class GameClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !sameSite(request.getUrl()) || !"/".equals(request.getUrl().getPath());
        }
        private WebResourceResponse deny() {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!sameSite(url)) return deny();
            String path = url.getEncodedPath();
            if ("/api/room".equals(path) && "POST".equals(request.getMethod()) && !request.isForMainFrame()) return null;
            if (!"GET".equals(request.getMethod()) || path == null) return deny();
            String name = path.substring(1);
            String mime;
            switch (name) {
                case "": name = "offline.html"; mime = "text/html"; break;
                case "chess.webp": case "reversi.webp": case "gomoku.webp": case "go.webp": case "shogi.webp": mime = "image/webp"; break;
                case "apple.png": case "icon-192.png": case "icon-512.png": mime = "image/png"; break;
                case "app.webmanifest": mime = "application/manifest+json"; break;
                case "favicon.svg": mime = "image/svg+xml"; break;
                case "cpu-v1.js":
                case "review-v1.js":
                case "hint-v1.js": mime = "application/javascript"; break;
                case "licenses.txt": mime = "text/plain"; break;
                default: return deny();
            }
            try {
                return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8",
                    200, "OK", Collections.singletonMap("Cache-Control", "no-store"), getAssets().open(name));
            } catch (IOException e) { return deny(); }
        }
    }
}
