import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { GEMINI } from '@/config';
import { resizeFor } from '@/features/photo/resize';

export type PhotoSource = 'camera' | 'library';

export class PhotoPermissionError extends Error {
  constructor(public readonly source: PhotoSource) {
    super(
      source === 'camera'
        ? 'Camera permission is off. Allow it in Android Settings → Apps → NutriChat → Permissions.'
        : 'Photo access is off. Allow it in Android Settings → Apps → NutriChat → Permissions.',
    );
  }
}

/** Photos live in the app's own storage (not the gallery) and are removed with their message. */
export function photoDir(): Directory {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/**
 * Lets the user take or choose a photo, shrinks it (longest side ≤ 1024 px, JPEG ≈ 0.7) and
 * stores it in the app. Returns the stored file URI, or null if the user cancelled.
 */
export async function pickMealPhoto(source: PhotoSource): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new PhotoPermissionError('camera');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  return shrinkAndStore(asset.uri, asset.width, asset.height);
}

async function shrinkAndStore(uri: string, width: number, height: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const size = resizeFor(width, height);
  if (size) ctx.resize(size);
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: GEMINI.photoJpegQuality,
  });
  const target = new File(photoDir(), `meal-${Date.now()}.jpg`);
  await new File(saved.uri).move(target);
  return target.uri;
}

/** Base64 of a stored photo for the AI request; null if the file is gone. */
export async function readPhotoBase64(uri: string): Promise<string | null> {
  const f = new File(uri);
  if (!f.exists) return null;
  return f.base64();
}

export function deletePhoto(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch (err) {
    console.warn('delete photo failed', err);
  }
}
