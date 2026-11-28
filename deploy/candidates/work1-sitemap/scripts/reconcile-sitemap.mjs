import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rename, rm, chmod} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {promisify} from 'node:util';

async function reconcile({withLock, stage, readPublished, replacePublished}) {
  return withLock(async () => {
    const staged = await stage();
    if (await readPublished() === staged) return 'unchanged';
    await replacePublished();
    return 'published';
  });
}

const [generated, output, build] = process.argv.slice(2);
if (!generated || !output || !build) throw Error('generated, discovery root and build script are required');
const destination = resolve(output, 'sitemap.xml');
let scratch;
try {
  const status = await reconcile({
    // The service wrapper holds the common OS lock before the snapshot is read.
    withLock: callback => callback(),
    stage: async () => {
      scratch = await mkdtemp(join(resolve(output), '.sitemap-'));
      await promisify(execFile)('/bin/sh', [resolve(build), resolve(generated), scratch], {
        timeout: 60_000, stdio: 'pipe',
      });
      return readFile(join(scratch, 'sitemap.xml'), 'utf8');
    },
    readPublished: async () => {
      try { return await readFile(destination, 'utf8'); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    replacePublished: async () => {
      const staged = join(scratch, 'sitemap.xml');
      await chmod(staged, 0o644);
      await rename(staged, destination);
    },
  });
  console.log('Sitemap:', status);
} catch {
  console.error('Sitemap refresh failed; retry on the next publisher tick');
  process.exitCode = 1;
} finally {
  if (scratch) await rm(scratch, {recursive: true, force: true});
}
