// The view "FML" of the Explorer (VSCODE-F-5): the outline of the unit of the active editor, as the request fml/outline of the server gives
// it, with the natures and the icons of OpenFlexo; a click goes to the declaration.
'use strict';

const vscode = require('vscode');
const { iconFile, nodeIds } = require('./outline');

class FMLOutlineProvider {
  /**
   * @param extensionUri the folder of the extension (its icons/fml)
   * @param getClient returns the running language client, or undefined
   */
  constructor(extensionUri, getClient) {
    this.extensionUri = extensionUri;
    this.getClient = getClient;
    this.emitter = new vscode.EventEmitter();
    this.onDidChangeTreeData = this.emitter.event;
    // The last outline given for each document: kept while the server has none to give (a buffer that does not parse), as the Outline
    // view of VS Code does
    this.lastOutlines = new Map();
  }

  refresh() {
    this.emitter.fire(undefined);
  }

  /**
   * The nodes of the unit of a document: those the server gives, else the last ones it gave for that document (it gives none while the
   * buffer does not parse), else []. No server running: [] (the view must not show a tree it cannot follow)
   */
  async outline(uri) {
    const client = this.getClient();
    const key = uri.toString();
    if (!client) {
      this.lastOutlines.delete(key);
      return [];
    }
    let nodes;
    try {
      nodes = await client.sendRequest('fml/outline', { uri: key });
    } catch (e) {
      nodes = undefined;
    }
    if (Array.isArray(nodes)) {
      this.lastOutlines.set(key, nodes);
      return nodes;
    }
    return this.lastOutlines.get(key) || [];
  }

  /** Forget the outline of a document closed */
  forget(uri) {
    this.lastOutlines.delete(uri.toString());
  }

  async getChildren(element) {
    if (element) return element.node.children.map((node) => ({ node, uri: element.uri, ids: element.ids }));
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'fml') return [];
    const uri = editor.document.uri;
    const nodes = await this.outline(uri);
    // The editor changed while the server answered: the answer is not for the view any more
    if (vscode.window.activeTextEditor !== editor) return [];
    const ids = nodeIds(uri.toString(), nodes);
    return nodes.map((node) => ({ node, uri, ids }));
  }

  getTreeItem(element) {
    const { node, uri } = element;
    const hasChildren = node.children && node.children.length > 0;
    const item = new vscode.TreeItem(node.name,
      hasChildren ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None);
    // A stable identifier: VS Code keeps what the user expanded or collapsed from one analysis to the next
    item.id = element.ids.get(node);
    item.description = node.detail || undefined;
    item.tooltip = `${node.nature}${node.abstractDeclaration ? ' (abstract)' : ''}${node.overridesDeclaration ? ' (overrides)' : ''}: `
      + `${node.name}${node.detail ? ` ${node.detail}` : ''}`;
    item.iconPath = vscode.Uri.joinPath(this.extensionUri, 'icons', 'fml', iconFile(node));
    const start = node.selectionRange ? node.selectionRange.start : node.range.start;
    const end = node.selectionRange ? node.selectionRange.end : node.range.start;
    item.command = {
      command: 'vscode.open',
      title: 'Go to the declaration',
      arguments: [uri, { selection: new vscode.Range(start.line, start.character, end.line, end.character) }]
    };
    return item;
  }
}

/**
 * Registers the view and keeps it up to date: when the active editor changes, and when the server publishes the diagnostics of the
 * document of the active editor (it has just analysed it)
 */
function registerOutlineView(context, getClient) {
  const provider = new FMLOutlineProvider(context.extensionUri, getClient);
  const updateContext = () => vscode.commands.executeCommand('setContext', 'fml.outlineAvailable',
    !!vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.languageId === 'fml');
  updateContext();
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('fmlOutline', provider),
    vscode.window.onDidChangeActiveTextEditor(() => {
      updateContext();
      provider.refresh();
    }),
    vscode.workspace.onDidCloseTextDocument((document) => provider.forget(document.uri)),
    vscode.languages.onDidChangeDiagnostics((event) => {
      const editor = vscode.window.activeTextEditor;
      if (editor && event.uris.some((uri) => uri.toString() === editor.document.uri.toString())) provider.refresh();
    })
  );
  return provider;
}

module.exports = { FMLOutlineProvider, registerOutlineView };
