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

/**
 * Waits until a correct unit has been analysed, and returns its diagnostics. A correct unit may publish no diagnostic at all, which
 * cannot be told from a unit not analysed yet (CORE-D-108): a mistake is typed at the end of the buffer, its error awaited, then removed,
 * and the diagnostics of the analysis of the restored text awaited. Nothing is saved.
 */
async function waitAnalysedWithoutError(uri, what) {
  const document = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
  const end = document.positionAt(document.getText().length);
  const mistake = '\nthis is not FML\n';
  const insert = new vscode.WorkspaceEdit();
  insert.insert(uri, end, mistake);
  assert.ok(await vscode.workspace.applyEdit(insert), `${what}: the mistake could not be typed`);
  await waitForDiagnostics(uri, (d) => errors(d).length > 0, `the error of the mistake typed in ${what}`);
  const remove = new vscode.WorkspaceEdit();
  remove.delete(uri, new vscode.Range(end, document.positionAt(document.getText().length)));
  assert.ok(await vscode.workspace.applyEdit(remove), `${what}: the mistake could not be removed`);
  assert.ok(!document.getText().includes('this is not FML'), `${what}: the mistake is still in the buffer`);
  return waitForDiagnostics(uri, (d) => errors(d).length === 0, `the diagnostics of ${what} once the mistake is removed`);
}

function log(message) {
  console.log(`[e2e] ${message}`);
}

exports.run = async function () {
  for (const id of ['openflexo.fml-language', 'openflexo.fml-json', 'openflexo.fml-csv', 'openflexo.fml-docx', 'openflexo.fml-owl']) {
    assert.ok(vscode.extensions.getExtension(id), `${id} is not installed`);
  }

  // A correct unit: no diagnostic at all once analysed
  const ok = await open('Ok.fml', 'Ok.fml');
  const okDiagnostics = await waitAnalysedWithoutError(ok, 'Ok.fml');
  assert.deepStrictEqual(okDiagnostics.map((d) => d.message), [], 'Ok.fml has diagnostics');
  log('Ok.fml: no diagnostic');

  // The view "FML" (VSCODE-F-5): the outline of the unit with the OpenFlexo natures, through the API of the extension
  const api = vscode.extensions.getExtension('openflexo.fml-language').exports;
  const outline = await api.outline(ok);
  const describe = (nodes) => nodes.map((n) => `${n.nature} ${n.name}` + (n.children.length ? `[${describe(n.children)}]` : '')).join(', ');
  assert.strictEqual(describe(outline), 'VirtualModel Ok[PrimitiveRole.String name, FlexoConcept Item[PrimitiveRole.Integer count]]');
  log(`Ok.fml: outline ${describe(outline)}`);

  // A unit with one mistake: its error at its line (line 8, index 7)
  const broken = await open('Broken.fml', 'Broken.fml');
  const brokenErrors = errors(await waitForDiagnostics(broken, (d) => errors(d).length > 0, 'the error of Broken.fml'));
  assert.strictEqual(brokenErrors.length, 1, `Broken.fml: ${JSON.stringify(brokenErrors.map((d) => d.message))}`);
  assert.match(brokenErrors[0].message, /Unresolved type Strin/);
  assert.strictEqual(brokenErrors[0].range.start.line, 7);
  log('Broken.fml: "Unresolved type Strin" at line 8');

  // A unit that uses JSON: no error with FML JSON installed
  const usesJson = await open('UsesJson.fml', 'UsesJson.fml');
  const jsonDiagnostics = await waitAnalysedWithoutError(usesJson, 'UsesJson.fml');
  assert.deepStrictEqual(errors(jsonDiagnostics).map((d) => d.message), [], 'UsesJson.fml has errors with FML JSON installed');
  log('UsesJson.fml: no error with FML JSON');

  // Without FML JSON, the server restarts by itself and the unit gets the errors of a missing adapter
  await vscode.commands.executeCommand('workbench.extensions.uninstallExtension', 'openflexo.fml-json');
  log('FML JSON uninstalled');
  await waitForDiagnostics(usesJson, (d) => errors(d).some((e) => /JSONModelSlot/.test(e.message)),
    'the errors of UsesJson.fml once FML JSON is uninstalled');
  log('UsesJson.fml: errors about JSONModelSlot without FML JSON');
};
