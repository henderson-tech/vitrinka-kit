/**
 * Recorder root — mounted ONLY via the env gate in index.tsx.
 *
 * Wraps the app in a capture-phase responder View (design decision): it
 * OBSERVES every touch (coords + current route) and always returns false,
 * never claiming the gesture. The same View is the captureRef target for
 * screenshot keyframes, so shots include sheets/modals rendered inside it.
 *
 * Route awareness comes in through the `route` prop — the package is
 * navigation-agnostic. expo-router apps get theirs from the bundled adapter
 * (`useExpoRouterRecorderRoute`, the `/recorder/expo-router` subpath); any
 * other navigation stack passes `{ pathname, lane }` from its own source.
 * tabId = the lane (tab/section grouping for the journey timeline);
 * tabHost = the full pathname, through the host's `sanitizeUrl` and the
 * redaction engine (`eventRoute`).
 */
import { type ReactNode, useEffect, useRef } from 'react';
import { View } from 'react-native';

import { setSanitizeUrl } from './capture/redact';
import { useRecorderControl } from './control';
import { installBuildDefaults } from './expo-defaults';
import { setShotRoot } from './expo-platform';
import { installRecorder, recordRoute } from './install';
import { installUnauthorizedHandler } from './link';
import { observeTouch, watchAppState } from './native-events';

installBuildDefaults();

/** Where the recorder believes the user is; see the header for the mapping. */
export interface RecorderRoute {
  /** Full pathname, e.g. '/orders/42' — the event's tabHost, once sanitized and redacted. */
  pathname: string;
  /** Timeline lane (tab/section name); defaults to 'root'. */
  lane?: string;
}

/**
 * Expo's DevTools socket is backed by Metro and throws while resolving its
 * connection info in a Release bundle. Keep that bridge out of Release while
 * leaving the recorder itself available in TestFlight-style recorder builds.
 */
function RecorderDevToolsControl() {
  useRecorderControl();
  return null;
}

export function RecorderProvider({
  children,
  route,
  sanitizeUrl,
}: {
  children: ReactNode;
  route?: RecorderRoute;
  sanitizeUrl?: (url: string) => string;
}) {
  // During render, so it is in place before any effect below captures.
  setSanitizeUrl(sanitizeUrl);
  const rootRef = useRef<View | null>(null);
  const pathname = route?.pathname ?? '/';
  const lane = route?.lane ?? 'root';

  useEffect(() => {
    setShotRoot(rootRef);
    // Never uninstalled: a root that remounts (Strict Mode, a keyed layout)
    // must not interrupt the recording or its uploads.
    installRecorder();
    const off401 = installUnauthorizedHandler();
    const offAppState = watchAppState();
    return () => {
      offAppState();
      off401();
    };
  }, []);

  useEffect(() => {
    recordRoute({ pathname, lane });
  }, [pathname, lane]);

  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={observeTouch}
    >
      {__DEV__ ? <RecorderDevToolsControl /> : null}
      {children}
    </View>
  );
}
