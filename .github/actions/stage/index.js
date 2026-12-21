import * as core from '@actions/core';
import * as io from '@actions/io';
import * as exec from '@actions/exec';
import { DefaultArtifactClient } from '@actions/artifact';
import {collectPackages} from './packages.js';
import {basename} from 'node:path';
import {checkCheckpoint} from './checkpoint.js';

const BUILD_TIMEOUT_EXIT_CODE = 124;

async function run() {
    process.on('SIGINT', function() {
    })
    const finished = core.getBooleanInput('finished', {required: true});
    const from_artifact = core.getBooleanInput('from_artifact', {required: true});
    const x86 = core.getBooleanInput('x86', {required: false})
    const arm = core.getBooleanInput('arm', {required: false})
    console.log(`finished: ${finished}, artifact: ${from_artifact}`);
    if (finished) {
        core.setOutput('finished', true);
        return;
    }

    const artifact = new DefaultArtifactClient();
    const artifactName = x86 ? 'build-artifact-x86' : (arm ? 'build-artifact-arm' : 'build-artifact');

    if (from_artifact) {
        await exec.exec(process.execPath, [`${import.meta.dirname}\\download.js`, artifactName,
            'C:\\ungoogled-chromium-windows\\build']);
        await exec.exec('7z', ['x', 'C:\\ungoogled-chromium-windows\\build\\artifacts.zip',
            '-oC:\\ungoogled-chromium-windows\\build', '-y']);
        await io.rmRF('C:\\ungoogled-chromium-windows\\build\\artifacts.zip');
    }

    const args = ['build.py', '--ci', '-j', '2']
    if (x86)
        args.push('--x86')
    if (arm)
        args.push('--arm')
    await exec.exec('python', ['-m', 'pip', 'install', 'httplib2==0.22.0', 'clang==21.1.7'], {
        cwd: 'C:\\ungoogled-chromium-windows',
        ignoreReturnCode: false
    });
    const retCode = await exec.exec('python', args, {
        cwd: 'C:\\ungoogled-chromium-windows',
        ignoreReturnCode: true
    });
    if (retCode === 0) {
        const {packageList, digest} = await collectPackages(
            'C:\\ungoogled-chromium-windows', x86 ? 'x86' : arm ? 'arm64' : 'x64');
        const finalArtifactName = x86 ? 'chromium-x86' : (arm ? 'chromium-arm' : 'chromium');
        for (let i = 0; i < 5; ++i) {
            try {
                await artifact.deleteArtifact(finalArtifactName);
            } catch (e) {
                // ignored
            }
            try {
                await artifact.uploadArtifact(finalArtifactName, packageList,
                    'C:\\ungoogled-chromium-windows\\build', {retentionDays: 4, compressionLevel: 0});
                break;
            } catch (e) {
                if (i === 4) throw e;
                console.error(`Upload artifact failed: ${e}`);
                // Wait 10 seconds between the attempts
                await new Promise(r => setTimeout(r, 10000));
            }
        }
        await core.summary.addRaw(`SHA-256: ${digest} (${basename(packageList[0])})`).write();
        core.setOutput('finished', true);
    } else if (retCode === BUILD_TIMEOUT_EXIT_CODE) {
        await new Promise(r => setTimeout(r, 5000));
        const archive = 'C:\\ungoogled-chromium-windows\\artifacts.zip';
        const result = await exec.getExecOutput('7z', ['a', '-tzip', archive,
            'C:\\ungoogled-chromium-windows\\build\\src', '-mx=3', '-mtc=on', '-bsp0', '-bse1'],
            {ignoreReturnCode: true});
        checkCheckpoint(result);
        // Check the central directory and require the files needed to resume.
        for (const member of ['src\\BUILD.gn', 'src\\out\\Default\\build.ninja']) {
            const listing = await exec.getExecOutput('7z', ['l', '-slt', archive, member]);
            if (!listing.stdout.split(/\r?\n/).includes(`Path = ${member}`)) {
                throw Error(`Missing checkpoint file: ${member}`);
            }
        }
        for (let i = 0; i < 5; ++i) {
            try {
                await artifact.deleteArtifact(artifactName);
            } catch (e) {
                // ignored
            }
            try {
                await artifact.uploadArtifact(artifactName, ['C:\\ungoogled-chromium-windows\\artifacts.zip'],
                    'C:\\ungoogled-chromium-windows', {retentionDays: 4, compressionLevel: 0});
                break;
            } catch (e) {
                if (i === 4) throw e;
                console.error(`Upload artifact failed: ${e}`);
                // Wait 10 seconds between the attempts
                await new Promise(r => setTimeout(r, 10000));
            }
        }
        core.setOutput('finished', false);
    } else {
        throw new Error(`Build failed with exit code ${retCode}`);
    }
}

run().catch(err => core.setFailed(err.message));
