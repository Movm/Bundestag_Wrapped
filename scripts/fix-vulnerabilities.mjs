#!/usr/bin/env node
/**
 * Fixes known npm vulnerabilities, including transitive ones Dependabot leaves
 * open: runs `pnpm audit`, pins every affected package to the lowest safe
 * version of the SAME major via `pnpm.overrides`, and refreshes the lockfile.
 * What needs a major bump, or has no fix yet, is reported and left to a human.
 *
 *   node scripts/fix-vulnerabilities.mjs [--report <file.md>]
 *
 * Exits 0 when the audit ran; the report file is only written if something is left.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import semver from 'semver';

// Pinned by the Expo SDK (see CLAUDE.md): an override would break React Native.
const SDK_PINNED =
  /^(react|react-dom|expo|expo-.*|@expo\/.*|react-native|react-native-.*|@react-native\/.*|@shopify\/react-native-skia|jest-expo)$/;

const nameOf = (key) => key.slice(0, key.indexOf('@', 1) === -1 ? undefined : key.indexOf('@', 1));

/** Upper bound of semver-compatible updates: the major, or the minor for 0.x. */
const sameLine = (a, b) =>
  semver.major(a) === semver.major(b) && (semver.major(a) > 0 || semver.minor(a) === semver.minor(b));

/** Lowest published version above `installed`, same major, outside every vulnerable range. */
export function safeVersion(installed, ranges, published) {
  return (
    published
      .filter((v) => !semver.prerelease(v) && semver.gt(v, installed) && sameLine(v, installed))
      .sort(semver.compare)
      .find((v) => !ranges.some((range) => semver.satisfies(v, range))) ?? null
  );
}

/** Returns new overrides that lift `installed` of package `name` to `target`. */
export function withFix(overrides, name, installed, target) {
  const result = { ...overrides };
  // An own override that forces the vulnerable version has to move itself.
  const own = Object.keys(result).filter((key) => {
    if (nameOf(key) !== name) return false;
    const min = semver.validRange(result[key]) && semver.minVersion(result[key]);
    return min && sameLine(min, installed) && semver.lt(min, target);
  });
  for (const key of own) {
    const [prefix] = result[key].match(/^[\^~]?/);
    delete result[key];
    result[key.replace(/<\d+\.\d+\.\d+$/, `<${target}`)] = prefix + target;
  }
  if (own.length === 0) {
    const major = semver.major(installed);
    const floor = major > 0 ? `${major}.0.0` : `0.${semver.minor(installed)}.0`;
    result[`${name}@>=${floor} <${target}`] = target;
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Groups `pnpm audit --json` by package. */
export function affectedPackages(audit) {
  if (!audit.advisories) throw new Error(`pnpm audit failed: ${JSON.stringify(audit.error ?? audit)}`);
  const packages = new Map();
  for (const advisory of Object.values(audit.advisories)) {
    const entry = packages.get(advisory.module_name) ?? { versions: new Set(), advisories: [] };
    for (const finding of advisory.findings) entry.versions.add(finding.version);
    entry.advisories.push(advisory);
    packages.set(advisory.module_name, entry);
  }
  return packages;
}

function pnpmAudit() {
  // Exit code 1 only means "vulnerabilities found".
  const { stdout, stderr } = spawnSync('pnpm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  try {
    return affectedPackages(JSON.parse(stdout));
  } catch (error) {
    throw new Error(`${error.message}\n${stderr}`);
  }
}

function publishedVersions(name) {
  const versions = JSON.parse(execFileSync('npm', ['view', name, 'versions', '--json'], { encoding: 'utf8' }));
  return [versions].flat();
}

function main() {
  const reportFile = process.argv.includes('--report') && process.argv[process.argv.indexOf('--report') + 1];
  let remaining = pnpmAudit();

  // A fix can pull in another vulnerable version, so repeat a few times.
  for (let round = 0; round < 3 && remaining.size > 0; round += 1) {
    const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
    const before = JSON.stringify(manifest.pnpm.overrides);
    for (const [name, { versions, advisories }] of remaining) {
      if (SDK_PINNED.test(name)) continue;
      const published = publishedVersions(name);
      for (const installed of versions) {
        const target = safeVersion(installed, advisories.map((a) => a.vulnerable_versions), published);
        if (!target) continue;
        console.log(`${name} ${installed} -> ${target}`);
        manifest.pnpm.overrides = withFix(manifest.pnpm.overrides, name, installed, target);
      }
    }
    if (JSON.stringify(manifest.pnpm.overrides) === before) break;
    writeFileSync('package.json', `${JSON.stringify(manifest, null, 2)}\n`);
    execFileSync('pnpm', ['install', '--lockfile-only', '--no-frozen-lockfile', '--ignore-scripts'], { stdio: 'inherit' });
    remaining = pnpmAudit();
  }

  if (remaining.size === 0) {
    console.log('No known npm vulnerabilities left.');
    return;
  }
  const lines = [...remaining].flatMap(([name, { versions, advisories }]) =>
    advisories.map((a) => `| ${name} ${[...versions].join(', ')} | ${a.severity} | ${a.patched_versions} | ${a.url} |`),
  );
  const report = ['| npm package | Severity | Fixed in | Advisory |', '| --- | --- | --- | --- |', ...lines, ''].join('\n');
  console.log(`Needs a human (major bump, SDK pin or no fix yet):\n${report}`);
  if (reportFile) writeFileSync(reportFile, report);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
