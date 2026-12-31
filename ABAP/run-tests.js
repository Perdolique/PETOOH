import { execFileSync } from 'node:child_process';

// The translated loop can keep the Node test runner from processing its own timer.
for (const args of [
    ['.test/output/index.mjs', '--filter', 'ZPETOOH'],
    ['--test', '--test-isolation=none', 'conformance.test.js'],
]) {
    execFileSync(process.execPath, args, { stdio: 'inherit', timeout: 120_000 });
}
