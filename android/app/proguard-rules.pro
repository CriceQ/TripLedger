# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# —— Capacitor / Cordova / WebView（官方推荐基础 keep，防 Bridge 与插件被裁掉）——
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class org.apache.cordova.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn com.capacitorjs.**
-dontwarn org.apache.cordova.**

# JS ↔ Native 桥：保留标注了 JavascriptInterface 的方法
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# WebViewClient 回调勿混淆，避免导航/错误处理失效
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(android.webkit.WebView, java.lang.String, android.graphics.Bitmap);
    public boolean *(android.webkit.WebView, java.lang.String);
}
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(android.webkit.WebView, java.lang.String);
}

# 保留行号便于正式包崩溃堆栈还原（可选但推荐）
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
