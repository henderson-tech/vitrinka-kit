/**
 * What the env-gated entry runs on: the values the build baked and the Expo
 * platform. Its modules call this when they load, and a host's own
 * configuration always wins.
 *
 * `babel-preset-expo` inlines `process.env.EXPO_PUBLIC_*` only when it is
 * written out like this.
 *
 * `EXPO_PUBLIC_VITRINKA_APP_ID` wins over the bundle id, which cannot identify
 * every lane: a TestFlight-style profile may deliberately build the PRODUCTION
 * bundle id (it wants the prod identity + associated domains) — and that is
 * also the real store app's id, so its sessions would be indistinguishable from
 * a production build's. Such a profile names its own (e.g.
 * `com.example.app.testflight`).
 */
import { bakeRecorderConfig } from './config';
import { expoRecorderPlatform } from './expo-platform';
import { configureRecorderPlatform, recorderPlatform } from './platform';

export function installBuildDefaults(): void {
  bakeRecorderConfig({
    url: process.env.EXPO_PUBLIC_VITRINKA_URL ?? '',
    token: process.env.EXPO_PUBLIC_VITRINKA_TOKEN ?? '',
  });
  if (recorderPlatform()) return;
  const platform = expoRecorderPlatform({ capture: 'root' });
  const id = process.env.EXPO_PUBLIC_VITRINKA_APP_ID || platform.app.id;
  configureRecorderPlatform({ ...platform, app: { ...platform.app, id } });
}
