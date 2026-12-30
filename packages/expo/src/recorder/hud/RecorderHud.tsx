/**
 * Floating recorder HUD — the web HUD's twin (recorder-hud-subtle):
 *
 *   capsule  — recording: rec dot + clock; a tap unfolds the TRAY
 *              (frames · sync · pause · note · annotate · more), which folds
 *              back 4s after the last touch; annotate mode holds it open
 *   tab      — tucked: a 6pt sliver on a side edge; tap brings it back
 *   idle     — nothing at all, unless the caller brings an idle face
 *              (./RecorderPill's puck, for builds that link and start here)
 *
 * Drag it: it settles on one of six spots through @vitrinka/link/dock (a flick
 * lands where it is aimed, a push past a side edge tucks it), then springs
 * there from where it was let go. The spot is remembered. Note and menu open
 * as bottom sheets riding the keyboard. A machine-driven run (`driver: 'ai'`)
 * stays a bare dot so review frames never carry the HUD.
 *
 * All glyphs are the hand-rolled Views in ./icons — this HUD has no drawing
 * dependency.
 */

import { colOf, type Insets, parsePlace, type Place, type Rect, rowOf, settle, SPOTS, type Size, type Spot, spotRect, untuck } from '@vitrinka/link/dock';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Keyboard,
  LayoutAnimation,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { KeyboardStickyView, useKeyboardAnimation } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getState, health, type RecorderHealthState } from '../queue';
import { captureHeldShot, type HeldShot } from '../capture/shot';
import { addNote, elapsedOf, subscribe, togglePause } from '../session';
import { getRecorderStorage } from '../storage';
import { annotateState, setAnnotating } from '../state';
import { Camera, Check, Pause, Pencil, Play, Scan, Square, X } from './icons';
import type { RecorderLabels } from './labels';

const INK = 'rgba(26,22,23,0.86)';
/** A sheet is read and typed on, so nothing under it shows through. */
const SHEET = '#1a1617';
export const EDGE = 'rgba(255,255,255,0.12)';
export const FG = '#f4efea';
export const FG2 = 'rgba(244,239,234,0.66)';
export const REC = '#ff3b57';
const M = 12;
export const H = 32;
const TAB = { w: 22, h: 56 };
const DOCK_KEY = 'vitrinka.recorder.dock';
/** The tray folds this long after the last touch inside it. */
const FOLD_MS = 4000;

/**
 * Honest dot per health state (extension D4): ok stays the recording red;
 * anything else recolors the dot the tester is already watching.
 */
const HEALTH_DOT: Record<RecorderHealthState, string> = {
  idle: REC,
  ok: REC,
  backlog: '#ff8800',
  offline: '#8a93a0',
  dead: '#7a1f1a',
};

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function ease(): void {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
}

function readPlace(): Place {
  try {
    return parsePlace(getRecorderStorage().getString(DOCK_KEY));
  } catch {
    return parsePlace(null);
  }
}

/** Where a place puts a dock of `size` (screen coordinates). */
function rectOf(place: Place, size: Size, view: Size, inset: Insets): Rect {
  if ('spot' in place) return spotRect(place.spot, size, view, inset);
  const y = Math.min(Math.max(place.y * view.h - TAB.h / 2, inset.top - M + 8), view.h - inset.bottom + M - TAB.h - 8);
  return { x: place.tuck === 'left' ? 0 : view.w - TAB.w, y, w: TAB.w, h: TAB.h };
}

/** What a build that links and starts from the HUD adds to it (./RecorderPill). */
export interface HudExtras {
  /** Shown while nothing records; null hides the HUD then. */
  idle: ReactNode;
  /** The idle state, announced when it changes. */
  idleStatus: string;
  /** Its own bottom sheet, over the HUD's. */
  sheet: ReactNode;
  /** An extra row in the ⋯ sheet. */
  menuRow: ReactNode;
}

export function RecorderHud({
  labels,
  onStop,
  topInset = 0,
  bottomInset = 0,
  keyboardInset = 0,
  extras,
}: {
  labels: RecorderLabels;
  /** The HUD waits for the promise, then folds if the recording is over. */
  onStop: () => void | Promise<void>;
  topInset?: number;
  bottomInset?: number;
  keyboardInset?: number;
  extras?: (hud: { openMenu: () => void; closeSheet: () => void }) => HudExtras;
}) {
  const [, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'note' | 'menu' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState<Place>(readPlace);
  const [size, setSize] = useState<Size>({ w: H, h: H });
  const [flight, setFlight] = useState<Animated.ValueXY | null>(null);
  const pan = useRef(new Animated.ValueXY()).current;
  const fold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safe = { ...insets, top: Math.max(insets.top, topInset) };
  const inset: Insets = {
    top: safe.top + M,
    right: safe.right + M,
    bottom: Math.max(safe.bottom, bottomInset) + M,
    left: safe.left + M,
  };

  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const rec = getState();
  // Dead is not "recording": the clock is frozen and capture refuses, so the
  // 1s tick below must not keep re-rendering a corpse.
  const recording = rec !== null && !rec.paused && !rec.dead;
  const h = health();
  const hasBacklog = rec !== null && h.queued > 0;
  useEffect(() => {
    if (!recording && !hasBacklog) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [recording, hasBacklog]);

  // Folding: 4s after the last touch; never while annotating or a sheet is up.
  const hold = annotateState.active || sheet !== null;
  const touch = () => {
    clearTimeout(fold.current);
    fold.current = setTimeout(() => {
      ease();
      setOpen(false);
    }, FOLD_MS);
  };
  useEffect(() => {
    if (open && !hold) touch();
    return () => clearTimeout(fold.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hold]);

  const own = extras?.({ openMenu: () => setSheet('menu'), closeSheet: () => setSheet(null) });
  const idle = rec === null;
  // What a screen reader hears when the state changes (the capsule is mute).
  const status = idle
    ? (own?.idleStatus ?? '')
    : rec.dead
      ? labels.ended
      : h.state === 'offline'
        ? labels.offline
        : rec.paused
          ? labels.paused
          : labels.recording;
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === status) return;
    lastStatus.current = status;
    if (status) AccessibilityInfo.announceForAccessibility(status);
  }, [status]);

  // A HUD that vanished with its recording comes back folded and clean.
  const vanished = idle && !own;
  useEffect(() => {
    if (!vanished) return;
    setOpen(false);
    setSheet(null);
    setNote('');
  }, [vanished]);

  const clear = inset.bottom - M;
  /** How far an open keyboard has a dock on a bottom spot raised; `lift` below, as a number. */
  const liftNow = () => {
    const keyboardHeight = Keyboard.metrics()?.height ?? 0;
    return hold || keyboardHeight === 0 ? 0 : Math.min(0, clear - keyboardInset - keyboardHeight);
  };
  /** `from` is where the dock is SEEN. */
  const moveTo = (next: Place, from?: Rect) => {
    const view = { w: win.width, h: win.height };
    if (from) {
      // FLIP: the new place's layout and a transform back to the release
      // point commit together (a fresh value per flight), then spring home.
      const to = rectOf(next, 'spot' in next ? size : TAB, view, inset);
      const rest = to.y + ('spot' in next && rowOf(next.spot) === 'b' ? liftNow() : 0);
      setFlight(new Animated.ValueXY({ x: from.x - to.x, y: from.y + from.h / 2 - (rest + to.h / 2) }));
    }
    setPlace(next);
    try {
      getRecorderStorage().set(DOCK_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('vitrinka: could not remember the HUD position', e);
    }
  };
  useEffect(() => {
    if (!flight) return;
    const anim = Animated.spring(flight, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 20, stiffness: 220, mass: 1 });
    anim.start(() => {
      pan.setValue({ x: 0, y: 0 });
      setFlight(null);
    });
    return () => anim.stop();
  }, [flight, pan]);

  // Drag: claimed only past a small slop, so taps still reach the buttons.
  const layout = useRef<Rect>({ x: 0, y: 0, w: H, h: H });
  const placeRef = useRef(place);
  placeRef.current = place;
  const moveRef = useRef(moveTo);
  moveRef.current = moveTo;
  /** Its layout does not know about the keyboard's lift. */
  const seenAt = (dx: number, dy: number): Rect => {
    const { x, y, w, h: tall } = layout.current;
    const lifted = 'spot' in place && rowOf(place.spot) === 'b' ? liftNow() : 0;
    return { x: x + dx, y: y + lifted + dy, w, h: tall };
  };
  const seenRef = useRef(seenAt);
  seenRef.current = seenAt;
  const liftRef = useRef(liftNow);
  liftRef.current = liftNow;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          clearTimeout(fold.current);
          setOpen(false);
          setSheet(null);
        },
        onPanResponderMove: (_, g) => pan.setValue({ x: g.dx, y: g.dy }),
        onPanResponderRelease: (_, g) => {
          const from = seenRef.current(g.dx, g.dy);
          // The bottom row is where the keyboard has raised it; a tucked tab stays a share of the window.
          const view = { w: win.width, h: win.height + liftRef.current() };
          const next = settle(from, { x: g.vx * 1000, y: g.vy * 1000 }, view, inset);
          moveRef.current('tuck' in next ? { ...next, y: (next.y * view.h) / win.height } : next, from);
        },
        // Taken away mid-drag (a system gesture): spring back to where it rested.
        onPanResponderTerminate: (_, g) => moveRef.current(placeRef.current, seenRef.current(g.dx, g.dy)),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pan, win.width, win.height, inset.top, inset.right, inset.bottom, inset.left],
  );

  const stop = () => {
    if (busy) return;
    setSheet(null);
    setBusy(true);
    Promise.resolve()
      .then(onStop)
      .catch((e) => console.warn('vitrinka: the stop handler failed', e))
      .finally(() => {
        setBusy(false);
        // A HUD that vanished must not ease the app's own next layout.
        if (getState() || !extras) return;
        ease();
        setOpen(false);
      });
  };

  // The screen as the note was opened, before the sheet and the keyboard cover it.
  const heldRef = useRef<HeldShot | null>(null);
  const openingNote = useRef(false);
  const noteOpen = sheet === 'note';
  useEffect(() => {
    if (!noteOpen) return;
    // Closed, dragged away or gone with its recording: only a sent note keeps the picture.
    return () => {
      heldRef.current?.discard();
      heldRef.current = null;
    };
  }, [noteOpen]);
  const openNote = () => {
    if (openingNote.current || noteOpen) return;
    openingNote.current = true;
    void captureHeldShot()
      .then((shot) => {
        if (!getState()) return shot?.discard();
        heldRef.current = shot;
        setSheet('note');
      })
      .finally(() => {
        openingNote.current = false;
      });
  };
  const sendNote = () => {
    const text = note.trim();
    if (text) addNote(text, heldRef.current);
    setNote('');
    setSheet(null);
  };

  // On a bottom spot the dock rides the keyboard, or it could not be reached while the app is
  // typed in. Its own sheet and the annotation's input ride there themselves.
  const spot = untuck(place);
  const rides = 'spot' in place && rowOf(spot) === 'b' && !hold;
  const keyboard = useKeyboardAnimation();
  const ride = useRef(new Animated.Value(rides ? 1 : 0)).current;
  useEffect(() => ride.setValue(rides ? 1 : 0), [ride, rides]);
  const lift = useMemo(() => {
    // The keyboard covers what `bottomInset` keeps clear, so of that nothing is owed above it, only
    // `keyboardInset`. A keyboard lower than the dock already is leaves it where it rests.
    const overKeyboard = Animated.add(keyboard.height, Animated.multiply(keyboard.progress, clear - keyboardInset));
    return Animated.multiply(
      ride,
      overKeyboard.interpolate({ inputRange: [-1, 0], outputRange: [-1, 0], extrapolateLeft: 'extend', extrapolateRight: 'clamp' }),
    );
  }, [keyboard.height, keyboard.progress, ride, clear, keyboardInset]);

  if (idle && !own?.idle) return null;

  const view = { w: win.width, h: win.height };
  const dockStyle: ViewStyle =
    'tuck' in place
      ? { [place.tuck]: 0, top: rectOf(place, TAB, view, inset).y }
      : {
          [rowOf(spot) === 't' ? 'top' : 'bottom']: rowOf(spot) === 't' ? inset.top : inset.bottom,
          ...(colOf(spot) === 'c'
            ? { left: (win.width - size.w) / 2 }
            : { [colOf(spot) === 'l' ? 'left' : 'right']: colOf(spot) === 'l' ? inset.left : inset.right }),
          flexDirection: colOf(spot) === 'r' ? 'row-reverse' : 'row',
        };
  const translate = flight ?? pan;
  const aiDriven = rec?.driver === 'ai';

  let face: ReactNode;
  if ('tuck' in place) {
    face = (
      <Pressable
        onPress={() => moveTo({ spot: untuck(place) })}
        accessibilityRole="button"
        accessibilityLabel={labels.showRecorder}
        style={[styles.tab, place.tuck === 'left' ? styles.tabLeft : styles.tabRight]}
        testID="vitrinka-recorder-tab"
      >
        <View style={[styles.tabLine, { backgroundColor: rec ? HEALTH_DOT[h.state] : FG2 }]} />
      </Pressable>
    );
  } else if (idle) {
    face = own?.idle;
  } else {
    const held = open || hold;
    const toggle = () => {
      ease();
      setOpen((o) => !o);
    };
    face = (
      <View style={[styles.glass, styles.bar, { flexDirection: colOf(spot) === 'r' ? 'row-reverse' : 'row' }]} testID="vitrinka-recorder-pill">
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={labels.controls(status, fmt(elapsedOf(rec)))}
          accessibilityState={{ expanded: held }}
          hitSlop={6}
          style={styles.handle}
          testID="vitrinka-recorder-mini"
        >
          <View
            style={[styles.dot, { backgroundColor: rec.paused && h.state === 'ok' ? FG2 : HEALTH_DOT[h.state] }]}
            testID={`vitrinka-recorder-health-${h.state}`}
          />
          {aiDriven && !held ? null : <Text style={styles.clock}>{fmt(elapsedOf(rec))}</Text>}
        </Pressable>
        {held ? (
          <View style={[styles.tray, { flexDirection: colOf(spot) === 'r' ? 'row-reverse' : 'row' }]} onTouchStart={() => !hold && touch()}>
            <View style={styles.sep} />
            <View style={styles.meta}>
              <Camera size={9} color={FG2} />
              <Text style={styles.metaText}>{rec.shots}</Text>
            </View>
            <View style={styles.meta} testID={`vitrinka-recorder-rail-health-${h.state}`}>
              {rec.dead ? (
                <Text style={[styles.metaText, { color: HEALTH_DOT.dead }]}>!</Text>
              ) : h.synced ? (
                <Check size={10} color="#4caf50" />
              ) : h.queued > 0 ? (
                <Text style={[styles.metaText, { color: HEALTH_DOT[h.state] }]} testID="vitrinka-recorder-queued">
                  ↑{h.queued > 999 ? '1k+' : h.queued}
                </Text>
              ) : null}
            </View>
            <TrayButton
              testID="vitrinka-recorder-pause"
              label={rec.paused ? labels.resume : labels.pause}
              onPress={() => void togglePause()}
              disabled={busy || rec.dead}
            >
              {rec.paused ? <Play size={15} color={FG} /> : <Pause size={15} color={FG} />}
            </TrayButton>
            <TrayButton testID="vitrinka-recorder-note" label={labels.addNote} onPress={openNote} disabled={busy || rec.dead}>
              <Pencil size={15} color={FG} />
            </TrayButton>
            <TrayButton
              testID="vitrinka-recorder-annotate"
              label={annotateState.active ? labels.cancelAnnotation : labels.annotate}
              // Read LIVE state, never the render-captured value (a stale
              // closure turned ✕ into a no-op on the simulator).
              onPress={() => setAnnotating(!annotateState.active)}
              disabled={rec.paused || rec.dead || busy}
              active={annotateState.active}
            >
              {annotateState.active ? <X size={15} color="#fff" /> : <Scan size={15} color={REC} />}
            </TrayButton>
            <TrayButton testID="vitrinka-recorder-more" label={labels.more} onPress={() => setSheet('menu')}>
              <More />
            </TrayButton>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, styles.lift, { transform: [{ translateY: lift }] }]} pointerEvents="box-none">
        <Animated.View
          {...responder.panHandlers}
          onLayout={(e) => {
            const { x, y, width, height } = e.nativeEvent.layout;
            layout.current = { x, y, w: width, h: height };
            if ('spot' in place && (width !== size.w || height !== size.h)) setSize({ w: width, h: height });
          }}
          style={[styles.dock, dockStyle, { transform: translate.getTranslateTransform() }]}
        >
          {face}
        </Animated.View>
      </Animated.View>
      {own?.sheet || sheet ? (
        <KeyboardStickyView offset={{ closed: 0, opened: safe.bottom }} style={[styles.sheetDock, { paddingBottom: safe.bottom + 8 }]}>
          {own?.sheet ? (
            own.sheet
          ) : sheet === 'note' ? (
            <View style={styles.sheet}>
              <SheetHead title={labels.noteTitle} close={labels.close} onClose={() => setSheet(null)} />
              <View style={styles.noteRow}>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder={labels.notePlaceholder}
                  placeholderTextColor={FG2}
                  style={styles.noteInput}
                  autoFocus
                  onSubmitEditing={sendNote}
                  returnKeyType="send"
                  testID="vitrinka-recorder-note-input"
                />
                <Pressable
                  onPress={sendNote}
                  accessibilityRole="button"
                  accessibilityLabel={labels.sendNote}
                  hitSlop={6}
                  style={styles.send}
                  testID="vitrinka-recorder-note-send"
                >
                  <Check size={15} color="#fff" />
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.sheet} testID="vitrinka-recorder-menu">
              <SheetHead title={labels.menuTitle} close={labels.close} onClose={() => setSheet(null)} />
              {rec ? (
                <MenuRow testID="vitrinka-recorder-stop" label={labels.stop} onPress={stop} spinning={busy} danger>
                  <Square size={13} color={REC} fill={REC} />
                </MenuRow>
              ) : null}
              {own?.menuRow}
              <View style={styles.moveRow} accessibilityRole="radiogroup" accessibilityLabel={labels.moveTo}>
                <Text style={styles.moveLabel}>{labels.moveTo}</Text>
                <View style={styles.spots}>
                  {SPOTS.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => {
                        setSheet(null);
                        moveTo({ spot: s });
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={labels.moveToSpot[s]}
                      accessibilityState={{ checked: 'spot' in place && place.spot === s }}
                      style={styles.spotCell}
                      testID={`vitrinka-recorder-move-${s}`}
                    >
                      <View style={[styles.spotMark, 'spot' in place && place.spot === s ? styles.spotOn : null]} />
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
          )}
        </KeyboardStickyView>
      ) : null}
    </View>
  );
}

function TrayButton({
  testID,
  label,
  onPress,
  disabled,
  active,
  children,
}: {
  testID: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(active) }}
      hitSlop={6}
      style={[styles.trayBtn, active ? styles.trayBtnOn : null, disabled ? styles.dimmed : null]}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

export function SheetHead({ title, close, onClose }: { title: string; close: string; onClose: () => void }) {
  return (
    <View style={styles.sheetHead}>
      <View style={styles.titleRow}>
        <View style={styles.titleBar} />
        <Text style={styles.title}>{title}</Text>
      </View>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={close} hitSlop={10}>
        <X size={14} color={FG2} />
      </Pressable>
    </View>
  );
}

export function MenuRow({
  testID,
  label,
  onPress,
  spinning,
  danger,
  children,
}: {
  testID: string;
  label: string;
  onPress: () => void;
  spinning?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={spinning}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: Boolean(spinning) }}
      style={styles.menuRow}
      testID={testID}
    >
      {spinning ? <ActivityIndicator size="small" color={FG} /> : children}
      <Text style={[styles.menuText, danger ? { color: REC } : null]}>{label}</Text>
    </Pressable>
  );
}

/** ⋯ drawn with Views, like the rest of ./icons. */
function More() {
  return (
    <View style={styles.more}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.moreDot} />
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  lift: { zIndex: 9999 },
  dock: { position: 'absolute', alignItems: 'center' },
  glass: {
    backgroundColor: INK,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: EDGE,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bar: { height: H, borderRadius: H / 2, alignItems: 'center', paddingHorizontal: 2 },
  handle: { height: H, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  clock: { color: FG, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 36 },
  tray: { alignItems: 'center', gap: 2, paddingHorizontal: 2 },
  sep: { width: StyleSheet.hairlineWidth, height: 14, backgroundColor: EDGE, marginHorizontal: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 3, minWidth: 18, justifyContent: 'center' },
  metaText: { color: FG2, fontSize: 10, fontWeight: '600', fontVariant: ['tabular-nums'] },
  trayBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  trayBtnOn: { backgroundColor: REC },
  dimmed: { opacity: 0.35 },
  more: { flexDirection: 'row', gap: 2.5 },
  moreDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: FG },
  tab: { width: TAB.w, height: TAB.h },
  tabLeft: { alignItems: 'flex-start' },
  tabRight: { alignItems: 'flex-end' },
  tabLine: { width: 6, height: TAB.h, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: EDGE },
  sheetDock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, zIndex: 10000 },
  sheet: { backgroundColor: SHEET, borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: EDGE, gap: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  titleBar: { width: 3, height: 11, borderRadius: 1, backgroundColor: REC },
  title: { color: FG, fontSize: 13, fontWeight: '600' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteInput: { flex: 1, color: FG, fontSize: 16, backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  send: { width: 40, height: 40, borderRadius: 10, backgroundColor: REC, alignItems: 'center', justifyContent: 'center' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44 },
  menuText: { color: FG, fontSize: 15 },
  moveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: EDGE, paddingTop: 10 },
  moveLabel: { color: FG2, fontSize: 14 },
  spots: { width: 3 * 44, flexDirection: 'row', flexWrap: 'wrap' },
  spotCell: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  spotMark: { width: 26, height: 16, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: EDGE },
  spotOn: { backgroundColor: REC, borderColor: REC },
});
