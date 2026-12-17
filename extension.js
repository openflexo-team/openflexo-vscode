// FML language support: starts the OpenFlexo FML language server (fml-lsp, CORE-F-35) over stdio and connects VS Code to it.
const vscode = require('vscode');
const fs = require('fs');
const { LanguageClient, TransportKind } = require('vscode-languageclient/node');

let client;

function serverOptions() {
  const config = vscode.workspace.getConfiguration('fml');
  const command = config.get('server.path');
  if (!command) {
    return { error: 'The path of the FML language server is not set (setting fml.server.path).' };
  }
  if (!fs.existsSync(command)) {
    return { error: `The FML language server is not found at ${command} (setting fml.server.path). Build it with gradle :openflexo-core:fml-lsp:installDist.` };
  }
  const env = { ...process.env };
  const javaHome = config.get('java.home');
  if (javaHome) {
    env.JAVA_HOME = javaHome;
  }
  return { command, transport: TransportKind.stdio, options: { env } };
}

async function start() {
  const options = serverOptions();
  if (options.error) {
    const choice = await vscode.window.showErrorMessage(options.error, 'Open settings');
    if (choice === 'Open settings') {
      vscode.commands.executeCommand('workbench.action.openSettings', 'fml.');
    }
    return;
  }
  client = new LanguageClient('fml', 'FML Language Server', options, {
    documentSelector: [{ scheme: 'file', language: 'fml' }]
  });
  try {
    await client.start();
  } catch (e) {
    vscode.window.showErrorMessage(`The FML language server could not start: ${e.message || e}`);
  }
}

async function stop() {
  if (client) {
    const stopping = client;
    client = undefined;
    // stop() sends shutdown, then exit
    await stopping.stop();
  }
}

exports.activate = async function (context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('fml.restartServer', async () => {
      await stop();
      await start();
    }),
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (event.affectsConfiguration('fml.server.path') || event.affectsConfiguration('fml.java.home')) {
        await stop();
        await start();
      }
    })
  );
  await start();
};

exports.deactivate = stop;
