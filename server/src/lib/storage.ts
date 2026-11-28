import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { newId } from '../db.js';

export type Bucket = 'images' | 'audio' | 'tts' | 'avatars' | 'videos';

for (const b of ['images', 'audio', 'tts', 'avatars', 'videos'] satisfies Bucket[]) {
  fs.mkdirSync(path.join(config.paths.uploads, b), { recursive: true });
}

/** Saves a buffer and returns its public relative URL, e.g. `/uploads/images/img_x.jpg`. */
export function saveFile(bucket: Bucket, buf: Buffer, ext: string, name?: string): string {
  const file = `${name ?? newId(bucket.slice(0, 3))}.${ext.replace(/^\./, '')}`;
  fs.writeFileSync(path.join(config.paths.uploads, bucket, file), buf);
  return `/uploads/${bucket}/${file}`;
}

export function fileExists(bucket: Bucket, file: string) {
  return fs.existsSync(path.join(config.paths.uploads, bucket, file));
}

/** Maps a `/uploads/...` URL back to a path on disk (or null if it isn't one of ours). */
export function localPathFromUrl(url: string): string | null {
  const m = /^\/uploads\/(images|audio|tts|avatars|videos)\/([\w.-]+)$/.exec(url);
  return m ? path.join(config.paths.uploads, m[1], m[2]) : null;
}
