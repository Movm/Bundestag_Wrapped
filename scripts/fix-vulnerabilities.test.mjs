import assert from 'node:assert/strict';
import test from 'node:test';
import { affectedPackages, safeVersion, withFix } from './fix-vulnerabilities.mjs';

test('picks the lowest version outside every vulnerable range', () => {
  const published = ['1.4.4', '1.4.6', '1.5.0-rc.1', '1.5.0', '1.6.0', '2.0.0'];
  assert.equal(safeVersion('1.4.4', ['<=1.4.5', '>=1.4.3 <1.5.0'], published), '1.5.0');
});

test('never crosses a major, or a 0.x minor', () => {
  assert.equal(safeVersion('6.2.2', ['<8.1.0'], ['6.2.2', '6.3.0', '8.1.0']), null);
  assert.equal(safeVersion('0.4.1', ['<0.5.0'], ['0.4.1', '0.4.2', '0.5.0']), null);
});

test('adds an override limited to the affected major', () => {
  assert.deepEqual(withFix({}, '@a/b', '7.3.0', '7.3.1'), { '@a/b@>=7.0.0 <7.3.1': '7.3.1' });
});

test('moves an existing override instead of adding a second one', () => {
  assert.deepEqual(withFix({ 'hono@<4.13.16': '^4.13.16' }, 'hono', '4.13.19', '4.13.26'), {
    'hono@<4.13.26': '^4.13.26',
  });
  assert.deepEqual(withFix({ postcss: '8.5.34' }, 'postcss', '8.5.34', '8.5.35'), { postcss: '8.5.35' });
});

test('leaves overrides of other packages and majors alone', () => {
  const overrides = { 'glob@>=9 <14.0.2': '^14.0.2', 'globby': '1.0.0' };
  assert.deepEqual(withFix(overrides, 'glob', '7.0.0', '7.0.1'), { ...overrides, 'glob@>=7.0.0 <7.0.1': '7.0.1' });
});

test('an audit error is not mistaken for a clean audit', () => {
  assert.throws(() => affectedPackages({ error: { code: 'ERR' } }), /pnpm audit failed/);
});
