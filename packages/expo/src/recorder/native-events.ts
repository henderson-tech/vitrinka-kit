/** What a mounted React Native root feeds the recorder, whoever mounts it. */
import { AppState, type GestureResponderEvent } from 'react-native';

import { pressLabel } from './capture/press';
import { recordAppState, recordTouch } from './install';

/** A capture-phase responder that OBSERVES every touch and never claims one. */
export function observeTouch(e: GestureResponderEvent): boolean {
  recordTouch({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, text: pressLabel(e) });
  return false;
}

export function watchAppState(): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active' || state === 'inactive' || state === 'background') recordAppState(state);
  });
  return () => sub.remove();
}
