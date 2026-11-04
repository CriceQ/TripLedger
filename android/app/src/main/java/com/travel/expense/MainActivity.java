package com.travel.expense;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * 主 Activity：全出血 WebView + 向页面注入安全区 CSS 变量。
 * <p>
 * 背景：Android 15 / 部分 HyperOS 上 {@code env(safe-area-inset-*)} 为 0，
 * 若用 WebView topMargin 顶开状态栏，页面底色无法延伸到刘海，会出现色差缝。
 * 做法：{@code decorFitsSystemWindows=false}，状态栏透明，把 inset 像素换算成 CSS px
 * 写入 {@code --sat/--sab}，由前端 padding 自己留白。
 */
public class MainActivity extends BridgeActivity {
  /** 与前端纸色 #f5f5f4 一致 */
  private static final int PAPER = Color.parseColor("#F5F5F4");
  private int lastTopPx = -1;
  private int lastBottomPx = -1;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    // 须在 super 之前注册，Capacitor 才能暴露给 JS
    registerPlugin(ApkInstallerPlugin.class);
    super.onCreate(savedInstanceState);

    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(PAPER);
    // HyperOS / Android 10+ 可能在透明栏上叠白色对比遮罩，关掉以免发灰
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      getWindow().setStatusBarContrastEnforced(false);
      getWindow().setNavigationBarContrastEnforced(false);
    }

    WindowInsetsControllerCompat bars =
      WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    if (bars != null) {
      // 浅色底 → 深色状态栏图标
      bars.setAppearanceLightStatusBars(true);
      bars.setAppearanceLightNavigationBars(true);
    }

    View content = findViewById(android.R.id.content);
    if (content != null) {
      content.setBackgroundColor(PAPER);
    }

    final WebView webView = this.bridge.getWebView();
    webView.setBackgroundColor(PAPER);
    // Capacitor 默认可能给 WebView 顶 margin，清零以免双重留白
    if (webView.getLayoutParams() instanceof android.view.ViewGroup.MarginLayoutParams) {
      android.view.ViewGroup.MarginLayoutParams lp =
        (android.view.ViewGroup.MarginLayoutParams) webView.getLayoutParams();
      if (lp.topMargin != 0) {
        lp.topMargin = 0;
        webView.setLayoutParams(lp);
      }
    }
    webView.setPadding(0, 0, 0, 0);

    // 关掉系统选区 ActionMode（复制/分享/全选），改由前端 SelectionCopyMenu 承接。
    // 反射调用：当前编译 classpath 上 View 可能无对应符号，运行时 API 24+ 仍可用。
    suppressNativeTextSelectionMenu(webView);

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

    // SPA 冷启动 HTML 未就绪时注入会丢：延迟多拍重注，直到 document 可用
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

  /**
   * 抑制 WebView 文本选区的系统 ActionMode 菜单。
   * onCreate 返回 false = 不进入系统菜单；选区本身仍由 WebView 处理。
   */
  private static void suppressNativeTextSelectionMenu(View host) {
    ActionMode.Callback callback =
      new ActionMode.Callback() {
        @Override
        public boolean onCreateActionMode(ActionMode mode, Menu menu) {
          return false;
        }

        @Override
        public boolean onPrepareActionMode(ActionMode mode, Menu menu) {
          return false;
        }

        @Override
        public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
          return false;
        }

        @Override
        public void onDestroyActionMode(ActionMode mode) {}
      };
    try {
      View.class
        .getMethod("setCustomSelectionActionModeCallback", ActionMode.Callback.class)
        .invoke(host, callback);
    } catch (ReflectiveOperationException ignored) {
      // 编译/运行环境无此 API 时忽略，前端气泡仍可用
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      try {
        View.class
          .getMethod("setCustomInsertionActionModeCallback", ActionMode.Callback.class)
          .invoke(host, callback);
      } catch (ReflectiveOperationException ignored) {
        // 同上
      }
    }
  }

  /**
   * 把系统栏物理像素换算成 CSS px，写入 --sat/--sab。
   * 同时写 style 属性与 {@code <style id="shilv-safe-area">}，后者更抗被框架清掉。
   */
  private static void injectCssVars(WebView webView, int topPx, int bottomPx) {
    float density = webView.getResources().getDisplayMetrics().density;
    if (density <= 0f) {
      // 极端机型 density 异常：按常见 xxhdpi 估，避免除零
      density = 3f;
    }
    // top 为 0 时兜底约 28dp，避免内容顶到状态栏图标；不加额外 trim，防止裁切
    int safeTop = topPx > 0 ? topPx : Math.round(density * 28f);
    int safeBottom = Math.max(bottomPx, 0);
    float topCss = safeTop / density;
    float bottomCss = safeBottom / density;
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
