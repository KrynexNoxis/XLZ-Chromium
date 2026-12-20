import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkCheckpoint} from './checkpoint.js';

const root = 'C:\\ungoogled-chromium-windows\\build\\src\\';
const reason = 'The filename, directory name, or volume label syntax is incorrect.';
const entries = ['acorn', 'eslint'].map(name =>
    `${root}third_party\\devtools-frontend\\src\\node_modules\\.bin\\${name} : ${reason}`);
const log = [...entries, 'Scan WARNINGS: 2', ...entries, 'WARNING: Cannot open 2 files'].join('\r\n');
const check = (stdout,exitCode=1) => checkCheckpoint({stdout,stderr:'',exitCode});

test('clean archive and known link diagnostics', () => {
    check('Everything is Ok',0);
    check(log);
});
test('unexpected paths, error reasons, totals and fatal exit codes fail closed', () => {
    for (const invalid of [log.replace('acorn','unknown'), log.replace(reason,'Access is denied.'),
        log.replace('2 files','3 files'), '', `ERROR: Disk full\n${log}`]) {
        assert.throws(()=>check(invalid));
    }
    for (const code of [2,7,8,255]) assert.throws(()=>check(log,code));
});
