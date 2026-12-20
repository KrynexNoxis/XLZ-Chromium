// 7-Zip 26.06 reports some unresolved links twice (scan and read).
// Keep regular files, and only tolerate these precise Windows diagnostics.
const root = 'C:\\ungoogled-chromium-windows\\build\\src\\';
const invalid = 'The filename, directory name, or volume label syntax is incorrect.';
const missingPath = 'The system cannot find the path specified.';
const missingFile = 'The system cannot find the file specified.';
const allowed = new Map();
for (const name of `acorn baseline-browser-mapping browsers browserslist cssesc esbuild
    eslint flat js-yaml jsesc json5 karma license-checker lit-analyzer mime mkdirp
    mocha nanoid nopt parser resolve rimraf semver stylelint svgo tsc tsserver
    update-browserslist-db uuid wca web-component-analyzer which`.split(/\s+/)) {
    allowed.set(root + 'third_party\\devtools-frontend\\src\\node_modules\\.bin\\' + name, invalid);
}
for (const path of [
    'google-toolbox-for-mac\\include\\GoogleToolboxForMac\\GTMLogger.h',
    'google-toolbox-for-mac\\include\\GTMDefines.h',
    'securemessage\\include\\securemessage',
    'smhasher\\include\\src',
    'ukey2\\include\\securegcm',
]) {
    allowed.set(root + 'third_party\\nearby\\src\\third_party\\' + path, missingPath);
}
allowed.set(root + 'third_party\\webdriver\\pylib\\NOTICE', missingFile);
allowed.set(root + 'uc_staging\\depot_tools\\external_bin\\gsutil\\gsutil_5.35\\gsutil\\third_party\\mock\\docs\\changelog.txt', missingFile);

export function checkCheckpoint({exitCode, stdout, stderr}) {
    if (exitCode === 0) return;
    const lines = `${stdout}\n${stderr}`.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);
    const fail = () => { throw Error(`Unexpected 7-Zip checkpoint failure (${exitCode})`); };
    if (exitCode !== 1) fail();
    let count = 0;
    for (const [i, line] of lines.entries()) {
        if (line.startsWith('WARNING: Cannot open ')) continue;
        if (line.startsWith('WARNING: ')) {
            if (allowed.get(lines[i+1]) !== line.slice(9)) fail();
        } else if (line.startsWith(root) && line.includes(' : ')) {
            const [name, reason] = line.split(' : ');
            if (allowed.get(name) !== reason) fail();
            count++;
        } else if (/^ERROR/i.test(line)) fail();
    }
    const totals = lines.filter(s => /^(Scan WARNINGS:|WARNING: Cannot open )/.test(s));
    if (!count || totals.length !== 2 || !totals.includes(`Scan WARNINGS: ${count/2}`) ||
        !totals.includes(`WARNING: Cannot open ${count/2} files`)) fail();
}
