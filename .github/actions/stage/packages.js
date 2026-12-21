import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat, readFile, writeFile} from 'node:fs/promises';
import {basename, join} from 'node:path';

// Match package.py exactly. Do not upload unrelated files in the build tree.
export async function collectPackages(root, cpu) {
    const text = async name => (await readFile(join(root, name), 'utf8')).trim();
    const version = await text('ungoogled-chromium/chromium_version.txt');
    const release = await text('ungoogled-chromium/revision.txt');
    const revision = await text('revision.txt');
    if (!/^\d+(\.\d+){3}$/.test(version) || !/^\d+$/.test(release) ||
        !/^\d+$/.test(revision) || !['x64', 'arm64', 'x86'].includes(cpu)) {
        throw Error('Unexpected package metadata');
    }
    const prefix = join(root, 'build', `ungoogled-chromium_${version}-${release}.${revision}`);
    const zip = `${prefix}_windows_${cpu}.zip`;
    const installer = `${prefix}_installer_${cpu}.exe`;
    for (const file of [zip, installer]) {
        const stat = await lstat(file);
        if (!stat.isFile() || !stat.size) throw Error(`Invalid output: ${basename(file)}`);
    }
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(zip)) hash.update(chunk);
    const digest = hash.digest('hex');
    await writeFile(zip + '.sha256', `${digest}  ${basename(zip)}\n`, {flag:'wx'});
    return {packageList: [zip, installer, zip + '.sha256'], digest};
}
