package com.mixo.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

// Mixo : le site https://mixo-app.vercel.app dans une vraie appli.
// La page n'est jamais mise en pause quand on sort de l'appli : la musique continue (service PlayerService).
public class MainActivity extends Activity {
  static final String HOME = "https://mixo-app.vercel.app/";
  static MainActivity current;
  WebView web;
  FrameLayout root;
  View fullView;
  WebChromeClient.CustomViewCallback fullCb;
  android.webkit.PermissionRequest micAsk;
  android.webkit.ValueCallback<Uri[]> fileCb;

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    current = this;
    root = new FrameLayout(this);
    root.setBackgroundColor(0xFF0B0B0E);
    web = new KeepWebView(this);
    root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    setContentView(root);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setLoadWithOverviewMode(true);
    s.setUseWideViewPort(true);
    s.setSupportZoom(false);
    s.setTextZoom(100); // même rendu que dans le navigateur (sinon la taille de police du téléphone coupe icônes et textes)
    s.setUserAgentString(s.getUserAgentString() + " MixoApp/" + BuildConfigLite.VERSION);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
    web.addJavascriptInterface(new Bridge(), "MixoApp");

    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        String host = u.getHost() == null ? "" : u.getHost();
        String sch = u.getScheme() == null ? "" : u.getScheme();
        // lien spécial (intent://, market://…) : jamais affiché dans l'appli
        if (!sch.equals("http") && !sch.equals("https")) {
          if (sch.equals("intent")) {
            try {
              Intent it = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
              if (getPackageName().equals(it.getPackage()) || it.getPackage() != null && it.getPackage().contains("brave")) return true;
              startActivity(it);
            } catch (Exception e) { }
            return true;
          }
          openOutside(u);
          return true;
        }
        // connexion Google : Google refuse les connexions dans une appli, on la fait dans Chrome
        if (host.equals("mixo-app.vercel.app") && "/api/login".equals(u.getPath())) {
          Uri.Builder nb = u.buildUpon();
          if (u.getQueryParameter("app") == null) nb.appendQueryParameter("app", "1");
          openOutside(nb.build());
          return true;
        }
        // nouvelle version de l'appli : téléchargée par le navigateur du téléphone
        if (u.getPath() != null && u.getPath().endsWith(".apk")) { downloadApk(u); return true; }
        if (host.equals("mixo-app.vercel.app")) return false;
        if (!r.isForMainFrame()) return false;
        openOutside(u);
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      // micro du studio : demandé au moment où on s'en sert, et seulement pour Mixo
      @Override public void onPermissionRequest(android.webkit.PermissionRequest r) {
        runOnUiThread(() -> {
          boolean mic = java.util.Arrays.asList(r.getResources()).contains(android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE);
          if (!mic || !"mixo-app.vercel.app".equals(r.getOrigin().getHost())) { r.deny(); return; }
          if (checkSelfPermission("android.permission.RECORD_AUDIO") == android.content.pm.PackageManager.PERMISSION_GRANTED) { r.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE}); return; }
          if (micAsk != null) micAsk.deny();
          micAsk = r; requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, 2);
        });
      }
      // choisir une chanson du téléphone
      @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        String type = "*/*"; for (String a : p.getAcceptTypes()) if (a.startsWith("audio/") || a.startsWith("image/")) { type = a; break; }
        try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type), 3); return true; }
        catch (Exception e) { fileCb = null; return false; }
      }
      // plein écran de la vidéo
      @Override public void onShowCustomView(View view, CustomViewCallback cb) {
        if (fullView != null) { cb.onCustomViewHidden(); return; }
        fullView = view; fullCb = cb;
        root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setVisibility(View.GONE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
      }
      @Override public void onHideCustomView() {
        if (fullView == null) return;
        root.removeView(fullView); fullView = null;
        web.setVisibility(View.VISIBLE);
        applyBars();
        if (fullCb != null) fullCb.onCustomViewHidden();
        fullCb = null;
      }
    });

    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    if (!handle(getIntent())) web.loadUrl(HOME);
  }

  // nouvelle version de l'appli : téléchargée par le téléphone, une notification « Téléchargement terminé » permet de l'installer
  @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
    super.onRequestPermissionsResult(code, perms, res);
    if (code != 2 || micAsk == null) return;
    if (res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) micAsk.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else micAsk.deny();
    micAsk = null;
  }
  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != 3 || fileCb == null) return;
    fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data)); fileCb = null;
  }

  void downloadApk(Uri u) {
    try {
      android.app.DownloadManager dm = (android.app.DownloadManager) getSystemService(DOWNLOAD_SERVICE);
      android.app.DownloadManager.Request r = new android.app.DownloadManager.Request(u)
          .setTitle("Mixo")
          .setDescription("Nouvelle version de l'appli")
          .setMimeType("application/vnd.android.package-archive")
          .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS, "Mixo-" + System.currentTimeMillis() + ".apk");
      dm.enqueue(r);
      android.widget.Toast.makeText(this, "Téléchargement de la nouvelle version… Appuyez sur la notification pour l'installer.", android.widget.Toast.LENGTH_LONG).show();
    } catch (Exception e) { openOutside(u); }
  }

  void openOutside(Uri u) {
    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
  }

  // retour de la connexion Google (mixo://auth?t=…) ou lien Mixo partagé
  boolean handle(Intent i) {
    // chanson partagée vers Mixo (Shazam, recherche de chanson Google/Samsung…)
    if (i != null && Intent.ACTION_SEND.equals(i.getAction())) {
      String txt = i.getStringExtra(Intent.EXTRA_TEXT);
      String sub = i.getStringExtra(Intent.EXTRA_SUBJECT);
      if (txt == null) txt = sub;
      if (txt != null) {
        final String js = "window.appShared ? appShared(" + org.json.JSONObject.quote(txt) + ") : localStorage.setItem('mixo.pendingShare', " + org.json.JSONObject.quote(org.json.JSONObject.quote(txt)) + ")";
        if (web.getUrl() == null) { web.loadUrl(HOME); web.postDelayed(() -> web.evaluateJavascript(js, null), 4000); }
        else web.evaluateJavascript(js, null);
        return true;
      }
    }
    if (i == null || i.getData() == null) return false;
    Uri d = i.getData();
    if ("mixo".equals(d.getScheme()) && "auth".equals(d.getHost())) {
      String t = d.getQueryParameter("t");
      if (t != null) { web.loadUrl(HOME + "api/token?claim=" + Uri.encode(t)); return true; }
    }
    if ("https".equals(d.getScheme()) && "mixo-app.vercel.app".equals(d.getHost())) { web.loadUrl(d.toString()); return true; }
    return false;
  }

  // le téléphone tourné en paysage : on cache les barres du téléphone (la vidéo prend tout l'écran, voir app.css)
  void applyBars() {
    boolean land = getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
    getWindow().getDecorView().setSystemUiVisibility(land || fullView != null
        ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        : 0);
  }
  @Override public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); applyBars(); }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); handle(i); }

  // on ne met JAMAIS la page en pause : la musique doit continuer appli fermée ou écran éteint
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); web.evaluateJavascript("window.appResume && appResume()", null); } // à chaque retour dans l'appli : nouvelle version ?

  @Override public void onBackPressed() {
    if (fullView != null) { WebChromeClient wc = web.getWebChromeClient(); if (wc != null) wc.onHideCustomView(); return; }
    if (web.canGoBack()) { web.goBack(); return; }
    moveTaskToBack(true); // on garde l'appli (et la musique) en vie
  }

  @Override protected void onDestroy() {
    if (current == this) current = null;
    stopService(new Intent(this, PlayerService.class));
    web.destroy();
    super.onDestroy();
  }

  // ordre venant de l'écran verrouillé / de la notification : next, prev, toggle, play, pause
  static void command(String c) {
    MainActivity a = current;
    if (a == null || a.web == null) return;
    a.runOnUiThread(() -> a.web.evaluateJavascript("window.appCmd && appCmd('" + c + "')", null));
  }

  static void seek(long ms) {
    MainActivity a = current;
    if (a == null || a.web == null) return;
    a.runOnUiThread(() -> a.web.evaluateJavascript("window.appSeek && appSeek(" + ms + ")", null));
  }

  // la page dit ce qui joue
  class Bridge {
    // « Reconnaître » : Shazam s'il est installé, sinon la recherche de chanson du téléphone
    @JavascriptInterface public String recognize() {
      for (String pkg : new String[]{"com.shazam.android", "com.shazam.encore.android"}) {
        Intent sh = getPackageManager().getLaunchIntentForPackage(pkg);
        if (sh != null) { sh.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); try { startActivity(sh); return "shazam"; } catch (Exception e) { } }
      }
      try { Intent g = new Intent("com.google.android.googlequicksearchbox.MUSIC_SEARCH"); g.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(g); return "google"; } catch (Exception e) { }
      return "none";
    }
    // garde un accompagnement en fichier audio, dans Téléchargements (envoyé morceau par morceau)
    @JavascriptInterface public boolean saveFile(String id, String name, String b64, boolean last) {
      if (!id.matches("[0-9]{1,20}")) return false;
      java.io.File f = new java.io.File(getCacheDir(), "x" + id + ".wav");
      try {
        if (f.length() > 200L * 1024 * 1024) { f.delete(); return false; }
        try (java.io.FileOutputStream o = new java.io.FileOutputStream(f, true)) { o.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT)); }
        if (!last) return true;
        String n = name.replaceAll("[\\\\/:*?\"<>|]", " ").trim(); if (!n.endsWith(".wav")) n += ".wav";
        java.io.OutputStream out;
        if (Build.VERSION.SDK_INT >= 29) {
          android.content.ContentValues v = new android.content.ContentValues();
          v.put("_display_name", n); v.put("mime_type", "audio/wav"); v.put("relative_path", "Download/Mixo");
          Uri u = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
          if (u == null) return false; out = getContentResolver().openOutputStream(u);
        } else out = new java.io.FileOutputStream(new java.io.File(getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS), n));
        try (java.io.OutputStream o = out; java.io.FileInputStream i = new java.io.FileInputStream(f)) { byte[] b = new byte[65536]; int k; while ((k = i.read(b)) > 0) o.write(b, 0, k); }
        f.delete(); return true;
      } catch (Exception e) { f.delete(); return false; }
    }
    @JavascriptInterface public void pos(long pos, long dur, boolean playing) {
      PlayerService ps = PlayerService.instance;
      if (ps != null) runOnUiThread(() -> ps.position(pos, dur, playing));
    }
    @JavascriptInterface public void state(String json) {
      try {
        JSONObject o = new JSONObject(json);
        Intent i = new Intent(MainActivity.this, PlayerService.class);
        i.setAction(PlayerService.ACTION_STATE);
        i.putExtra("title", o.optString("title"));
        i.putExtra("artist", o.optString("artist"));
        i.putExtra("art", o.optString("art"));
        i.putExtra("playing", o.optBoolean("playing"));
        // service déjà lancé : on le met à jour directement (Android interdit de relancer un service depuis l'arrière-plan)
        PlayerService ps = PlayerService.instance;
        if (ps != null) { runOnUiThread(() -> ps.onStartCommand(i, 0, 0)); return; }
        if (!o.optBoolean("playing")) return;
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
      } catch (Exception e) { }
    }
  }
}
