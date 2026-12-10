import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';

const titlePath = 'art/title.jpg';
const assetName = /^(?:sound\/)?[a-z0-9-]+\.(?:jpg|mp3)$/;

function writeAsset(outdir, path, bytes, sha256) {
  if (bytes === undefined || createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error('The media pack has a missing or changed asset: ' + path);
  }
  const destination = join(outdir, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, bytes);
}

function installPack(outdir, source, scenario, title) {
  const { sha256 } = JSON.parse(readFileSync(join(source, 'manifest', scenario + '.json'), 'utf8'));
  const archive = unzipSync(readFileSync(join(source, 'assets', scenario + '.zip')));
  const prefix = 'art/' + scenario + '/';
  for (const [path, digest] of Object.entries(sha256)) {
    if (path === titlePath) {
      writeAsset(outdir, path, title, digest);
      continue;
    }
    const name = path.slice(prefix.length);
    if (!path.startsWith(prefix) || !assetName.test(name)) {
      throw new Error('Invalid media path: ' + path);
    }
    writeAsset(outdir, path, Object.hasOwn(archive, name) ? archive[name] : undefined, digest);
  }
}

/** Publish the verified recordings and illustrations beside the browser bundle. */
export function installWebMedia(root, outdir) {
  const source = join(root, 'src', 'web', 'media');
  const title = readFileSync(join(source, 'assets', 'title.jpg'));
  for (const file of readdirSync(join(source, 'manifest')).sort()) {
    if (file.endsWith('.json')) installPack(outdir, source, file.slice(0, -5), title);
  }
}
