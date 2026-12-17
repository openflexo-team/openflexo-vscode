# FML (OpenFlexo) for VS Code

Support of FML, the modeling language of OpenFlexo, in VS Code. The extension starts the OpenFlexo FML language server (`fml-lsp` of
`openflexo-core`) and connects VS Code to it.

## What it gives

- **Diagnostics** of the FML units open in the editor, as you type: syntax errors, unresolved types, validation errors and warnings, at
  their place in the text (server feature `CORE-F-35`, phase 1).
- Completion of the FML keywords, hover on a keyword, rename by text (the first, simple features of the server).
- Syntax colouring of keywords, types, literals, annotations and comments (done by the extension, not by the server).

The server analyses a unit `Foo.fml/Foo.fml` (a file `Foo.fml` inside a directory `Foo.fml`) that lies in a folder opened in VS Code: each
folder of the workspace is a resource center of its own. Only the FML technology adapters are available, so a `use` of another technology
does not resolve. Nothing is ever saved by the server, but the resource center writes `.metadata` files next to the units.

## Setting up

1. Build the server, from `openflexo-dev`:

       ./gradlew :openflexo-core:fml-lsp:installDist

2. Install the extension: `code --install-extension fml-language-0.0.1.vsix`, or in the Extensions view, menu `...` then
   `Install from VSIX...`.
3. In the settings, set **`fml.server.path`** to `<GIT-3.0>/openflexo-core/fml-lsp/build/install/fml-lsp/bin/fml-lsp`.
   If the `java` of VS Code is not a Java 17 or later, set **`fml.java.home`** too.
4. Open a folder holding FML units, then a unit.

The command **FML: Restart the FML language server** restarts it (after a new `installDist`, for instance). The output channel
**FML Language Server** shows what the server logs (its standard error: everything appears as `[error]`, whatever its level). To see
every message exchanged, set **`fml.trace.server`** to `verbose` and the log level of that channel to *Trace* (gear of the Output view).

The server is started when the first FML unit is opened. Each folder of the workspace becomes a resource center: open the folder that
holds your FML units, not the root of a repository (its `build/` or `bin/` copies would be loaded too, with the same URIs).

## Developing the extension

Plain JavaScript, no build step: `npm install`, then open this folder in VS Code and press F5 (a second window, *Extension Development
Host*, runs the extension). `npx @vscode/vsce package` builds the `.vsix`.

The colouring grammar `syntaxes/fml.tmLanguage.json` was generated from the keywords of `FMLKeywords` (flexo-foundation) and the tokens
of `fml.sablecc`: regenerate it when they change.
