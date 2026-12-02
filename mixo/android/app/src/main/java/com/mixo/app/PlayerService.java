package com.mixo.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// Service « lecture en cours » : garde Mixo en vie appli fermée / écran éteint,
// et affiche le titre avec précédent / pause / suivant (notification, écran verrouillé, casque Bluetooth).
public class PlayerService extends Service {
  static final String ACTION_STATE = "com.mixo.app.STATE";
  static final String CH = "lecture";
  static PlayerService instance;
  MediaSession session;
  PowerManager.WakeLock wake;
  WifiManager.WifiLock wifi;
  String title = "Mixo", artist = "", art = "";
  boolean playing = false;
  long posMs = PlaybackState.PLAYBACK_POSITION_UNKNOWN, durMs = 0;
  Bitmap cover;
  String coverFor = "";

  @Override public void onCreate() {
    super.onCreate();
    instance = this;
    NotificationManager nm = getSystemService(NotificationManager.class);
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel c = new NotificationChannel(CH, "Lecture", NotificationManager.IMPORTANCE_LOW);
      c.setShowBadge(false);
      nm.createNotificationChannel(c);
    }
    session = new MediaSession(this, "Mixo");
    session.setCallback(new MediaSession.Callback() {
      @Override public void onPlay() { MainActivity.command("play"); }
      @Override public void onPause() { MainActivity.command("pause"); }
      @Override public void onSkipToNext() { MainActivity.command("next"); }
      @Override public void onSkipToPrevious() { MainActivity.command("prev"); }
      @Override public void onStop() { MainActivity.command("pause"); }
      @Override public void onSeekTo(long pos) { posMs = pos; pushState(); MainActivity.seek(pos); }
    });
    session.setActive(true);
    PowerManager pm = getSystemService(PowerManager.class);
    wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mixo:lecture");
    WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    if (wm != null) wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "mixo:lecture");
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (i != null && ACTION_STATE.equals(i.getAction())) {
      String nt = i.getStringExtra("title"); if (nt == null || nt.isEmpty()) nt = "Mixo";
      if (!nt.equals(title)) { posMs = 0; durMs = 0; } // nouveau titre : la barre repart de zéro
      title = nt;
      artist = i.getStringExtra("artist"); if (artist == null) artist = "";
      art = i.getStringExtra("art"); if (art == null) art = "";
      playing = i.getBooleanExtra("playing", false);
    }
    show();
    locks(playing);
    if (!art.isEmpty() && !art.equals(coverFor)) loadCover(art);
    return START_STICKY;
  }

  void locks(boolean on) {
    try {
      if (on) { if (!wake.isHeld()) wake.acquire(); if (wifi != null && !wifi.isHeld()) wifi.acquire(); }
      else { if (wake.isHeld()) wake.release(); if (wifi != null && wifi.isHeld()) wifi.release(); }
    } catch (Exception e) { }
  }

  void loadCover(String url) {
    coverFor = url;
    new Thread(() -> {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(8000);
        try (InputStream in = c.getInputStream()) {
          Bitmap b = BitmapFactory.decodeStream(in);
          if (b != null && url.equals(coverFor)) { cover = b; show(); }
        }
      } catch (Exception e) { }
    }).start();
  }

  PendingIntent btn(String c, int code) {
    Intent i = new Intent(this, Buttons.class).setAction(c);
    return PendingIntent.getBroadcast(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  synchronized void show() {
    MediaMetadata.Builder m = new MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, title)
        .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
        .putString(MediaMetadata.METADATA_KEY_ALBUM, "Mixo");
    if (cover != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
    if (durMs > 0) m.putLong(MediaMetadata.METADATA_KEY_DURATION, durMs);
    session.setMetadata(m.build());
    pushState();

    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent openPi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder n = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
    n.setSmallIcon(R.drawable.ic_note)
        .setContentTitle(title)
        .setContentText(artist)
        .setContentIntent(openPi)
        .setOngoing(playing)
        .setShowWhen(false)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .addAction(new Notification.Action.Builder(R.drawable.ic_prev, "Précédent", btn("prev", 1)).build())
        .addAction(new Notification.Action.Builder(playing ? R.drawable.ic_pause : R.drawable.ic_play, playing ? "Pause" : "Lecture", btn("toggle", 2)).build())
        .addAction(new Notification.Action.Builder(R.drawable.ic_next, "Suivant", btn("next", 3)).build())
        .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
    if (cover != null) n.setLargeIcon(cover);
    Notification note = n.build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(7, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
    else startForeground(7, note);
  }

  // barre de progression (notification, écran verrouillé) : Android la fait avancer tout seul entre deux mises à jour
  void pushState() {
    session.setPlaybackState(new PlaybackState.Builder()
        .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO)
        .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, posMs, playing ? 1f : 0f)
        .build());
  }
  void position(long pos, long dur, boolean isPlaying) {
    boolean durChanged = dur > 0 && Math.abs(dur - durMs) > 1500;
    posMs = pos; playing = isPlaying;
    if (dur > 0) durMs = dur;
    if (durChanged) show(); else pushState();
  }

  @Override public void onTaskRemoved(Intent root) {
    // appli balayée depuis les applis récentes : on arrête tout
    locks(false); stopForeground(true); stopSelf();
  }

  @Override public void onDestroy() {
    if (instance == this) instance = null;
    locks(false);
    session.release();
    super.onDestroy();
  }

  @Override public IBinder onBind(Intent i) { return null; }

  // boutons de la notification
  public static class Buttons extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { if (i.getAction() != null) MainActivity.command(i.getAction()); }
  }
}
