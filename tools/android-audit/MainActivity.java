package com.cahayatahfidz.audit.gpu;

import android.app.Activity;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.GeolocationPermissions;
import org.json.JSONObject;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Diagnostic build: GPU rendering, isolated app data, no production signing key. */
public final class MainActivity extends Activity {
    private WebView web;
    private GeolocationPermissions.Callback locationCallback;
    private String locationOrigin;
    private boolean trusted() { return web != null && web.getUrl() != null && web.getUrl().startsWith(ReminderReceiver.ORIGIN + "/"); }
    private void event(String name, String value) {
        if(trusted())web.evaluateJavascript("window.dispatchEvent(new CustomEvent("+JSONObject.quote(name)+",{detail:"+JSONObject.quote(value)+"}))",null);
    }
    public final class NotificationBridge {
        @JavascriptInterface public String getNotificationPermission() { return ReminderReceiver.permitted(MainActivity.this)?"granted":"default"; }
        @JavascriptInterface public boolean canScheduleExactAlarms() { return ReminderReceiver.exact(MainActivity.this); }
        @JavascriptInterface public boolean requestNotificationPermission() {
            runOnUiThread(()-> { if(!trusted())return;
                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},41);
                else if(!ReminderReceiver.permitted(MainActivity.this))startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
                else event("cahaya:native-notification-permission","granted");
            }); return true;
        }
        @JavascriptInterface public void openExactAlarmSettings() { runOnUiThread(()->{if(trusted()&&Build.VERSION.SDK_INT>=31)startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}); }
        @JavascriptInterface public boolean scheduleNotifications(String config) {
            if(config==null||config.length()>50000)return false;
            runOnUiThread(()->{if(trusted())try{ReminderReceiver.configure(MainActivity.this,config);}catch(Exception ignored){event("cahaya:native-schedule-error","invalid");}});return true;
        }
        @JavascriptInterface public boolean showNotification(String title,String body,String url,String tag) {
            if(title==null||body==null||title.length()>200||body.length()>2000)return false;
            // Queue on UI thread: WebView.getUrl must never be read from the bridge thread.
            runOnUiThread(()->{if(trusted())ReminderReceiver.show(MainActivity.this,title,body,url,tag,false);});
            return ReminderReceiver.permitted(MainActivity.this);
        }
        @JavascriptInterface public boolean showNotificationWithMode(String title,String body,String url,String tag,boolean sound) {
            if(title==null||body==null||title.length()>200||body.length()>2000)return false;
            runOnUiThread(()->{if(trusted())ReminderReceiver.show(MainActivity.this,title,body,url,tag,sound);});
            return ReminderReceiver.permitted(MainActivity.this);
        }
        @JavascriptInterface public boolean scheduleTestNotification() {
            if(!ReminderReceiver.permitted(MainActivity.this))return false;
            runOnUiThread(()->{if(trusted())ReminderReceiver.arm(MainActivity.this,37,System.currentTimeMillis()+30000,"Uji pengingat latar belakang","Pengingat Android tiba tanpa timer halaman.","/#/ibadah","cahaya-background-test",false);});return true;
        }
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==41){event("cahaya:native-notification-permission",ReminderReceiver.permitted(this)?"granted":"denied");ReminderReceiver.schedule(this);}
        if(request==42&&locationCallback!=null){boolean granted=checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;locationCallback.invoke(locationOrigin,granted,false);locationCallback=null;}
    }
    private boolean handleAuthDeepLink(Intent intent) {
        if (intent == null || web == null) return false;
        Uri data = intent.getData();
        if (data != null && "cahayatahfidz".equals(data.getScheme()) && "auth-callback".equals(data.getHost())) {
            String code = data.getQueryParameter("code");
            if (code != null && !code.isEmpty()) {
                web.loadUrl(ReminderReceiver.ORIGIN + "/?code=" + Uri.encode(code));
                return true;
            }
            String idToken = data.getQueryParameter("id_token");
            if (idToken != null && !idToken.isEmpty()) {
                web.loadUrl(ReminderReceiver.ORIGIN + "/#id_token=" + Uri.encode(idToken));
                return true;
            }
        }
        return false;
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (handleAuthDeepLink(intent)) return;
        // A launcher resume must preserve the current game/WebView. Only an explicit
        // notification destination requests navigation through the existing allowlist.
        String route = intent.getStringExtra("route");
        if (web != null && route != null && !route.trim().isEmpty())
            web.loadUrl(ReminderReceiver.ORIGIN + ReminderReceiver.target(route));
    }
    private FrameLayout root;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUi;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        web = new WebView(this);
        // Keep Android's default hardware-accelerated rendering; never force a software layer.
        WebView.setWebContentsDebuggingEnabled(true);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setUseWideViewPort(true);
        web.getSettings().setLoadWithOverviewMode(false);
        web.getSettings().setSupportZoom(false);
        web.getSettings().setTextZoom(100);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new NotificationBridge(),"AndroidCahayaTahfidz");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                if(!request.isForMainFrame())return false;
                Uri uri=request.getUrl();
                if("https".equals(uri.getScheme())&&"cahayatahfidz.brightacademy.sch.id".equals(uri.getHost()))return false;
                // External authentication/help opens in the browser without exposing the native bridge.
                if("https".equals(uri.getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback) {
                if(!ReminderReceiver.ORIGIN.equals(origin)&&!(ReminderReceiver.ORIGIN+"/").equals(origin)){callback.invoke(origin,false,false);return;}
                if(checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED){callback.invoke(origin,true,false);return;}
                if(locationCallback!=null)locationCallback.invoke(locationOrigin,false,false);
                locationCallback=callback;locationOrigin=origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},42);
            }
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreen != null) { callback.onCustomViewHidden(); return; }
                fullscreen = view;
                fullscreenCallback = callback;
                previousSystemUi = getWindow().getDecorView().getSystemUiVisibility();
                web.setVisibility(View.GONE);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
            @Override public void onHideCustomView() { exitFullscreen(); }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (handleAuthDeepLink(getIntent())) return;
        if (saved == null || web.restoreState(saved) == null)
            web.loadUrl(ReminderReceiver.ORIGIN+ReminderReceiver.target(getIntent().getStringExtra("route")));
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
    @Override protected void onResume() { super.onResume(); if (web != null) { web.onResume(); event("cahaya:native-notification-permission", ReminderReceiver.permitted(this)?"granted":"default"); ReminderReceiver.schedule(this); } }
    @Override protected void onDestroy() {
        exitFullscreen();
        root.removeView(web);
        web.stopLoading();
        web.destroy();
        super.onDestroy();
    }
}
