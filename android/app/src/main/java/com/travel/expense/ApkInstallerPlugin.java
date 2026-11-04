package com.travel.expense;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * Capacitor 插件：用系统安装器打开已下载的 APK。
 * <p>
 * 前端 {@code appUpdate.ts} 调 {@code ApkInstaller.install({ path })}。
 * Android 7+ 必须经 FileProvider 转成 content://，否则 file:// 会被 FileUriExposedException 拦下。
 * Android 8+ 若未授权「安装未知应用」，先跳设置页并 reject，让用户授权后再点更新。
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

  @PluginMethod
  public void install(PluginCall call) {
    String path = call.getString("path");
    if (path == null || path.trim().isEmpty()) {
      call.reject("path is required");
      return;
    }

    try {
      Uri contentUri;
      String trimmed = path.trim();

      // 已是 content URI（部分下载回调直接给）：无需再包 FileProvider
      if (trimmed.startsWith("content://")) {
        contentUri = Uri.parse(trimmed);
      } else {
        File file;
        if (trimmed.startsWith("file://")) {
          String filePath = Uri.parse(trimmed).getPath();
          if (filePath == null || filePath.isEmpty()) {
            call.reject("invalid file uri: " + trimmed);
            return;
          }
          file = new File(filePath);
        } else {
          // 绝对路径或 Capacitor Filesystem 返回的裸路径
          file = new File(trimmed);
        }

        if (!file.exists() || !file.isFile()) {
          call.reject("APK file not found: " + trimmed);
          return;
        }

        // authority 须与 AndroidManifest FileProvider 一致：${applicationId}.fileprovider
        contentUri =
          FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            file
          );
      }

      // O+：未开「允许安装未知应用」时先引导设置，避免系统静默失败
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
          Intent settingsIntent = new Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + getContext().getPackageName())
          );
          settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          getActivity().startActivity(settingsIntent);
          call.reject("请先允许「安装未知应用」，然后再次点击更新");
          return;
        }
      }

      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      // 授予临时读权限，否则安装器打不开 FileProvider URI
      intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      getActivity().startActivity(intent);
      call.resolve();
    } catch (Exception e) {
      call.reject("安装失败: " + e.getMessage(), e);
    }
  }
}
