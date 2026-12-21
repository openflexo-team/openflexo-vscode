// FML language support: starts the OpenFlexo FML language server (fml-lsp) over stdio and connects VS Code to it.
// - The server is embedded in the extension (server/fml-lsp, VSCODE-F-2) and started with a Java 17 or later found on the machine;
//   the setting fml.server.path replaces it by a server built locally.
// - The technology adapters are contributed by other extensions (contributes.fmlTechnologyAdapters, one extension per adapter) or given
//   by the setting fml.technologyAdapters.paths; their jars are added to the classpath of the server (VSCODE-F-1).
// - The view "FML" of the Explorer shows the unit of the active editor with the natures and the icons of OpenFlexo (VSCODE-F-5).
'use strict';

const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');
const { registerOutlineView } = require('./lib/outlineView');
const classpath = require('./lib/classpath');
const { findJava } = require('./lib/java');

const SETTINGS_THAT_RESTART = ['fml.server.path', 'fml.java.home', 'fml.server.vmArgs', 'fml.technologyAdapters.paths'];

let client;
let outlineView;
let output;
let adaptersKey = '';
// start, stop and restart run one after the other: two settings changes in a row, or an adapter installed while the server starts, would
// otherwise start two servers or stop one that is still starting
let queue = Promise.resolve();

function serialize(task) {
  const run = queue.then(task).catch((e) => log(`Error: ${e && e.message ? e.message : e}`));
  queue = run;
  return run;
}

function log(message) {
  output.info(`[FML extension] ${message}`);
}

/**
 * The bundles of the technology adapters: those of the setting fml.technologyAdapters.paths (a developer's builds), then those contributed
 * by the extensions that are installed and enabled. A bundle of the setting replaces the bundle of an extension for the same adapter
 */
function findBundles() {
  const fromSetting = [];
  const paths = vscode.workspace.getConfiguration('fml').get('technologyAdapters.paths') || [];
  for (const dir of paths) {
    try {
      fromSetting.push(classpath.readBundle(dir, 'the setting fml.technologyAdapters.paths'));
    } catch (e) {
      log(`${dir} (setting fml.technologyAdapters.paths) is ignored: ${e.message}`);
    }
  }
  const replaced = new Set(fromSetting.map((b) => b.name));
  const bundles = [...fromSetting];
  for (const extension of vscode.extensions.all) {
    const contributed = extension.packageJSON && extension.packageJSON.contributes && extension.packageJSON.contributes.fmlTechnologyAdapters;
    if (!Array.isArray(contributed)) continue;
    for (const adapter of contributed) {
      const dir = path.join(extension.extensionPath, adapter.bundle || 'bundle');
      try {
        const bundle = classpath.readBundle(dir, `extension ${extension.id}`);
        if (replaced.has(bundle.name)) {
          log(`${bundle.name}: the bundle of the setting fml.technologyAdapters.paths replaces the one of the extension ${extension.id}`);
        } else {
          bundles.push(bundle);
        }
      } catch (e) {
        log(`The adapter ${adapter.id || '?'} of the extension ${extension.id} is ignored: ${e.message}`);
      }
    }
  }
  return bundles;
}

/**
 * The key of the adapters in use: a change of it (an adapter extension installed, removed, enabled or disabled) restarts the server
 */
function keyOf(bundles) {
  return bundles.map((b) => `${b.dir}@${b.version}`).sort().join('|');
}

async function showError(message, javaProblem) {
  const choice = await vscode.window.showErrorMessage(message, ...(javaProblem ? ['Open settings', 'Install Java'] : ['Open settings']));
  if (choice === 'Open settings') {
    vscode.commands.executeCommand('workbench.action.openSettings', 'fml.');
  } else if (choice === 'Install Java') {
    vscode.env.openExternal(vscode.Uri.parse('https://adoptium.net/temurin/releases/?version=17'));
  }
}

/**
 * The local server of fml.server.path: its start script, with the jars of the adapters in FML_LSP_CLASSPATH
 */
function localServerOptions(command, javaHome, bundles) {
  if (!fs.existsSync(command)) {
    return { error: `The FML language server is not found at ${command} (setting fml.server.path). Build it with gradle :openflexo-core:fml-lsp:installDist, or clear the setting to use the server of the extension.` };
  }
  const env = { ...process.env };
  if (javaHome) env.JAVA_HOME = javaHome;
  // The same rule as for the embedded server (G3); the modules of the local server are left out when its manifest is there (bin/..)
  let server = { jars: [] };
  try {
    server = classpath.readServer(path.dirname(path.dirname(command)));
  } catch (e) {
    log(`No fml-lsp.json next to ${command}: the jars of the adapters are not compared with those of the server`);
  }
  const assembled = classpath.assembleClasspath(server, bundles);
  [...classpath.versionWarnings(server, bundles), ...assembled.warnings].forEach((w) => log(`Warning: ${w}`));
  const jars = assembled.jars.slice(server.jars.length);
  if (jars.length > 0) env.FML_LSP_CLASSPATH = jars.join(path.delimiter);
  log(`Server: ${command} (setting fml.server.path)`);
  return { command, transport: TransportKind.stdio, options: { env } };
}

/**
 * The server embedded in the extension, started with java and a Java argument file (H1: the classpath can exceed a Windows command line)
 */
async function embeddedServerOptions(context, javaHome, bundles) {
  const serverDir = context.asAbsolutePath(path.join('server', 'fml-lsp'));
  let server;
  try {
    server = classpath.readServer(serverDir);
  } catch (e) {
    return { error: `This build of the FML extension does not embed the language server (${e.message}). Set fml.server.path to a server built locally.` };
  }
  const java = await findJava(javaHome, process.env);
  (java.skipped || []).forEach((s) => log(`Java skipped: ${s}`));
  if (java.error) return { error: java.error, javaProblem: true };

  const assembled = classpath.assembleClasspath(server, bundles);
  [...classpath.versionWarnings(server, bundles), ...assembled.warnings].forEach((w) => log(`Warning: ${w}`));
  const userVmArgs = vscode.workspace.getConfiguration('fml').get('server.vmArgs') || [];
  const options = classpath.jvmOptions(server, bundles, userVmArgs);

  const storage = context.globalStorageUri.fsPath;
  fs.mkdirSync(storage, { recursive: true });
  // One file per extension host (per window): two windows may use different adapters
  const argFile = path.join(storage, `fml-lsp-${process.pid}.args`);
  fs.writeFileSync(argFile, classpath.argumentFile(options, assembled.jars, server.mainClass));

  log(`Server: fml-lsp ${server.version} (embedded), Java ${java.version} (${java.command}, from ${java.source})`);
  log(`JVM options: ${options.join(' ')}; ${assembled.jars.length} jars; arguments in ${argFile}`);
  return { command: java.command, args: [`@${argFile}`], transport: TransportKind.stdio };
}

async function start(context) {
  const config = vscode.workspace.getConfiguration('fml');
  const bundles = findBundles();
  adaptersKey = keyOf(bundles);
  log(bundles.length === 0
    ? 'Technology adapters: none besides FML and FML-RT (install an FML adapter extension, or set fml.technologyAdapters.paths)'
    : `Technology adapters: ${bundles.map((b) => `${b.name} ${b.version} (${b.source})`).join(', ')}`);

  const localServer = config.get('server.path');
  const options = localServer
    ? localServerOptions(localServer, config.get('java.home'), bundles)
    : await embeddedServerOptions(context, config.get('java.home'), bundles);
  if (options.error) {
    log(options.error);
    // Not awaited: the message stays until the user answers, and the queue must not wait for it
    showError(options.error, options.javaProblem);
    return;
  }
  const starting = new LanguageClient('fml', 'FML Language Server', options, {
    documentSelector: [{ scheme: 'file', language: 'fml' }],
    outputChannel: output
  });
  try {
    await starting.start();
    client = starting;
    if (outlineView) outlineView.refresh();
  } catch (e) {
    log(`The server could not start: ${e.message || e}`);
    vscode.window.showErrorMessage(`The FML language server could not start: ${e.message || e}`);
    if (outlineView) outlineView.refresh();
    try {
      await starting.dispose();
    } catch (ignored) {
      // A client that failed to start cannot be stopped: nothing left to release
    }
  }
}

async function stop() {
  if (client) {
    const stopping = client;
    client = undefined;
    // The view "FML" empties: it shows nothing it cannot follow (refreshed again once a server runs)
    if (outlineView) outlineView.refresh();
    // stop() sends shutdown, then exit; only a running client can be stopped
    if (stopping.isRunning()) {
      await stopping.stop();
    } else {
      try {
        await stopping.dispose();
      } catch (ignored) {
        // Already stopped
      }
    }
  }
}

function restart(context) {
  return serialize(async () => {
    await stop();
    await start(context);
  });
}

exports.activate = async function (context) {
  // The view "FML" of the Explorer (VSCODE-F-5)
  outlineView = registerOutlineView(context, () => client);
  // A log channel: the language client writes the standard error of the server and the protocol trace with its levels (info, error...)
  output = vscode.window.createOutputChannel('FML Language Server', { log: true });
  context.subscriptions.push(
    output,
    vscode.commands.registerCommand('fml.restartServer', () => restart(context)),
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (SETTINGS_THAT_RESTART.some((s) => event.affectsConfiguration(s))) {
        log('Settings changed: restarting the server');
        await restart(context);
      }
    }),
    vscode.extensions.onDidChange(() =>
      // An extension was installed, removed, enabled or disabled: restart only if the adapters changed. Checked in the queue, against the
      // adapters of the last start
      serialize(async () => {
        if (keyOf(findBundles()) !== adaptersKey) {
          log('Technology adapters changed: restarting the server');
          await stop();
          await start(context);
        }
      }))
  );
  await serialize(() => start(context));
  // For the end-to-end test and other extensions: the outline of a unit as the view "FML" shows it
  return { outline: (uri) => outlineView.outline(uri) };
};

exports.deactivate = () => serialize(stop);
