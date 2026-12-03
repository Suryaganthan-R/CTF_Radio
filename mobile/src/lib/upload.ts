import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { api } from './api';

/** Lets the user pick + crop a square photo and returns it re-encoded as a small JPEG (so uploads stay ~100 KB). Null if cancelled. */
export async function pickSquareJpeg(size = 512): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, allowsMultipleSelection: false });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const out = await ImageManipulator.manipulateAsync(a.uri, a.width > size ? [{ resize: { width: size } }] : [], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG });
  return out.uri;
}

/** PUTs a local image file as the raw request body (same auth/refresh handling as every other API call). */
export async function uploadImage<T>(path: string, uri: string): Promise<T> {
  const blob = await (await fetch(uri)).blob();
  return api<T>(path, { method: 'PUT', raw: { body: blob, contentType: 'image/jpeg' } });
}
