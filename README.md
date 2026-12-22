# FML (OpenFlexo) for VS Code

Support of FML, the modeling language of OpenFlexo, in VS Code. The extension embeds the OpenFlexo FML language server (`fml-lsp` of
`openflexo-core`), starts it with a Java of the machine and connects VS Code to it.

## What it gives

- **Diagnostics** of the FML units open in the editor, as you type: syntax errors, unresolved types, validation errors and warnings, at
  their place in the text.
- Completion of the FML keywords, hover on a keyword, rename by text (the first, simple features of the server).
- Syntax colouring of keywords, types, literals, annotations and comments (done by the extension, not by the server).
- **Technology adapters**, each in an extension of its own: **FML JSON**, **FML CSV**, **FML DocX**, **FML OWL** (`openflexo.fml-json`...).
  With one installed and enabled, the units that `use` that technology resolve; without it, its roles, behaviours and types are reported
  as unresolved. Disabling an adapter extension (for a workspace, or everywhere) or installing one restarts the server by itself.

The server analyses a unit `Foo.fml/Foo.fml` (a file `Foo.fml` inside a directory `Foo.fml`) that lies in a folder opened in VS Code: each
folder of the workspace is a resource center of its own. Nothing is ever saved by the server, but the resource center writes `.metadata`
files next to the units (`CORE-D-107`).

## Installing

- **A Java 17 or later** on the machine: the one of the setting `fml.java.home` if it is set (it must then be right), else the first
  Java 17+ of `JAVA_HOME` and of the `PATH` (the output channel says which were skipped). Without one, the extension says so and offers a
  link to Temurin.
- The extension: `code --install-extension fml-language-3.0.0.vsix`, or in the Extensions view, menu `...` then `Install from VSIX...`;
  then the adapter extensions you need (`fml-json-3.0.0.vsix`...), which require it.

Open a folder holding FML units, then a unit. Open the folder of your units, not the root of a repository (its `build/` or `bin/` copies
would be loaded too, with the same URIs).

## Settings

| Setting | What |
|---|---|
| `fml.java.home` | Java (17 or later) that runs the server, as a `JAVA_HOME` |
| `fml.server.vmArgs` | Options of the JVM of the server, after those of its manifest (`-Xmx512m -Djava.awt.headless=true`): `["-Xmx2g"]` for more memory |
| `fml.technologyAdapters.paths` | Folders of adapter bundles built locally (`bundle.json` and `lib/`: an `-lsp-bundle.zip` unzipped); one replaces the adapter extension of the same adapter |
| `fml.server.path` | A server built locally (`bin/fml-lsp` of `gradle :openflexo-core:fml-lsp:installDist`) instead of the embedded one; the adapters reach it through `FML_LSP_CLASSPATH` |
| `fml.trace.server` | Traces the protocol in the output channel (set the log level of the channel to *Trace*) |

The section **FML** of the Explorer shows the unit of the active editor with the natures and the icons of OpenFlexo (VirtualModel, concepts,
roles by nature, behaviours by kind); a click goes to the declaration.

The command **FML: Restart the FML language server** restarts it. The output channel **FML Language Server** shows what the extension
found (Java, server, adapters, duplicates between adapters) and what the server logs on its standard error.

A module present in several adapters in different versions is put once on the classpath, in its highest version, with a warning in the
output channel (`BUILD-F-11` aligns them at the source). The classpath is passed to Java in an argument file of the extension's storage.

## Developing the extension

Plain JavaScript, no build step, no runtime dependency besides `vscode-languageclient`; the scripts need Node 18 or later:

    npm install
    npm test                                              # unit tests (node --test)
    node scripts/prepare.js --from-local <GIT-3.0>        # server and adapter bundles from local builds, or
    node scripts/prepare.js [--version 3.0-SNAPSHOT]      # from Artifactory (maven.openflexo.org)
    npx @vscode/vsce package                              # fml-language-<version>.vsix
    node scripts/package-adapters.js                      # fml-json-<version>.vsix ...

`prepare.js` fills `server/fml-lsp/` (the `dist` zip of `fml-lsp`, `CORE-F-38`) and `adapters/<name>/bundle/` (the `lsp-bundle` zip of each
adapter, `BUILD-F-10`), and checks the SHA-256 of every jar against the manifests. The local builds are made from `openflexo-dev`:
`gradle :openflexo-core:fml-lsp:installDist` and `gradle :openflexo-json:json-ta:lspBundle` (and so on for each adapter).

The end-to-end test installs the five `.vsix` in a VS Code of test and checks the diagnostics of `test/fixtures/workspace` (a correct unit,
a unit with a mistake, a unit that uses JSON, with and without FML JSON):

    npm run test:e2e                                                   # downloads a VS Code of test into .vscode-test/
    VSCODE_EXECUTABLE="/Applications/Visual Studio Code.app/Contents/MacOS/Code" npm run test:e2e    # or uses an installed one

## Continuous integration

The Jenkins job `openflexo-vscode-3.0` (view 3.0) runs `scripts/ci.sh` after each build of the JSON, CSV, DocX or OWL adapter: unit tests,
server and bundles from Artifactory, version `3.0.<build number>`, packaging, end-to-end test under Xvnc. With its parameter `PUBLISH`, it
copies the five `.vsix`, the four adapter bundles and a `SHA256SUMS` to `downloads.openflexo.org/FML-VSCode/<OpenFlexo version>/<date>/`
(`FORCE` replaces a folder of the same day, `DRY_RUN` prepares it in `build/publish/` and sends nothing). The extensions are packaged as
pre-release while the embedded server is a snapshot. Nothing is archived on the Jenkins controller: the `.vsix` of the last build are in the
workspace of the job. `scripts/ci.sh` runs locally too.

The version `3.0.<build number>` comes from the job: never recreate it, or set its next build number above the last published one,
otherwise VS Code would not offer the update. The VS Code of the end-to-end test is pinned in `test/e2e/run.js`.

To try it without touching your own VS Code, install the `.vsix` files in an isolated profile:

    code --user-data-dir /tmp/fml-vsc/user --extensions-dir /tmp/fml-vsc/ext --install-extension fml-language-3.0.0.vsix
    code --user-data-dir /tmp/fml-vsc/user --extensions-dir /tmp/fml-vsc/ext --log openflexo.fml-language:trace <folder>

The icons (`icon.png`, `adapters/<name>/icon.png`, 256 x 256) are built from the Openflexo logo of `website` and the icon of each
technology in its `-ui` module (a label with its name for CSV, and for DocX, whose icon is a trademark), by
`java scripts/MakeIcons.java <GIT-3.0>` (a JDK 17, standard library only); the images are committed.
The icons of the view "FML" (`icons/fml/<nature>.png`, one per OpenFlexo nature of the request `fml/outline` of the server) are copied from
`FMLIconLibrary` of flexo-ui (openflexo-ui) with the rules of its `iconForObject` (markers abstract, overrides, empty, notify, sync,
property), on one canvas, by `java scripts/MakeFMLIcons.java <GIT-3.0>`.

The colouring grammar `syntaxes/fml.tmLanguage.json` and `language-configuration.json` are not versioned here: `prepare.js` copies them
from `editor/` of the distribution of the server (sources in `openflexo-core/fml-lsp/src/main/editor`).

Records: `BACKLOG.md` (`VSCODE-F-1` adapters, `VSCODE-F-2` embedded server, `VSCODE-F-3` CI, `VSCODE-F-4` publication).
