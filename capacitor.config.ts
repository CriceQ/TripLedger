import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.travel.expense',
  appName: '拾旅',
  webDir: 'dist',
  android: {
    webContentsDebuggingEnabled: true,
    // WebView is https://localhost by default; allow HTTP PocketBase until public HTTPS is reachable from mobile.
    allowMixedContent: true,
  },
  server: {
    // Avoid mixed-content block: page and API both use cleartext.
    androidScheme: 'http',
    cleartext: true,
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: true,
      // Phone currently cannot complete TLS to lzcirce.xyz:443 (RST). Keep HTTP update channel.
      updateUrl: 'http://120.77.250.125/updates/api',
      statsUrl: '',
      httpsOnly: false,
      appId: 'com.travel.expense',
    },
  },
};

export default config;
