/**
 * The env-gated entry's pill: ./RecorderHud plus the idle puck, for builds
 * whose tester links the device and starts the recording from the HUD itself.
 *
 *   puck — idle: a 32pt glass circle; hollow ring = not linked (tap links),
 *          muted dot = ready (tap records); long-press opens the menu
 *          (unlink, move to)
 *
 * Tooling for testers — untranslated strings (never ships; the i18n law covers
 * product UI).
 */
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { hasEnvToken, vitrinkaLinked } from '../api';
import { installBuildDefaults } from '../expo-defaults';
import { type DeviceLink, forgetLink, linkDevice, LinkExpired } from '../link';
import { startSession, stopSession } from '../session';
import { currentRoute } from '../state';
import { X } from './icons';
import { ENGLISH } from './labels';
import { EDGE, FG, FG2, H, type HudExtras, MenuRow, REC, RecorderHud, SheetHead, styles } from './RecorderHud';

installBuildDefaults();

const TITLE = 'Vitrinka recorder';

function messageOf(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

async function onStop(): Promise<void> {
  try {
    const done = await stopSession();
    if (done?.board?.url) Alert.alert(TITLE, `Session saved\n${done.board.url}`);
  } catch (e) {
    Alert.alert(TITLE, messageOf(e));
  }
}

export function RecorderPill({ hideIdleGripOn }: { hideIdleGripOn?: readonly string[] } = {}) {
  const [starting, setStarting] = useState(false);
  // Device link (@vitrinka/link): the code sheet. No QR on native — a phone
  // cannot scan itself; the code + "Open vitrinka" cover the same-device path.
  const [link, setLink] = useState<{
    phase: 'starting' | 'waiting' | 'expired' | 'error';
    flow: DeviceLink | null;
    error?: string;
  } | null>(null);
  const [linkFlow, setLinkFlow] = useState<DeviceLink | null>(null);

  const extras = (hud: { openMenu: () => void; closeSheet: () => void }): HudExtras => {
    const closeLink = () => {
      linkFlow?.cancel();
      setLinkFlow(null);
      setLink(null);
    };
    const beginLink = () => {
      linkFlow?.cancel();
      hud.closeSheet();
      setLink({ phase: 'starting', flow: null });
      linkDevice()
        .then((flow) => {
          setLinkFlow(flow);
          setLink({ phase: 'waiting', flow });
          return flow.linked.then(
            () => {
              setLinkFlow(null);
              setLink(null);
              onStart(); // linked: record exactly as if a token had been baked
            },
            (e: unknown) => {
              setLinkFlow(null);
              if (e instanceof LinkExpired) setLink({ phase: 'expired', flow });
              else if (!(e instanceof Error && e.name === 'AbortError'))
                setLink({ phase: 'error', flow, error: e instanceof Error ? e.message : String(e) });
            },
          );
        })
        .catch((e: unknown) => setLink({ phase: 'error', flow: null, error: e instanceof Error ? e.message : String(e) }));
    };
    const onUnlink = () => {
      closeLink();
      hud.closeSheet();
      forgetLink();
    };

    const onStart = () => {
      if (starting) return;
      if (!vitrinkaLinked()) {
        beginLink();
        return;
      }
      setStarting(true);
      startSession()
        .catch((e) => Alert.alert(TITLE, messageOf(e)))
        .finally(() => setStarting(false));
    };

    const unlinked = !vitrinkaLinked();
    // Routes where the host app owns competing UI can opt the idle puck out;
    // a live recording stays visible there.
    const hidden = hideIdleGripOn?.includes(currentRoute.pathname) ?? false;
    return {
      idleStatus: unlinked ? 'Recorder not linked' : 'Recorder ready',
      idle: hidden ? null : (
        <Pressable
          onPress={unlinked ? beginLink : onStart}
          onLongPress={hud.openMenu}
          disabled={starting}
          accessibilityRole="button"
          accessibilityLabel={unlinked ? 'Link recorder' : 'Start recording'}
          accessibilityHint="Long-press for more"
          accessibilityState={{ disabled: starting, busy: starting }}
          accessibilityActions={[{ name: 'longpress', label: 'More' }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && hud.openMenu()}
          hitSlop={6}
          style={[styles.glass, own.puck]}
          testID="vitrinka-recorder-dot"
        >
          {starting ? <ActivityIndicator size="small" color={FG} /> : <View style={unlinked ? own.ring : own.ready} />}
        </Pressable>
      ),
      sheet: link ? (
        <View style={styles.sheet} testID="vitrinka-recorder-link">
          <SheetHead title="Link recorder" close={ENGLISH.close} onClose={closeLink} />
          {link.flow ? (
            <>
              <Text style={own.linkCode} testID="vitrinka-recorder-link-code">
                {link.flow.start.user_code}
              </Text>
              <Pressable
                onPress={() => void Linking.openURL(link.flow?.start.verifyUrl ?? '')}
                accessibilityRole="link"
                accessibilityLabel="Open vitrinka"
                style={own.primary}
                testID="vitrinka-recorder-link-open"
              >
                <Text style={own.primaryText}>Open vitrinka</Text>
              </Pressable>
            </>
          ) : null}
          <View style={own.linkRow}>
            <Text style={[own.linkLine, link.phase === 'expired' || link.phase === 'error' ? own.linkBad : null]}>
              {link.phase === 'starting'
                ? 'asking vitrinka for a code…'
                : link.phase === 'waiting'
                  ? 'waiting for approval…'
                  : link.phase === 'expired'
                    ? 'code expired — try again'
                    : (link.error ?? 'could not start the link')}
            </Text>
            {link.phase === 'expired' || link.phase === 'error' ? (
              <Pressable onPress={beginLink} accessibilityRole="button" accessibilityLabel="Try again" style={own.secondary}>
                <Text style={own.secondaryText}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null,
      menuRow:
        !hasEnvToken() && vitrinkaLinked() ? (
          <MenuRow testID="vitrinka-recorder-unlink" label="Unlink" onPress={onUnlink}>
            <X size={13} color={FG2} />
          </MenuRow>
        ) : null,
    };
  };

  return <RecorderHud labels={ENGLISH} onStop={onStop} extras={extras} />;
}

const own = StyleSheet.create({
  puck: { width: H, height: H, borderRadius: H / 2, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5, borderColor: FG2 },
  ready: { width: 11, height: 11, borderRadius: 6, backgroundColor: FG2 },
  linkCode: { color: FG, fontSize: 24, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  primary: { alignSelf: 'flex-start', backgroundColor: REC, borderRadius: 9, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  primaryText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  linkLine: { color: FG2, fontSize: 12, flexShrink: 1 },
  linkBad: { color: '#f0a63a' },
  secondary: { borderWidth: StyleSheet.hairlineWidth, borderColor: EDGE, borderRadius: 8, paddingHorizontal: 10, height: 30, justifyContent: 'center' },
  secondaryText: { color: FG, fontWeight: '600', fontSize: 12 },
});
