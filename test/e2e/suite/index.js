// The end-to-end test, run inside a VS Code of test where the five .vsix are installed (VSCODE-F-3). It reads the diagnostics that the
// embedded FML language server publishes, through the API of VS Code.
'use strict';

const vscode = require('vscode');
const assert = require('node:assert');
const path = require('path');

const TIMEOUT = 180000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errors(diagnostics) {
  return diagnostics.filter((d) => d.severity === vscode.DiagnosticSeverity.Error);
}

/**
 * Waits until the diagnostics of a document satisfy a predicate (the server analyses asynchronously, and restarts when the adapters change)
 */
async function waitForDiagnostics(uri, predicate, what) {
  const deadline = Date.now() + TIMEOUT;
  for (;;) {
    const diagnostics = vscode.languages.getDiagnostics(uri);
    if (predicate(diagnostics)) return diagnostics;
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${what}; diagnostics: ${JSON.stringify(diagnostics.map((d) => d.message))}`);
    }
    await sleep(250);
  }
}

async function open(...segments) {
  const document = await vscode.workspace.openTextDocument(path.join(process.env.FML_TEST_WORKSPACE, ...segments));
  await vscode.window.showTextDocument(document);
  return document.uri;
}

function log(message) {
  console.log(`[e2e] ${message}`);
}

exports.run = async function () {
  for (const id of ['openflexo.fml-language', 'openflexo.fml-json', 'openflexo.fml-csv', 'openflexo.fml-docx', 'openflexo.fml-owl']) {
    assert.ok(vscode.extensions.getExtension(id), `${id} is not installed`);
  }

  // A correct unit: its validation warnings ("has no behaviours", CORE-D-108) show that it was analysed; no error
  const ok = await open('Ok.fml', 'Ok.fml');
  const okDiagnostics = await waitForDiagnostics(ok, (d) => d.length > 0, 'the diagnostics of Ok.fml');
  assert.deepStrictEqual(errors(okDiagnostics).map((d) => d.message), [], 'Ok.fml has errors');
  log(`Ok.fml: ${okDiagnostics.length} warnings, no error`);

  // A unit with one mistake: its error at its line (line 8, index 7)
  const broken = await open('Broken.fml', 'Broken.fml');
  const brokenErrors = errors(await waitForDiagnostics(broken, (d) => errors(d).length > 0, 'the error of Broken.fml'));
  assert.strictEqual(brokenErrors.length, 1, `Broken.fml: ${JSON.stringify(brokenErrors.map((d) => d.message))}`);
  assert.match(brokenErrors[0].message, /Unresolved type Strin/);
  assert.strictEqual(brokenErrors[0].range.start.line, 7);
  log('Broken.fml: "Unresolved type Strin" at line 8');

  // A unit that uses JSON: no error with FML JSON installed
  const usesJson = await open('UsesJson.fml', 'UsesJson.fml');
  const jsonDiagnostics = await waitForDiagnostics(usesJson, (d) => d.length > 0, 'the diagnostics of UsesJson.fml');
  assert.deepStrictEqual(errors(jsonDiagnostics).map((d) => d.message), [], 'UsesJson.fml has errors with FML JSON installed');
  log('UsesJson.fml: no error with FML JSON');

  // Without FML JSON, the server restarts by itself and the unit gets the errors of a missing adapter
  await vscode.commands.executeCommand('workbench.extensions.uninstallExtension', 'openflexo.fml-json');
  log('FML JSON uninstalled');
  await waitForDiagnostics(usesJson, (d) => errors(d).some((e) => /JSONModelSlot/.test(e.message)),
    'the errors of UsesJson.fml once FML JSON is uninstalled');
  log('UsesJson.fml: errors about JSONModelSlot without FML JSON');
};
