/**
 * The React Native recorder, driven by its host app —
 * `@vitrinka/expo/recorder/host`.
 *
 * For an app that ships the recorder in production on purpose and starts and
 * stops it from its own UI: no build-time env, no device link, no idle puck,
 * no alerts, no English. It is outside the env gate, and outside
 * `withRecorderStrip`: that redirects the gate's three specifiers, so nothing
 * reachable from here may import one of them by that name (a test walks it).
 *
 *   configureRecorderPlatform(expoRecorderPlatform());
 *   configureRecorder({ url, project });
 *
 *   <RecorderRoot active={recording}>
 *     <App />
 *     <RecorderPill labels={labels} onStop={stop} />
 *   </RecorderRoot>
 */
import { type ReactNode, useEffect, useRef } from 'react';
import { View } from 'react-native';

import { setShotRoot } from '../expo-platform';
import { AnnotateOverlay } from '../hud/AnnotateOverlay';
import type { RecorderLabels } from '../hud/labels';
import { RecorderHud } from '../hud/RecorderHud';
import { installRecorder } from '../install';
import { observeTouch, watchAppState } from '../native-events';

export * from '../core';
export { expoRecorderPlatform } from '../expo-platform';
export type { RecorderLabels } from '../hud/labels';

/**
 * Wrap the app root and keep it mounted: `active` turns capture on and off
 * without remounting anything under it. Inactive, it is a plain flex view.
 * Report navigation with `recordRoute`.
 */
export function RecorderRoot({ active, children }: { active: boolean; children: ReactNode }) {
  const rootRef = useRef<View | null>(null);
  useEffect(() => {
    if (!active) return;
    setShotRoot(rootRef);
    const uninstall = installRecorder();
    const offAppState = watchAppState();
    return () => {
      offAppState();
      uninstall();
    };
  }, [active]);
  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={active ? observeTouch : undefined}
    >
      {children}
    </View>
  );
}

/**
 * The recording HUD and its annotate overlay; renders nothing while nothing
 * records. Mount it inside `RecorderRoot`, after the navigator, under a
 * `SafeAreaProvider` and a `KeyboardProvider`.
 */
export function RecorderPill({
  labels,
  onStop,
  topInset,
  bottomInset,
  keyboardInset,
}: {
  labels: RecorderLabels;
  /**
   * Stop was pressed: call `stopSession()` and say what came of it, or ask
   * first. Return the promise and the controls stay disabled until it settles.
   */
  onStop: () => void | Promise<void>;
  /** Points from the window's top the pill keeps clear, when more than the safe area (a header). */
  topInset?: number;
  /**
   * Points from the window's bottom the pill keeps clear, when more than the safe area (a tab
   * bar). The sheets it opens lie over that space, as an app's own would.
   */
  bottomInset?: number;
  /** Points the pill keeps clear above an open keyboard (an input bar that rises with it). */
  keyboardInset?: number;
}) {
  return (
    <>
      <AnnotateOverlay labels={labels} topInset={topInset} />
      <RecorderHud labels={labels} onStop={onStop} topInset={topInset} bottomInset={bottomInset} keyboardInset={keyboardInset} />
    </>
  );
}
