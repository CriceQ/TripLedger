package com.travel.expense;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;

/**
 * Capacitor 插件：用系统安装器打开已下载的 APK。
 * <p>
 * 前端 {@code appUpdate.ts} 调 {@code ApkInstaller.install({ path })}。
 * Android 7+ 必须经 FileProvider 转成 content://。
 * 小米 / HyperOS 对应用私有 cache 的 content URI 解析常失败（错误 33 packageInfo is null），
 * 因此安装前把 APK 拷到 {@code externalFiles/updates/}，并对所有可响应的安装器显式 grant 读权限。
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

  private static final long MIN_APK_BYTES = 1024L * 1024L; // 过小基本是坏包/HTML

  @PluginMethod
  public void install(PluginCall call) {
    String path = call.getString("path");
    if (path == null || path.trim().isEmpty()) {
      call.reject("path is required");
      return;
    }

    try {
      File source = resolveFile(path.trim());
      if (source == null || !source.exists() || !source.isFile()) {
        call.reject("APK file not found: " + path);
        return;
      }
      if (source.length() < MIN_APK_BYTES) {
        call.reject("安装包不完整（" + source.length() + " 字节），请重新下载");
        return;
      }
      if (!looksLikeZipApk(source)) {
        call.reject("安装包损坏或不是有效 APK，请重新下载");
        return;
      }

      // 拷到应用外部私有目录：小米扫包更稳，也避免 cache 被系统清掉半截
      File installFile = copyToExternalUpdates(source);

      Uri contentUri =
        FileProvider.getUriForFile(
          getContext(),
          getContext().getPackageName() + ".fileprovider",
          installFile
        );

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
      intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

      // 给所有能装包的 Activity 显式授权（小米安装器不吃仅 Intent flag 的情况）
      List<ResolveInfo> resInfoList =
        getContext()
          .getPackageManager()
          .queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY);
      for (ResolveInfo resolveInfo : resInfoList) {
        String packageName = resolveInfo.activityInfo.packageName;
        getContext()
          .grantUriPermission(
            packageName,
            contentUri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION
          );
      }

      getActivity().startActivity(intent);
      call.resolve();
    } catch (Exception e) {
      call.reject("安装失败: " + e.getMessage(), e);
    }
  }

  /** 把 file://、裸路径解析成 File；content:// 不支持直接 File 化时返回 null。 */
  private File resolveFile(String trimmed) {
    if (trimmed.startsWith("content://")) {
      // Capacitor 下载回调偶发 content URI：复制到临时文件再装
      try {
        File tmp = new File(getContext().getCacheDir(), "apk-from-content.apk");
        try (
          java.io.InputStream in = getContext()
            .getContentResolver()
            .openInputStream(Uri.parse(trimmed));
          FileOutputStream out = new FileOutputStream(tmp)
        ) {
          if (in == null) return null;
          byte[] buf = new byte[8192];
          int n;
          while ((n = in.read(buf)) >= 0) {
            out.write(buf, 0, n);
          }
        }
        return tmp;
      } catch (IOException e) {
        return null;
      }
    }
    if (trimmed.startsWith("file://")) {
      String filePath = Uri.parse(trimmed).getPath();
      if (filePath == null || filePath.isEmpty()) return null;
      return new File(filePath);
    }
    return new File(trimmed);
  }

  private File copyToExternalUpdates(File source) throws IOException {
    File dir = new File(getContext().getExternalFilesDir(null), "updates");
    if (!dir.exists() && !dir.mkdirs()) {
      throw new IOException("无法创建 updates 目录");
    }
    File dest = new File(dir, source.getName());
    // 同名且大小一致则跳过拷贝
    if (dest.exists() && dest.length() == source.length()) {
      return dest;
    }
    try (
      FileInputStream in = new FileInputStream(source);
      FileOutputStream out = new FileOutputStream(dest)
    ) {
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) >= 0) {
        out.write(buf, 0, n);
      }
      out.getFD().sync();
    }
    if (dest.length() != source.length()) {
      // noinspection ResultOfMethodCallIgnored
      dest.delete();
      throw new IOException("拷贝安装包不完整");
    }
    return dest;
  }

  /** APK 本质是 ZIP：魔数 PK\\x03\\x04 / PK\\x05\\x06 / PK\\x07\\x08 */
  private boolean looksLikeZipApk(File file) {
    try (FileInputStream in = new FileInputStream(file)) {
      byte[] magic = new byte[4];
      if (in.read(magic) < 2) return false;
      return magic[0] == 'P' && magic[1] == 'K';
    } catch (IOException e) {
      return false;
    }
  }
}
