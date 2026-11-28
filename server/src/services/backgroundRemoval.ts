/**
 * Background removal with a provider chain:
 *   Photoroom (best for e-commerce product photos) → remove.bg → local open-source model → none.
 * Every provider returns a PNG with a transparent background.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, config } from '../config.js';

export type BgProvider = 'photoroom' | 'removebg' | 'local';
export interface Cutout {
  png: Buffer;
  provider: BgProvider;
}

async function photoroom(jpeg: Buffer): Promise<Buffer> {
  const form = new FormData();
  form.append('image_file', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'product.jpg');
  form.append('format', 'png');
  const res = await fetch('https://sdk.photoroom.com/v1/segment', {
    method: 'POST',
    headers: { 'x-api-key': config.images.photoroomKey },
    body: form,
  });
  if (!res.ok) throw new Error(`Photoroom ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

async function removeBg(jpeg: Buffer, size = 'auto'): Promise<Buffer> {
  const form = new FormData();
  form.append('image_file', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'product.jpg');
  form.append('size', size);
  form.append('format', 'png');
  const res = await fetch('https://api.remove.bg/v1.0/removebg', {
    method: 'POST',
    headers: { 'X-Api-Key': config.images.removeBgKey },
    body: form,
  });
  // 402 = out of credits for full-size; free accounts can still get "preview" size.
  if (res.status === 402 && size !== 'preview') return removeBg(jpeg, 'preview');
  if (!res.ok) throw new Error(`remove.bg ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

const WORKER = path.join(ROOT_DIR, 'workers', 'remove-bg-local.mjs');
const localInstalled = fs.existsSync(path.join(ROOT_DIR, 'node_modules', '@imgly', 'background-removal-node'));

/**
 * Free, offline model (IMG.LY / ONNX). Runs in a child process because the package bundles its own
 * libvips, which crashes if loaded next to the server's sharp.
 */
function local(jpeg: Buffer): Promise<Buffer> {
  if (!localInstalled) return Promise.reject(new Error('@imgly/background-removal-node is not installed'));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER], { cwd: ROOT_DIR });
    const out: Buffer[] = [];
    let err = '';
    const timer = setTimeout(() => child.kill(), 120_000);
    child.stdout.on('data', (c: Buffer) => out.push(c));
    child.stderr.on('data', (c: Buffer) => (err += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && out.length) resolve(Buffer.concat(out));
      else reject(new Error(`local model exited ${code}: ${err.slice(0, 300)}`));
    });
    child.stdin.end(jpeg);
  });
}

export function providerChain(): BgProvider[] {
  const p = config.images.bgProvider;
  if (p === 'none') return [];
  if (p === 'photoroom' || p === 'removebg' || p === 'local') return p === 'local' ? ['local'] : [p, 'local'];
  const chain: BgProvider[] = [];
  if (config.images.photoroomKey) chain.push('photoroom');
  if (config.images.removeBgKey) chain.push('removebg');
  if (localInstalled) chain.push('local');
  return chain;
}

export async function removeBackground(jpeg: Buffer): Promise<Cutout | null> {
  for (const provider of providerChain()) {
    try {
      const started = Date.now();
      const png =
        provider === 'photoroom' ? await photoroom(jpeg) : provider === 'removebg' ? await removeBg(jpeg) : await local(jpeg);
      console.log(`[bg] ${provider} ok in ${Date.now() - started}ms`);
      return { png, provider };
    } catch (err) {
      console.warn(`[bg] ${provider} failed:`, (err as Error).message);
    }
  }
  return null;
}
