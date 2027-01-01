import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const source = new URL('../.cache/source/', import.meta.url);
const require = createRequire(new URL('package.json', source));
const {outputFiles} = await require('esbuild').build({
  entryPoints: [fileURLToPath(new URL('../plugin/publication-stream-hash.mjs', import.meta.url))],
  nodePaths: [fileURLToPath(new URL('node_modules', source))],
  bundle: true, platform: 'browser', format: 'esm', write: false,
});
const {hashPublicationStream} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('publication attachment length crossing 2^32 bits agrees with standard SHA-256', async () => {
  const block = new Uint8Array(1024 * 1024).fill(97);
  const reference = createHash('sha256');
  async function* chunks() {
    for (let i = 0; i < 512; i++) {
      reference.update(block);
      yield block;
    }
    reference.update(block.subarray(0, 1));
    yield block.subarray(0, 1);
  }
  const proof = await hashPublicationStream(chunks());
  assert.deepEqual(proof, {size: 512 * block.length + 1, sha256: reference.digest('hex')});
});

test('native desktop hash agrees with portable SHA-256 across arbitrary chunks', async () => {
  const parts=[new Uint8Array(17).fill(8),new Uint8Array(100000).fill(123)];
  const proof=await hashPublicationStream(parts,createHash('sha256'));
  assert.deepEqual(proof,await hashPublicationStream(parts));
});
