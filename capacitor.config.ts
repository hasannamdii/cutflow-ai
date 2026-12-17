import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cutflow.ai',
  appName: 'CutFlow AI',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
