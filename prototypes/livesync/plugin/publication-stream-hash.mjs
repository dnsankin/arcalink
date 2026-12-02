import {sha256} from '@noble/hashes/sha2';
import {bytesToHex} from '@noble/hashes/utils';

export async function hashPublicationStream(stream) {
  const hash = sha256.create();
  let size = 0;
  for await (const bytes of stream) {
    hash.update(bytes);
    size += bytes.byteLength;
  }
  return {size, sha256: bytesToHex(hash.digest())};
}
