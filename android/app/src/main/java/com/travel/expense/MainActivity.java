package com.travel.expense;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Full-bleed WebView so page background paints under the status bar.
 * Inject --sat/--sab (CSS px) for content padding — never use WebView topMargin.
 */
public class MainActivity extends BridgeActivity {
  private static final int PAPER = Color.parseColor("#F5F5F4");
  private int lastTopPx = -1;
  private int lastBottomPx = -1;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(PAPER);
    // HyperOS / Android 10+ may draw a white scrim over transparent bars — disable it
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      getWindow().setStatusBarContrastEnforced(false);
      getWindow().setNavigationBarContrastEnforced(false);
    }

    WindowInsetsControllerCompat bars =
      WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    if (bars != null) {
      bars.setAppearanceLightStatusBars(true);
      bars.setAppearanceLightNavigationBars(true);
    }

    View content = findViewById(android.R.id.content);
    if (content != null) {
      content.setBackgroundColor(PAPER);
    }

    final WebView webView = this.bridge.getWebView();
    webView.setBackgroundColor(PAPER);
    if (webView.getLayoutParams() instanceof android.view.ViewGroup.MarginLayoutParams) {
      android.view.ViewGroup.MarginLayoutParams lp =
        (android.view.ViewGroup.MarginLayoutParams) webView.getLayoutParams();
      if (lp.topMargin != 0) {
        lp.topMargin = 0;
        webView.setLayoutParams(lp);
      }
    }
    webView.setPadding(0, 0, 0, 0);

    ViewCompat.setOnApplyWindowInsetsListener(
      webView,
      (v, windowInsets) -> {
        Insets sys = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
        lastTopPx = sys.top;
        lastBottomPx = sys.bottom;
        injectCssVars((WebView) v, sys.top, sys.bottom);
        return windowInsets;
      }
    );
    ViewCompat.requestApplyInsets(webView);

    // Capgo / late document: keep re-injecting until HTML is ready
    final int[] delays = { 200, 600, 1200, 2500, 5000 };
    for (int delay : delays) {
      webView.postDelayed(
        () -> {
          if (lastTopPx >= 0) {
            injectCssVars(webView, lastTopPx, lastBottomPx);
          } else {
            ViewCompat.requestApplyInsets(webView);
          }
        },
        delay
      );
    }
  }

  private static void injectCssVars(WebView webView, int topPx, int bottomPx) {
    float density = webView.getResources().getDisplayMetrics().density;
    if (density <= 0f) {
      density = 3f;
    }
    // Exact status bar height in CSS px (no extra trim — avoid overlapping icons)
    int safeTop = topPx > 0 ? topPx : Math.round(density * 28f);
    int safeBottom = Math.max(bottomPx, 0);
    float topCss = safeTop / density;
    float bottomCss = safeBottom / density;
    // Prefer a real <style> tag — survives some Capgo document swaps better than only inline props
    String js =
      "(function(){"
        + "var top='"
        + topCss
        + "px', bot='"
        + bottomCss
        + "px';"
        + "var r=document.documentElement;"
        + "if(r&&r.style){r.style.setProperty('--sat',top);r.style.setProperty('--sab',bot);}"
        + "var s=document.getElementById('shilv-safe-area');"
        + "if(!s){s=document.createElement('style');s.id='shilv-safe-area';"
        + "(document.head||document.documentElement).appendChild(s);}"
        + "s.textContent=':root{--sat:'+top+'!important;--sab:'+bot+'!important;}';"
        + "})();";
    webView.evaluateJavascript(js, null);
  }
}
