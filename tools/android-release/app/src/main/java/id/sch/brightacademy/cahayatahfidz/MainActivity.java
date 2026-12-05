package id.sch.brightacademy.cahayatahfidz;

import android.app.Activity;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import org.json.JSONObject;
import java.util.Collections;
import java.util.List;

/** Production Android wrapper with native reminders, OAuth deep link, and Google Play Billing. */
public final class MainActivity extends Activity implements PurchasesUpdatedListener {
    private WebView web;
    private FrameLayout root;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUi;

    private BillingClient billingClient;
    private String pendingProductId = "";
    private String pendingProductType = "subs";

    private boolean trusted() {
        String current = web != null ? web.getUrl() : null;
        return current != null && (current.equals(ReminderReceiver.ORIGIN) || current.startsWith(ReminderReceiver.ORIGIN + "/"));
    }

    private void event(String name, String detail) {
        if (web != null) {
            web.post(() -> web.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent(" + JSONObject.quote(name) + ",{detail:" + JSONObject.quote(detail) + "}))",
                null
            ));
        }
    }

    private void billingEvent(JSONObject payload) {
        if (web != null) {
            web.post(() -> web.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('cahaya:play-billing-result',{detail:" + payload.toString() + "}))",
                null
            ));
        }
    }

    private final class NotificationBridge {
        @JavascriptInterface public String requestPermission() {
            if (!trusted()) return "denied";
            if (ReminderReceiver.permitted(MainActivity.this)) return "granted";
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 41));
            } else {
                event("cahaya:native-notification-permission", "granted");
            }
            return "default";
        }

        @JavascriptInterface public String permissionStatus() {
            return trusted() && ReminderReceiver.permitted(MainActivity.this) ? "granted" : "default";
        }

        @JavascriptInterface public boolean configureReminders(String config) {
            if (!trusted()) return false;
            runOnUiThread(() -> {
                if (trusted()) {
                    try {
                        ReminderReceiver.configure(MainActivity.this, config);
                    } catch (Exception ignored) {
                        event("cahaya:native-schedule-error", "invalid");
                    }
                }
            });
            return true;
        }

        @JavascriptInterface public boolean canScheduleExactAlarms() {
            return trusted() && ReminderReceiver.exact(MainActivity.this);
        }

        @JavascriptInterface public void openExactAlarmSettings() {
            runOnUiThread(() -> {
                if (trusted() && Build.VERSION.SDK_INT >= 31) {
                    startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
                }
            });
        }

        @JavascriptInterface public boolean scheduleNotifications(String config) {
            if (config == null || config.length() > 50000) return false;
            runOnUiThread(() -> {
                if (trusted()) {
                    try { ReminderReceiver.configure(MainActivity.this, config); }
                    catch (Exception ignored) { event("cahaya:native-schedule-error", "invalid"); }
                }
            });
            return true;
        }

        @JavascriptInterface public boolean showNotification(String title, String body, String url, String tag) {
            if (title == null || body == null || title.length() > 200 || body.length() > 2000) return false;
            runOnUiThread(() -> { if (trusted()) ReminderReceiver.show(MainActivity.this, title, body, url, tag, false); });
            return ReminderReceiver.permitted(MainActivity.this);
        }

        @JavascriptInterface public boolean showNotificationWithMode(String title, String body, String url, String tag, boolean sound) {
            if (title == null || body == null || title.length() > 200 || body.length() > 2000) return false;
            runOnUiThread(() -> { if (trusted()) ReminderReceiver.show(MainActivity.this, title, body, url, tag, sound); });
            return ReminderReceiver.permitted(MainActivity.this);
        }

        @JavascriptInterface public boolean scheduleTestNotification() {
            if (!ReminderReceiver.permitted(MainActivity.this)) return false;
            runOnUiThread(() -> {
                if (trusted()) ReminderReceiver.arm(MainActivity.this, 37, System.currentTimeMillis() + 30000, "Uji pengingat latar belakang", "Pengingat Android tiba tanpa timer halaman.", "/#/ibadah", "cahaya-background-test", false);
            });
            return true;
        }
    }

    private final class PlayBillingBridge {
        @JavascriptInterface public boolean isAvailable() {
            return trusted();
        }

        @JavascriptInterface public void launchPurchase(String productId, String productType) {
            if (!trusted()) return;
            runOnUiThread(() -> startBillingFlow(productId, "inapp".equals(productType) ? BillingClient.ProductType.INAPP : BillingClient.ProductType.SUBS));
        }
    }

    private void ensureBillingClient() {
        if (billingClient != null) return;
        billingClient = BillingClient.newBuilder(this)
            .setListener(this)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .enablePrepaidPlans()
                    .build()
            )
            .build();
    }

    private void startBillingFlow(String productId, String productType) {
        pendingProductId = productId != null ? productId : "";
        pendingProductType = BillingClient.ProductType.INAPP.equals(productType) ? "inapp" : "subs";
        ensureBillingClient();

        Runnable queryAndLaunch = () -> {
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(pendingProductId)
                .setProductType(productType)
                .build();
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(product))
                .build();
            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList == null || productDetailsList.isEmpty()) {
                    emitBillingError(pendingProductId, "Produk Google Play (" + pendingProductId + ") belum tersedia. Pastikan SKU sudah aktif di Play Console.");
                    return;
                }
                ProductDetails details = productDetailsList.get(0);
                BillingFlowParams.ProductDetailsParams.Builder pdBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details);
                if (BillingClient.ProductType.SUBS.equals(productType)) {
                    List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
                    if (offers == null || offers.isEmpty()) {
                        emitBillingError(pendingProductId, "Penawaran langganan Google Play belum tersedia.");
                        return;
                    }
                    pdBuilder.setOfferToken(offers.get(0).getOfferToken());
                }
                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(pdBuilder.build()))
                    .build();
                runOnUiThread(() -> billingClient.launchBillingFlow(MainActivity.this, flowParams));
            });
        };

        if (billingClient.isReady()) {
            queryAndLaunch.run();
        } else {
            billingClient.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        queryAndLaunch.run();
                    } else {
                        emitBillingError(pendingProductId, "Gagal menghubungkan ke Google Play Billing: " + result.getDebugMessage());
                    }
                }
                @Override public void onBillingServiceDisconnected() {}
            });
        }
    }

    private void emitBillingError(String productId, String msg) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("status", "error");
            obj.put("productId", productId);
            obj.put("message", msg);
            billingEvent(obj);
        } catch (Exception ignored) {}
    }

    @Override public void onPurchasesUpdated(BillingResult billingResult, List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
            for (Purchase p : purchases) {
                String pid = !p.getProducts().isEmpty() ? p.getProducts().get(0) : pendingProductId;
                if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    try {
                        JSONObject obj = new JSONObject();
                        obj.put("status", "pending");
                        obj.put("productId", pid);
                        obj.put("productType", pendingProductType);
                        billingEvent(obj);
                    } catch (Exception ignored) {}
                    continue;
                }
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    if (pid.startsWith("cahaya_stars_")) {
                        ConsumeParams consumeParams = ConsumeParams.newBuilder()
                            .setPurchaseToken(p.getPurchaseToken())
                            .build();
                        billingClient.consumeAsync(consumeParams, (res, token) -> {});
                    } else if (!p.isAcknowledged()) {
                        AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
                            .setPurchaseToken(p.getPurchaseToken())
                            .build();
                        billingClient.acknowledgePurchase(ackParams, res -> {});
                    }
                    try {
                        JSONObject obj = new JSONObject();
                        obj.put("status", "purchased");
                        obj.put("productId", pid);
                        obj.put("productType", pendingProductType);
                        obj.put("purchaseToken", p.getPurchaseToken());
                        obj.put("orderId", p.getOrderId() != null ? p.getOrderId() : "");
                        billingEvent(obj);
                    } catch (Exception ignored) {}
                }
            }
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            try {
                JSONObject obj = new JSONObject();
                obj.put("status", "cancelled");
                obj.put("productId", pendingProductId);
                billingEvent(obj);
            } catch (Exception ignored) {}
        } else {
            emitBillingError(pendingProductId, "Google Play Billing error (" + code + "): " + billingResult.getDebugMessage());
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == 41) {
            event("cahaya:native-notification-permission", ReminderReceiver.permitted(this) ? "granted" : "denied");
            ReminderReceiver.schedule(this);
        }
    }

    private boolean handleAuthDeepLink(Intent intent) {
        if (intent == null) return false;
        Uri data = intent.getData();
        if (data != null && "cahayatahfidz".equals(data.getScheme()) && "auth-callback".equals(data.getHost())) {
            String code = data.getQueryParameter("code");
            String state = data.getQueryParameter("state");
            String error = data.getQueryParameter("error");
            Uri.Builder dest = Uri.parse(ReminderReceiver.ORIGIN + "/").buildUpon();
            if (code != null && !code.isEmpty()) dest.appendQueryParameter("code", code);
            if (state != null && !state.isEmpty()) dest.appendQueryParameter("state", state);
            if (error != null && !error.isEmpty()) dest.appendQueryParameter("error", error);
            if (web != null) {
                web.loadUrl(dest.build().toString());
            }
            return true;
        }
        return false;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthDeepLink(intent);
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setUseWideViewPort(true);
        web.getSettings().setLoadWithOverviewMode(false);
        web.getSettings().setSupportZoom(false);
        web.getSettings().setTextZoom(100);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new NotificationBridge(), "AndroidCahayaTahfidz");
        web.addJavascriptInterface(new PlayBillingBridge(), "AndroidPlayBilling");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && "cahayatahfidz.brightacademy.sch.id".equals(uri.getHost())) return false;
                if ("https".equals(uri.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreen != null) { callback.onCustomViewHidden(); return; }
                fullscreen = view;
                fullscreenCallback = callback;
                previousSystemUi = getWindow().getDecorView().getSystemUiVisibility();
                web.setVisibility(View.GONE);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
            @Override public void onHideCustomView() { exitFullscreen(); }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (handleAuthDeepLink(getIntent())) return;
        if (saved == null || web.restoreState(saved) == null) {
            web.loadUrl(ReminderReceiver.ORIGIN + ReminderReceiver.target(getIntent().getStringExtra("route")));
        }
    }

    private void exitFullscreen() {
        if (fullscreen == null) return;
        root.removeView(fullscreen);
        fullscreen = null;
        web.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(previousSystemUi);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (callback != null) callback.onCustomViewHidden();
    }

    @Override public void onBackPressed() {
        if (fullscreen != null) exitFullscreen();
        else web.evaluateJavascript("window.dispatchEvent(new Event('cahaya:android-back',{cancelable:true}))", result -> {
            if (!"false".equals(result)) {
                if (web.canGoBack()) web.goBack();
                else MainActivity.super.onBackPressed();
            }
        });
    }
    @Override protected void onSaveInstanceState(Bundle saved) { web.saveState(saved); super.onSaveInstanceState(saved); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            event("cahaya:native-notification-permission", ReminderReceiver.permitted(this) ? "granted" : "default");
            ReminderReceiver.schedule(this);
        }
    }
    @Override protected void onDestroy() {
        if (billingClient != null) {
            billingClient.endConnection();
            billingClient = null;
        }
        exitFullscreen();
        root.removeView(web);
        web.stopLoading();
        web.destroy();
        super.onDestroy();
    }
}
