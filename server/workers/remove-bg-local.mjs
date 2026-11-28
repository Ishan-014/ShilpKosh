// Runs the open-source background-removal model (IMG.LY, ONNX) in its own process.
// It bundles its own copy of sharp/libvips, which cannot share a process with the server's sharp.
// Protocol: JPEG bytes on stdin → PNG (transparent) bytes on stdout.
import { removeBackground } from '@imgly/background-removal-node';

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const input = Buffer.concat(chunks);
try {
  const blob = await removeBackground(new Blob([input], { type: 'image/jpeg' }), {
    output: { format: 'image/png' },
  });
  process.stdout.write(Buffer.from(await blob.arrayBuffer()));
} catch (err) {
  process.stderr.write(String(err?.stack || err));
  process.exit(1);
}
