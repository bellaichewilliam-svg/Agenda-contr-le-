package com.mixo.app;

import android.content.Context;
import android.view.View;
import android.webkit.WebView;

// WebView qui reste « visible » pour la page même quand on sort de l'appli ou que l'écran s'éteint :
// sinon le moteur web met la vidéo YouTube en pause dès que l'appli passe en arrière-plan.
public class KeepWebView extends WebView {
  public KeepWebView(Context c) { super(c); }
  @Override protected void onWindowVisibilityChanged(int visibility) {
    super.onWindowVisibilityChanged(View.VISIBLE);
  }
  @Override public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(true);
  }
}
