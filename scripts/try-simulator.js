#!/usr/bin/env node
// Runs the sample SAP GUI scenarios (features/sapgui-samples.feature and the converted
// recordings in features/generated/) against the built-in fake SAP (no SAP, any OS).
// A script rather than `SAP_GUI_SIMULATOR=true playwright ...` in package.json,
// because that inline form does not work in Windows cmd.exe.
const { spawnSync } = require('node:child_process');

const gen = spawnSync('npx', ['bddgen'], { stdio: 'inherit', shell: true, env: { ...process.env, ENV: 'simulator' } });
if (gen.status !== 0) process.exit(gen.status ?? 1);

const result = spawnSync('npx', ['playwright', 'test', '--project=bdd', '--grep', '@sapgui', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ENV: 'simulator' },
});
process.exit(result.status ?? 1);
