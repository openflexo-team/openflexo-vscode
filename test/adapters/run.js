#!/usr/bin/env node
// Starts the embedded FML language server with the bundles of all the adapters of adapters.json together, as a user who installs every
// extension does, and has it analyse one unit per adapter: a property of the type `type` with the model slot `modelSlot`, and a mistake.
// It fails when the server stops, when a unit is not analysed (its mistake is not reported), or when its adapter does not resolve.
// The classes `modelSlot` and `type` are looked for in the bundle too: the server says nothing of a type that does not exist. Other errors of a
// unit are not failures: the model slots of EMF and REST want a metamodel or a virtual model, which these units do not give.
// Needs scripts/prepare.js to have been run, and a Java 17 (JAVA_HOME or PATH); no VS Code, no display.
//   node test/adapters/run.js [<name>...]       all the adapters, or only those named (to find which one is at fault)
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { ROOT, readCatalogue, simpleName } = require('../../scripts/adapters');
const cp = require('../../lib/classpath');
const { findJava } = require('../../lib/java');

const TIMEOUT = Number(process.env.FML_TEST_TIMEOUT || 120) * 1000;
// After the mistake of every unit is reported: the diagnostics of a last analysis, if one is running
const SETTLE = 2000;
const MISTAKE = 'Strin';
const UNRESOLVED = /Cannot find|Cannot resolve|Unresolved|not available|Internal error/i;

function unitName(adapter) {
  return `Uses${adapter.name[0].toUpperCase()}${adapter.name.substring(1)}`;
}

function unitText(adapter) {
  const name = unitName(adapter);
  return `use ${adapter.modelSlot} as TA;

import ${adapter.type};

@URI("http://openflexo.org/vscode/test/${name}.fml")
@Version("0.1")
model ${name} {
	${simpleName(adapter.type)} resource with ${simpleName(adapter.modelSlot)}();
	${MISTAKE} mistake;
}
`;
}

/** @returns the classes of the catalogue that no jar of the bundle holds (the names of the entries of a jar are not compressed) */
function missingClasses(adapter, bundle) {
  const jars = bundle.jars.map((jar) => fs.readFileSync(jar.path));
  return [adapter.modelSlot, adapter.type].filter((name) => !jars.some((jar) => jar.includes(`${name.replace(/\./g, '/')}.class`)));
}

/** The messages of the language server protocol, over the standard streams of the server */
function connect(server, onMessage) {
  let buffer = Buffer.alloc(0);
  server.stdout.on('data', (data) => {
    buffer = Buffer.concat([buffer, data]);
    for (;;) {
      const end = buffer.indexOf('\r\n\r\n');
      if (end < 0) return;
      const length = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, end).toString())[1]);
      if (buffer.length < end + 4 + length) return;
      const message = JSON.parse(buffer.subarray(end + 4, end + 4 + length).toString('utf8'));
      buffer = buffer.subarray(end + 4 + length);
      onMessage(message);
    }
  });
  // A server that stops closes its input: said by its exit, not by an error of the stream
  server.stdin.on('error', () => {});
  return (message) => {
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
    server.stdin.write(`Content-Length: ${body.length}\r\n\r\n`);
    server.stdin.write(body);
  };
}

/** @returns {Promise<{ diagnostics: Map, stopped: string|null }>} the last diagnostics of each unit, by URI */
function analyse(server, workspace, units) {
  return new Promise((resolve) => {
    const diagnostics = new Map();
    let settling = null;
    const finish = (stopped) => {
      clearTimeout(timer);
      clearTimeout(settling);
      resolve({ diagnostics, stopped });
    };
    const timer = setTimeout(() => finish(null), TIMEOUT);
    server.on('error', (e) => finish(e.message));
    server.on('exit', (code) => finish(`the server stopped (exit code ${code})`));
    const root = pathToFileURL(workspace).href;
    const send = connect(server, (message) => {
      if (message.id === 1 && !message.method) {
        send({ method: 'initialized', params: {} });
        for (const [uri, unit] of units) {
          send({ method: 'textDocument/didOpen', params: { textDocument: { uri, languageId: 'fml', version: 1, text: unit.text } } });
        }
      } else if (message.method === 'textDocument/publishDiagnostics') {
        const uri = pathToFileURL(new URL(message.params.uri).pathname).href;
        diagnostics.set(uri, message.params.diagnostics);
        const complete = [...units.keys()].every((u) => (diagnostics.get(u) || []).some(isMistake));
        if (complete && !settling) settling = setTimeout(() => finish(null), SETTLE);
      } else if (message.method && message.id !== undefined) {
        send({ id: message.id, result: null });
      }
    });
    send({
      id: 1,
      method: 'initialize',
      params: { processId: process.pid, rootUri: root, workspaceFolders: [{ uri: root, name: 'adapters' }], capabilities: {} }
    });
  });
}

function isMistake(diagnostic) {
  return new RegExp(`\\b${MISTAKE}\\b`).test(diagnostic.message);
}

async function main() {
  const names = process.argv.slice(2);
  const all = readCatalogue().adapters;
  const unknown = names.filter((n) => !all.some((a) => a.name === n));
  if (unknown.length > 0) throw new Error(`not in adapters.json: ${unknown.join(', ')}`);
  const adapters = all.filter((a) => names.length === 0 || names.includes(a.name));

  const distribution = cp.readServer(path.join(ROOT, 'server', 'fml-lsp'));
  const bundles = adapters.map((a) => cp.readBundle(path.join(ROOT, 'adapters', a.name, 'bundle')));
  const { jars, warnings } = cp.assembleClasspath(distribution, bundles);
  warnings.forEach((w) => console.log(`Versions: ${w}`));
  const java = await findJava(null, process.env);
  if (java.error) throw new Error(java.error);

  // The real path: the server answers with it (/var is a link on macOS)
  const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fml-adapters-')));
  const workspace = path.join(work, 'workspace');
  const units = new Map();
  for (const adapter of adapters) {
    const folder = path.join(workspace, `${unitName(adapter)}.fml`);
    const file = path.join(folder, `${unitName(adapter)}.fml`);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, unitText(adapter));
    units.set(pathToFileURL(file).href, { adapter, text: unitText(adapter) });
  }
  const log = path.join(ROOT, 'build', 'adapters-test-server.log');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const argumentFile = path.join(work, 'server.args');
  fs.writeFileSync(argumentFile, cp.argumentFile(cp.jvmOptions(distribution, bundles, []), jars, distribution.mainClass));
  console.log(`${adapters.length} adapters, ${jars.length} jars, ${java.command} (Java ${java.version})`);
  const server = spawn(java.command, [`@${argumentFile}`], { stdio: ['pipe', 'pipe', fs.openSync(log, 'w')] });
  const start = Date.now();
  let result;
  try {
    result = await analyse(server, workspace, units);
  } finally {
    server.removeAllListeners('exit');
    // Not SIGTERM: a server that hangs would keep this process, and the job, waiting
    server.kill('SIGKILL');
    fs.rmSync(work, { recursive: true, force: true });
  }

  const failures = result.stopped ? [result.stopped] : [];
  adapters.forEach((adapter, i) => missingClasses(adapter, bundles[i])
    .forEach((name) => failures.push(`${adapter.module}: ${name}, in adapters.json, is not in its bundle`)));
  for (const [uri, { adapter }] of units) {
    const found = result.diagnostics.get(uri) || [];
    const unresolved = found.filter((d) => !isMistake(d) && UNRESOLVED.test(d.message)).map((d) => d.message);
    if (unresolved.length > 0) failures.push(`${adapter.module}: ${unresolved.join(' | ')}`);
    else if (!found.some(isMistake)) failures.push(`${adapter.module}: its unit was not analysed`);
    else console.log(`${adapter.module}: resolved`);
  }
  console.log(`${((Date.now() - start) / 1000).toFixed(1)} s, log of the server in ${log}`);
  if (failures.length > 0) {
    failures.forEach((f) => console.error(`FAILED ${f}`));
    throw new Error('the adapters do not work together; run it with the names of some adapters to find which one is at fault');
  }
}

main().catch((e) => {
  console.error(`Adapters test failed: ${e.message}`);
  process.exit(1);
});
