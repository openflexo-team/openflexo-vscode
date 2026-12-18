// Finding the Java that runs the FML language server (VSCODE-F-2): the setting fml.java.home, then JAVA_HOME, then the java of the PATH.
// Its version is read from java.specification.version before the server is started: the server needs Java 17 or later.
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const MINIMUM_JAVA = 17;

function javaExecutable(home) {
  return path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
}

/**
 * @returns the candidates, in order: [{ command, source }]
 */
function javaCandidates(settingHome, env) {
  const candidates = [];
  if (settingHome) candidates.push({ command: javaExecutable(settingHome), source: 'the setting fml.java.home', home: settingHome });
  if (env.JAVA_HOME) candidates.push({ command: javaExecutable(env.JAVA_HOME), source: 'JAVA_HOME', home: env.JAVA_HOME });
  candidates.push({ command: process.platform === 'win32' ? 'java.exe' : 'java', source: 'the PATH' });
  return candidates;
}

/**
 * @returns the major version of a java.specification.version (8 for 1.8, 17 for 17), null when it cannot be read
 */
function parseSpecificationVersion(output) {
  const m = /java\.specification\.version\s*=\s*([0-9.]+)/.exec(output || '');
  if (!m) return null;
  const parts = m[1].split('.');
  return Number(parts[0] === '1' && parts.length > 1 ? parts[1] : parts[0]);
}

function readVersion(command) {
  return new Promise((resolve) => {
    execFile(command, ['-XshowSettings:properties', '-version'], { timeout: 20000 }, (error, stdout, stderr) => {
      if (error && error.code === 'ENOENT') {
        resolve(null);
        return;
      }
      resolve(parseSpecificationVersion(`${stderr || ''}\n${stdout || ''}`));
    });
  });
}

/**
 * The first candidate that is a Java 17 or later, with its version. The setting fml.java.home is the user's choice: when it names a missing,
 * broken or too old Java, that is an error, not a reason to take another one. JAVA_HOME and the PATH are only candidates: one that does not
 * fit is skipped, and said so in `skipped`.
 * @returns {Promise<{ command, version, source, skipped } | { error, skipped }>}
 */
async function findJava(settingHome, env) {
  const skipped = [];
  for (const candidate of javaCandidates(settingHome, env)) {
    const fromSetting = candidate.source === 'the setting fml.java.home';
    if (candidate.home && !fs.existsSync(candidate.command)) {
      if (fromSetting) return { error: `There is no Java in ${settingHome} (setting fml.java.home): ${candidate.command} does not exist.`, skipped };
      skipped.push(`${candidate.source}: ${candidate.command} does not exist`);
      continue;
    }
    const version = await readVersion(candidate.command);
    if (version === null) {
      if (fromSetting) return { error: `${candidate.command} (setting fml.java.home) could not be run, or did not give its version.`, skipped };
      if (candidate.home) skipped.push(`${candidate.source}: ${candidate.command} could not be run`);
      continue;
    }
    if (version < MINIMUM_JAVA) {
      const message = `the Java of ${candidate.source} is Java ${version} (${candidate.command})`;
      if (fromSetting) return { error: `The FML language server needs Java ${MINIMUM_JAVA} or later; ${message}.`, skipped };
      skipped.push(`${message}, older than ${MINIMUM_JAVA}`);
      continue;
    }
    return { command: candidate.command, version, source: candidate.source, skipped };
  }
  const why = skipped.length > 0 ? ` (${skipped.join('; ')})` : '';
  return { error: `No Java ${MINIMUM_JAVA} or later was found through the setting fml.java.home, JAVA_HOME or the PATH${why}.`, skipped };
}

module.exports = { MINIMUM_JAVA, javaCandidates, parseSpecificationVersion, findJava };
