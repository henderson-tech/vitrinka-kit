/** The Expo platform: what each capture mode grabs, and files across an app update. */
import { expect, it, mock } from 'bun:test';

const shots: unknown[][] = [];
const touched: string[] = [];

mock.module('react-native-view-shot', () => ({
  captureRef: async (...args: unknown[]) => (shots.push(['root', ...args]), '/tmp/root.jpg'),
  captureScreen: async (...args: unknown[]) => (shots.push(['screen', ...args]), '/tmp/screen.jpg'),
}));
mock.module('expo-constants', () => ({ default: { expoConfig: null } }));
mock.module('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
mock.module('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///new/Documents/',
  getInfoAsync: async (uri: string) => ({ exists: !uri.includes('gone') }),
  makeDirectoryAsync: async () => undefined,
  moveAsync: async () => undefined,
  deleteAsync: async (uri: string) => void touched.push(uri),
  uploadAsync: async (_url: string, uri: string) => (touched.push(uri), { status: 200, body: '{}' }),
  FileSystemUploadType: { BINARY_CONTENT: 0 },
}));

const { expoRecorderPlatform, setShotRoot } = (await import(
  '../expo-platform'
)) as typeof import('../expo-platform');

it('grabs the whole screen by default, the root view on request, and nothing without a root', async () => {
  expect(await expoRecorderPlatform({ capture: 'root' }).capture()).toBeNull();
  expect(await expoRecorderPlatform().capture({ width: 96, height: 208 })).toBe('/tmp/screen.jpg');
  const view = {} as never;
  setShotRoot({ current: view });
  expect(await expoRecorderPlatform({ capture: 'root' }).capture()).toBe('/tmp/root.jpg');
  const options = { format: 'jpg', quality: 0.7, result: 'tmpfile' };
  expect(shots).toEqual([
    ['screen', { ...options, width: 48, height: 104 }], // points on iOS, at scale 2: 96 px
    ['root', view, options],
  ]);
});

it('finds a kept keyframe after iOS moved the container, and leaves temp files alone', async () => {
  const { files, upload } = expoRecorderPlatform();
  expect(await files.keep('/tmp/a.jpg', 'pend-4.jpg')).toBe('file:///new/Documents/vitrinka-recorder/pend-4.jpg');
  const before = 'file:///old/Documents/vitrinka-recorder/pend-3.jpg';
  await upload({ url: 'https://h.test', headers: {}, fileUri: before });
  await files.remove(before);
  await files.remove('/tmp/a.jpg');
  const moved = 'file:///new/Documents/vitrinka-recorder/pend-3.jpg';
  expect(touched).toEqual([moved, moved, '/tmp/a.jpg']);
});

it('says a keyframe is gone instead of failing to send it', async () => {
  const before = touched.length;
  const { upload } = expoRecorderPlatform();
  expect(await upload({ url: 'https://h.test', headers: {}, fileUri: 'file:///x/vitrinka-recorder/gone.jpg' })).toBeNull();
  expect(touched).toHaveLength(before);
});
