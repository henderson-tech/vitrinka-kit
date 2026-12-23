/** The recorder's platform on Expo / React Native. */
import Constants from 'expo-constants';
import {
  deleteAsync,
  documentDirectory,
  FileSystemUploadType,
  getInfoAsync,
  makeDirectoryAsync,
  moveAsync,
  uploadAsync,
} from 'expo-file-system/legacy';
import type { RefObject } from 'react';
import { Dimensions, PixelRatio, Platform, type View } from 'react-native';
import { captureRef, captureScreen } from 'react-native-view-shot';

import type { RecorderPlatform } from './platform';
import { fileRecorderStorage } from './storage/storage-file';

const PEND_DIR = 'vitrinka-recorder/';

let root: RefObject<View | null> | null = null;

/** The view a `capture: 'root'` platform grabs; the mounted root sets it. */
export function setShotRoot(ref: RefObject<View | null>): void {
  root = ref;
}

/**
 * A kept file under TODAY's document directory: iOS moves the app's container
 * on every app update, and a stored absolute URI keeps pointing at the old one.
 */
function located(uri: string): string {
  const at = uri.lastIndexOf(`/${PEND_DIR}`);
  return at < 0 ? uri : `${documentDirectory}${uri.slice(at + 1)}`;
}

/**
 * `capture: 'screen'` (default) grabs the whole window, so native-stack modals
 * and form sheets, which live outside the root view, are in the frame.
 * `capture: 'root'` grabs only the recorder's root view.
 */
export function expoRecorderPlatform({
  capture = 'screen',
}: { capture?: 'screen' | 'root' } = {}): RecorderPlatform {
  return {
    app: {
      os: Platform.OS,
      id:
        Platform.OS === 'ios'
          ? Constants.expoConfig?.ios?.bundleIdentifier
          : Constants.expoConfig?.android?.package,
      version: Constants.expoConfig?.version,
    },
    window() {
      const { width, height } = Dimensions.get('window');
      return { width, height, scale: PixelRatio.get() };
    },
    async capture(size) {
      // view-shot resizes to pixels on Android, but on iOS to points, which it
      // renders at the screen's scale: a 96 px blur would come out 288 px wide.
      const per = Platform.OS === 'ios' ? PixelRatio.get() : 1;
      const resize = size && { width: size.width / per, height: size.height / per };
      const options = { format: 'jpg', quality: 0.7, result: 'tmpfile', ...resize } as const;
      if (capture === 'screen') return captureScreen(options);
      return root?.current ? captureRef(root.current, options) : null;
    },
    async upload({ url, headers, fileUri }) {
      const file = located(fileUri);
      if (!(await getInfoAsync(file)).exists) return null;
      const { status, body } = await uploadAsync(url, file, {
        httpMethod: 'POST',
        uploadType: FileSystemUploadType.BINARY_CONTENT,
        headers,
      });
      return { status, body };
    },
    files: {
      async keep(tmpUri, name) {
        const dir = `${documentDirectory}${PEND_DIR}`;
        if (!(await getInfoAsync(dir)).exists) await makeDirectoryAsync(dir, { intermediates: true });
        await moveAsync({ from: tmpUri, to: dir + name });
        return dir + name;
      },
      remove: (uri) => deleteAsync(located(uri), { idempotent: true }),
    },
    storage: fileRecorderStorage,
  };
}
