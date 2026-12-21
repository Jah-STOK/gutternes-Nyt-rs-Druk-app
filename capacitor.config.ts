import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dk.gutternes.nytaar',
  appName: 'Gutternes Nytår',
  webDir: 'dist',
  backgroundColor: '#120a2e',
  plugins: {
    SplashScreen: { launchShowDuration: 600, backgroundColor: '#120a2e', showSpinner: false },
  },
};

export default config;
