# FML (OpenFlexo) for VS Code

Support of FML, the modeling language of OpenFlexo, in VS Code. The extension embeds the OpenFlexo FML language server (`fml-lsp` of
`openflexo-core`), starts it with a Java of the machine and connects VS Code to it.

## What it gives

- **Diagnostics** of the FML units open in the editor, as you type: syntax errors, unresolved types, validation errors and warnings, at
  their place in the text.
- Completion of the FML keywords, hover on a keyword, rename by text (the first, simple features of the server).
- Syntax colouring of keywords, types, literals, annotations and comments (done by the extension, not by the server).
- **Technology adapters**, each in an extension of its own: **FML JSON**, **FML CSV**, **FML XLSX**... ([all of them](#technology-adapters)).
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

## Technology adapters

<!-- adapters:begin (written by scripts/make-adapters.js) -->

| Extension | For the units that use |
|---|---|
| **FML JSON** (`openflexo.fml-json`) | JSON documents |
| **FML CSV** (`openflexo.fml-csv`) | CSV files |
| **FML DocX** (`openflexo.fml-docx`) | Word documents |
| **FML OWL** (`openflexo.fml-owl`) | OWL ontologies |
| **FML B** (`openflexo.fml-b`) | B machines |
| **FML Diagram** (`openflexo.fml-diagram`) | OpenFlexo diagrams |
| **FML EMF** (`openflexo.fml-emf`) | EMF models |
| **FML Java** (`openflexo.fml-java`) | Java sources |
| **FML JDBC** (`openflexo.fml-jdbc`) | relational databases |
| **FML Kafka** (`openflexo.fml-kafka`) | Kafka servers |
| **FML Markdown** (`openflexo.fml-markdown`) | Markdown documents |
| **FML MCP** (`openflexo.fml-mcp`) | MCP servers |
| **FML ODT** (`openflexo.fml-odt`) | OpenDocument texts |
| **FML OPC UA** (`openflexo.fml-opcua`) | OPC UA servers |
| **FML OSLC** (`openflexo.fml-oslc`) | OSLC services |
| **FML PDF** (`openflexo.fml-pdf`) | PDF documents |
| **FML PPTX** (`openflexo.fml-pptx`) | PowerPoint presentations |
| **FML REST** (`openflexo.fml-rest`) | REST services |
| **FML Rhapsody** (`openflexo.fml-rhapsody`) | Rhapsody projects |
| **FML XLSX** (`openflexo.fml-xlsx`) | Excel workbooks |
| **FML XML** (`openflexo.fml-xml`) | XML documents |

<!-- adapters:end -->

### Adding a technology adapter

The bundle of an adapter needs no work: the build plugin of OpenFlexo makes one for every module named `*-ta` (`BUILD-F-10`), published on
Artifactory with its jar. To give it an extension here and a feature in Eclipse:

1. Add an entry to `adapters.json`: `name` (lower-case letters and digits: it is in the identifier `openflexo.fml-<name>`, never changed once
   published), `label`, `uses` (what its units use, in the plural), `modelSlot` and `type` (a model slot and the type of its property: the
   test writes a unit with them), `icon` (`text:<LABEL>:<RRGGBB>`; never the logo of a product). `module` and `repository` only when they are
   not `<name>-ta` and `openflexo-<name>`.
2. `node scripts/make-adapters.js <GIT-3.0>` writes the files of this repository, of `openflexo-eclipse` and of the download page
   (`website`; then run its `scripts/stamp_downloads_page.py`), to be committed.
3. `node scripts/prepare.js --from-local <GIT-3.0>`, then `npm run test:adapters`: the server starts with all the adapters together, and the unit
   of each one is analysed. An adapter that fails here must not be published: its users would get no diagnostic, or false ones.
4. Add the Jenkins job of the adapter to the upstream jobs of `openflexo-vscode-3.0` and `openflexo-eclipse-3.0`.

`node scripts/make-adapters.js <GIT-3.0> --check` changes nothing and fails when a file is not up to date, or when an adapter of the workspace
is neither in the catalogue nor in its `excluded` list, which gives the reason.

## Developing the extension

Plain JavaScript, no build step, no runtime dependency besides `vscode-languageclient`; the scripts need Node 18 or later:

    npm install
    npm test                                              # unit tests (node --test)
    npm run test:adapters                                 # the server with all the adapters (after prepare.js)
    node scripts/prepare.js --from-local <GIT-3.0>        # server and adapter bundles from local builds, or
    node scripts/prepare.js [--version 3.0-SNAPSHOT]      # from Artifactory (maven.openflexo.org)
    npx @vscode/vsce package                              # fml-language-<version>.vsix
    node scripts/package-adapters.js                      # fml-json-<version>.vsix ...

`prepare.js` fills `server/fml-lsp/` (the `dist` zip of `fml-lsp`, `CORE-F-38`) and `adapters/<name>/bundle/` (the `lsp-bundle` zip of each
adapter, `BUILD-F-10`), and checks the SHA-256 of every jar against the manifests. The local builds are made from `openflexo-dev`:
`gradle :openflexo-core:fml-lsp:installDist` and `gradle :openflexo-json:json-ta:lspBundle` (and so on for each adapter).

The end-to-end test installs all the `.vsix` in a VS Code of test and checks the diagnostics of `test/fixtures/workspace` (a correct unit,
a unit with a mistake, a unit that uses JSON, with and without FML JSON):

    npm run test:e2e                                                   # downloads a VS Code of test into .vscode-test/
    VSCODE_EXECUTABLE="/Applications/Visual Studio Code.app/Contents/MacOS/Code" npm run test:e2e    # or uses an installed one

## Continuous integration

The Jenkins job `openflexo-vscode-3.0` (view 3.0) runs `scripts/ci.sh` after the builds of its upstream jobs (adapters): unit tests,
server and bundles from Artifactory, test of all the adapters together, version `3.0.<build number>`, packaging, end-to-end test under Xvnc. With its parameter `PUBLISH`, it
copies the `.vsix`, the adapter bundles and a `SHA256SUMS` to `downloads.openflexo.org/FML-VSCode/<OpenFlexo version>/<date>/`
(`FORCE` replaces a folder of the same day, `DRY_RUN` prepares it in `build/publish/` and sends nothing). The extensions are packaged as
pre-release while the embedded server is a snapshot. Nothing is archived on the Jenkins controller: the `.vsix` of the last build are in the
workspace of the job. `scripts/ci.sh` runs locally too.

The version `3.0.<build number>` comes from the job: never recreate it, or set its next build number above the last published one,
otherwise VS Code would not offer the update. The VS Code of the end-to-end test is pinned in `test/e2e/run.js`.

To try it without touching your own VS Code, install the `.vsix` files in an isolated profile:

    code --user-data-dir /tmp/fml-vsc/user --extensions-dir /tmp/fml-vsc/ext --install-extension fml-language-3.0.0.vsix
    code --user-data-dir /tmp/fml-vsc/user --extensions-dir /tmp/fml-vsc/ext --log openflexo.fml-language:trace <folder>

The icons (`icon.png`, `adapters/<name>/icon.png`, 256 x 256) are built from the Openflexo logo of `website` and, for an adapter, a label with
the name of its technology (`icon` of `adapters.json`; JSON and OWL have the image of their adapter), by `scripts/MakeIcons.java` (a JDK 17, standard library only), which
`make-adapters.js` runs for the missing ones; the images are committed.
The icons of the view "FML" (`icons/fml/<nature>.png`, one per OpenFlexo nature of the request `fml/outline` of the server) are copied from
`FMLIconLibrary` of flexo-ui (openflexo-ui) with the rules of its `iconForObject` (markers abstract, overrides, empty, notify, sync,
property), on one canvas, by `java scripts/MakeFMLIcons.java <GIT-3.0>`.

The colouring grammar `syntaxes/fml.tmLanguage.json` and `language-configuration.json` are not versioned here: `prepare.js` copies them
from `editor/` of the distribution of the server (sources in `openflexo-core/fml-lsp/src/main/editor`).

Records: `BACKLOG.md` (`VSCODE-F-1` adapters, `VSCODE-F-2` embedded server, `VSCODE-F-3` CI, `VSCODE-F-4` publication).
