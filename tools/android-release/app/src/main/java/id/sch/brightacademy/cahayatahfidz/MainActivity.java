package id.sch.brightacademy.cahayatahfidz;

import android.app.Activity;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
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
import com.android.billingclient.api.QueryPurchasesParams;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Production Android wrapper with native reminders, OAuth deep link, and Google Play Billing. */
public final class MainActivity extends Activity implements PurchasesUpdatedListener {
    private WebView web;
    private FrameLayout root;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private PermissionRequest pendingAudioPermission;
    private int previousSystemUi;

    private BillingClient billingClient;
    private String pendingProductId = "";
    private String pendingProductType = "subs";
    private TextToSpeech arabicTts;
    private boolean arabicTtsReady = false;
    private boolean arabicTtsFailed = false;
    private String queuedArabicText = null;
    private float queuedArabicRate = 0.85f;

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

        /** Alias consumed by src/services/notificationService.ts. */
        @JavascriptInterface public String getNotificationPermission() {
            return permissionStatus();
        }

        @JavascriptInterface public String getFcmToken() {
            if (!trusted()) return "";
            String cached = getSharedPreferences("cahaya_fcm", MODE_PRIVATE).getString("fcm_token", "");
            try {
                FirebaseMessaging.getInstance().getToken().addOnSuccessListener(tok -> {
                    if (tok != null && !tok.isEmpty()) {
                        getSharedPreferences("cahaya_fcm", MODE_PRIVATE).edit().putString("fcm_token", tok).apply();
                        event("cahaya:fcm-token", tok);
                    }
                });
            } catch (Exception ignored) {}
            return cached != null ? cached : "";
        }

        /** Alias consumed by src/services/notificationService.ts. */
        @JavascriptInterface public boolean requestNotificationPermission() {
            // true means the request was accepted/started. The final grant or
            // denial arrives asynchronously through the native permission event.
            String result = requestPermission();
            return "granted".equals(result) || "default".equals(result);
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

        @JavascriptInterface public boolean speakArabic(String text, float rate) {
            if (!trusted() || text == null || text.trim().isEmpty() || text.length() > 1000) return false;
            final String cleanText = text.trim();
            final float clampedRate = Math.max(0.3f, Math.min(1.5f, rate));
            runOnUiThread(() -> speakWithNativeTts(cleanText, clampedRate));
            return true;
        }
    }

    private void speakWithNativeTts(String text, float rate) {
        if (arabicTtsFailed) {
            event("cahaya:native-tts-done", "unavailable");
            return;
        }
        if (arabicTts != null && arabicTtsReady) {
            arabicTts.setSpeechRate(rate);
            Bundle params = new Bundle();
            String utteranceId = "iqra_" + System.currentTimeMillis();
            arabicTts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            return;
        }
        queuedArabicText = text;
        queuedArabicRate = rate;
        if (arabicTts != null) return;
        arabicTts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS && arabicTts != null) {
                int langRes = arabicTts.setLanguage(new Locale("ar", "SA"));
                if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                    langRes = arabicTts.setLanguage(new Locale("ar"));
                }
                if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                    arabicTtsFailed = true;
                    event("cahaya:native-tts-done", "unavailable");
                    return;
                }
                arabicTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String utteranceId) {}
                    @Override public void onDone(String utteranceId) { event("cahaya:native-tts-done", "done"); }
                    @Override public void onError(String utteranceId) { event("cahaya:native-tts-done", "error"); }
                });
                arabicTtsReady = true;
                String pendingText = queuedArabicText;
                float pendingRate = queuedArabicRate;
                queuedArabicText = null;
                if (pendingText != null) {
                    arabicTts.setSpeechRate(pendingRate);
                    Bundle params = new Bundle();
                    arabicTts.speak(pendingText, TextToSpeech.QUEUE_FLUSH, params, "iqra_" + System.currentTimeMillis());
                }
            } else {
                arabicTtsFailed = true;
                arabicTtsReady = false;
                event("cahaya:native-tts-done", "unavailable");
            }
        });
    }

    private final class PlayBillingBridge {
        @JavascriptInterface public boolean isAvailable() {
            return trusted();
        }

        @JavascriptInterface public void launchPurchase(String productId, String productType) {
            if (!trusted()) return;
            runOnUiThread(() -> startBillingFlow(productId, "inapp".equals(productType) ? BillingClient.ProductType.INAPP : BillingClient.ProductType.SUBS));
        }

        /** Called only after the backend has verified and credited the purchase. */
        @JavascriptInterface public boolean completePurchase(String productId, String purchaseToken) {
            if (!trusted() || productId == null || productId.isEmpty() || productId.length() > 128
                    || purchaseToken == null || purchaseToken.isEmpty() || purchaseToken.length() > 4096) return false;
            runOnUiThread(() -> finalizeVerifiedPurchase(productId, purchaseToken));
            return true;
        }

        /** Lets JS pull owned purchases after the listener is installed. */
        @JavascriptInterface public void queryPurchases() {
            if (!trusted()) return;
            runOnUiThread(MainActivity.this::reconcileOwnedPurchases);
        }
    }

    /**
     * Native Google sign-in through Credential Manager. This is the only way to
     * reuse the Google account already connected on the Android device; Google
     * blocks OAuth inside embedded WebViews (disallowed_useragent).
     */
    private final class GoogleAuthBridge {
        @JavascriptInterface public boolean isAvailable() {
            return trusted();
        }

        @JavascriptInterface public void signIn(String serverClientId) {
            if (!trusted()) return;
            if (serverClientId == null || serverClientId.isEmpty() || serverClientId.length() > 200) return;
            runOnUiThread(() -> startNativeGoogleSignIn(serverClientId));
        }
    }

    private void emitNativeGoogleAuth(JSONObject payload) {
        event("cahaya:native-google-auth", payload.toString());
    }

    private void emitNativeGoogleAuthError(String status) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("status", status);
            emitNativeGoogleAuth(obj);
        } catch (Exception ignored) {}
    }

    private void startNativeGoogleSignIn(String serverClientId) {
        try {
            GetGoogleIdOption option = new GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(serverClientId)
                .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(option)
                .build();
            CredentialManager.create(this).getCredentialAsync(
                this,
                request,
                null,
                runnable -> runOnUiThread(runnable),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse result) {
                        try {
                            Credential credential = result.getCredential();
                            if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                emitNativeGoogleAuthError("unsupported");
                                return;
                            }
                            GoogleIdTokenCredential googleCredential = GoogleIdTokenCredential.createFrom(credential.getData());
                            JSONObject obj = new JSONObject();
                            obj.put("status", "success");
                            obj.put("idToken", googleCredential.getIdToken());
                            if (googleCredential.getDisplayName() != null) obj.put("displayName", googleCredential.getDisplayName());
                            emitNativeGoogleAuth(obj);
                        } catch (Exception e) {
                            emitNativeGoogleAuthError("invalid_credential");
                        }
                    }

                    @Override public void onError(GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) {
                            emitNativeGoogleAuthError("cancelled");
                        } else if (e instanceof NoCredentialException) {
                            emitNativeGoogleAuthError("no_credential");
                        } else {
                            emitNativeGoogleAuthError("error");
                        }
                    }
                }
            );
        } catch (Exception e) {
            emitNativeGoogleAuthError("error");
        }
    }

    private String inferProductType(Purchase purchase) {
        if (purchase != null && purchase.getProducts() != null && !purchase.getProducts().isEmpty()) {
            String pid = purchase.getProducts().get(0);
            if (pid.startsWith("cahaya_stars_") || "cahaya_pro_lifetime".equals(pid)) {
                return "inapp";
            }
            return "subs";
        }
        return pendingProductType;
    }

    private void finalizeVerifiedPurchase(String productId, String purchaseToken) {
        ensureBillingClient();
        String productType = (productId.startsWith("cahaya_stars_") || "cahaya_pro_lifetime".equals(productId))
            ? BillingClient.ProductType.INAPP
            : BillingClient.ProductType.SUBS;
        Runnable finalize = () -> billingClient.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(productType).build(),
            (result, purchases) -> {
                if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || purchases == null) return;
                for (Purchase purchase : purchases) {
                    if (!purchase.getPurchaseToken().equals(purchaseToken)
                            || !purchase.getProducts().contains(productId)
                            || purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    if (productId.startsWith("cahaya_stars_")) {
                        billingClient.consumeAsync(
                            ConsumeParams.newBuilder().setPurchaseToken(purchaseToken).build(),
                            (consumeResult, token) -> {
                                if (consumeResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                                    Log.e("CahayaBilling", "consumeAsync failed: " + consumeResult.getResponseCode() + " " + consumeResult.getDebugMessage());
                                }
                            }
                        );
                    } else if (!purchase.isAcknowledged()) {
                        billingClient.acknowledgePurchase(
                            AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchaseToken).build(),
                            acknowledgeResult -> {
                                if (acknowledgeResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                                    Log.e("CahayaBilling", "acknowledgePurchase failed: " + acknowledgeResult.getResponseCode() + " " + acknowledgeResult.getDebugMessage());
                                }
                            }
                        );
                    }
                    return;
                }
            }
        );
        if (billingClient.isReady()) {
            finalize.run();
        } else {
            billingClient.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) finalize.run();
                }
                @Override public void onBillingServiceDisconnected() {}
            });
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
            billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                List<ProductDetails> productDetailsList = productDetailsResult != null
                    ? productDetailsResult.getProductDetailsList()
                    : Collections.emptyList();
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK || productDetailsList.isEmpty()) {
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
                QueryPurchasesParams ownedParams = QueryPurchasesParams.newBuilder()
                    .setProductType(productType)
                    .build();
                billingClient.queryPurchasesAsync(ownedParams, (ownedResult, ownedPurchases) -> {
                    if (ownedResult.getResponseCode() == BillingClient.BillingResponseCode.OK && ownedPurchases != null) {
                        for (Purchase owned : ownedPurchases) {
                            if (owned.getProducts().contains(pendingProductId)
                                    && (owned.getPurchaseState() == Purchase.PurchaseState.PURCHASED
                                        || owned.getPurchaseState() == Purchase.PurchaseState.PENDING)) {
                                emitPurchaseResult(owned, inferProductType(owned));
                                return;
                            }
                        }
                    }
                    runOnUiThread(() -> billingClient.launchBillingFlow(MainActivity.this, flowParams));
                });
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
                emitPurchaseResult(p, inferProductType(p));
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

    private void emitPurchaseResult(Purchase purchase, String productType) {
        String productId = !purchase.getProducts().isEmpty() ? purchase.getProducts().get(0) : pendingProductId;
        try {
            JSONObject obj = new JSONObject();
            if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                obj.put("status", "pending");
            } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                obj.put("status", "purchased");
                obj.put("purchaseToken", purchase.getPurchaseToken());
                obj.put("orderId", purchase.getOrderId() != null ? purchase.getOrderId() : "");
            } else {
                return;
            }
            obj.put("productId", productId);
            obj.put("productType", productType);
            billingEvent(obj);
        } catch (Exception ignored) {}
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == 41) {
            event("cahaya:native-notification-permission", ReminderReceiver.permitted(this) ? "granted" : "denied");
            ReminderReceiver.schedule(this);
        } else if (request == 42) {
            PermissionRequest pending = pendingAudioPermission;
            pendingAudioPermission = null;
            if (pending != null) {
                if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                    pending.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pending.deny();
                }
            }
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
        if (handleAuthDeepLink(intent)) return;
        String route = intent.getStringExtra("route");
        if (route != null && !route.isEmpty() && web != null) {
            web.loadUrl(ReminderReceiver.ORIGIN + ReminderReceiver.target(route));
        }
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
        web.addJavascriptInterface(new GoogleAuthBridge(), "AndroidGoogleAuth");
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
            @Override public void onPermissionRequest(final PermissionRequest request) {
                Uri origin = request.getOrigin();
                boolean sameOrigin = origin != null
                    && ReminderReceiver.ORIGIN.equals(origin.getScheme() + "://" + origin.getHost());
                boolean audio = false;
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) audio = true;
                }
                if (!sameOrigin || !audio) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pendingAudioPermission = request;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 42);
                }
            }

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
    @Override protected void onPause() {
        if (arabicTts != null) arabicTts.stop();
        web.onPause();
        super.onPause();
    }
    private void reconcileOwnedPurchases() {
        ensureBillingClient();
        Runnable queryAll = () -> {
            String[] types = new String[]{BillingClient.ProductType.SUBS, BillingClient.ProductType.INAPP};
            for (String type : types) {
                billingClient.queryPurchasesAsync(
                    QueryPurchasesParams.newBuilder().setProductType(type).build(),
                    (result, purchases) -> {
                        if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || purchases == null) return;
                        for (Purchase p : purchases) {
                            if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                            String pid = !p.getProducts().isEmpty() ? p.getProducts().get(0) : "";
                            boolean needsReconcile = pid.startsWith("cahaya_stars_") || !p.isAcknowledged();
                            if (!needsReconcile) continue;
                            try {
                                JSONObject obj = new JSONObject();
                                obj.put("status", "purchased");
                                obj.put("productId", pid);
                                obj.put("productType", BillingClient.ProductType.INAPP.equals(type) ? "inapp" : "subs");
                                obj.put("purchaseToken", p.getPurchaseToken());
                                obj.put("orderId", p.getOrderId() != null ? p.getOrderId() : "");
                                obj.put("reconciled", true);
                                billingEvent(obj);
                            } catch (Exception ignored) {}
                        }
                    }
                );
            }
        };
        if (billingClient.isReady()) {
            queryAll.run();
        } else {
            billingClient.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult result) {
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) queryAll.run();
                }
                @Override public void onBillingServiceDisconnected() {}
            });
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            event("cahaya:native-notification-permission", ReminderReceiver.permitted(this) ? "granted" : "default");
            ReminderReceiver.schedule(this);
            reconcileOwnedPurchases();
        }
    }
    @Override protected void onDestroy() {
        if (arabicTts != null) {
            arabicTts.stop();
            arabicTts.shutdown();
            arabicTts = null;
        }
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
