import {sha256} from '@noble/hashes/sha2';
import {bytesToHex} from '@noble/hashes/utils';

export async function hashPublicationStream(stream, nativeHash = null, current = () => true) {
  const hash = nativeHash ?? sha256.create();
  let size = 0;
  for await (const bytes of stream) {
    if (!current()) return null;
    hash.update(bytes);
    size += bytes.byteLength;
  }
  return {size, sha256: bytesToHex(hash.digest())};
}
