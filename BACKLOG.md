# openflexo-vscode — Backlog

Features and evolutions to develop in openflexo-vscode, the VS Code extension for FML. Known bugs go to `KNOWN_DEFECTS.md`
(identifiers `VSCODE-D-<n>`), not here. What the FML language server itself does is recorded in openflexo-core (`CORE-F-<n>`).

Identifiers are stable and never reused: `VSCODE-F-<n>`. Reference them from commits and from other entries.

Status legend: `TODO` · `IN PROGRESS` · `BLOCKED` · `NOT REPRODUCED` · `DONE` · `DEFERRED`.

---

## Technology adapters

### VSCODE-F-1 — Choose the technology adapters the FML language server supports  ·  `DONE`

**GitHub:** [openflexo-team/openflexo-vscode#1](https://github.com/openflexo-team/openflexo-vscode/issues/1)

**Problem (2026-12-17).** The extension starts the start script `bin/fml-lsp` of the server, whose classpath is fixed: the server only
knows the core technology adapters (FML, FML-RT), and a unit that uses another technology (JSON, CSV, Excel, OWL...) is reported as
unresolved. The server side of the question, and the experiment that validates the principle, are `CORE-F-37` in openflexo-core: an adapter
is supported as soon as its jars are on the main classpath of the server JVM (5 extra jars for JSON); they cannot be loaded later in another
class loader. The bundle of jars of each adapter is `BUILD-F-10` in openflexo-buildplugin.

**Goal.** The user chooses the adapters, and the extension starts the server with them.
1. **The extension builds the classpath.** It starts `java -cp <server jars>:<bundles of the chosen adapters>` with the launcher class
   `org.openflexo.foundation.lsp.FMLLanguageServerLauncher`, instead of the start script; `fml.java.home` gives the Java.
2. **One VS Code extension per adapter** ("FML JSON", "FML CSV"...). This extension declares a contribution point
   `contributes.fmlTechnologyAdapters`; an adapter extension carries the bundle of its adapter (`BUILD-F-10`) and declares there the folder
   of its jars; this extension collects them from the installed and enabled extensions (`vscode.extensions.all`) at startup. Installing,
   updating or disabling such an extension (per workspace if wished) enables or disables the adapter: the Extensions view is the choice.
3. **A setting for a developer**, `fml.technologyAdapters.paths`: folders of bundles built locally, added after those of the extensions.
   A module present in several bundles (in different versions) is put once on the classpath, in its highest version, with a warning in
   the output channel: the `bundle.json` of each bundle gives the coordinates of its jars (decision G3, 2026-12-17; `BUILD-F-11` in
   openflexo-buildplugin aligns the versions at the source).
4. **The heap of the server** follows the bundles (the advised heap of their `bundle.json`), with a setting to override it.
5. **Restart on change**: installing, removing or disabling an adapter extension, or changing the setting, restarts the server, as a change
   of `fml.server.path` does.

**Decided with the user (2026-12-17, see `CORE-F-37` in openflexo-core).** Extension points plus the developer setting; no check boxes (they
would need a central catalogue and bundles embedded or downloaded by this extension). The adapter extensions live in this repository
(`adapters/<adapter>/`: a minimal `package.json`, a README), their bundle fetched from Artifactory by the CI (`VSCODE-F-3`); no JavaScript in
the repositories of the adapters.

**Decided with the user (2026-12-18, phase 3).**
- **H1** – The extension passes the classpath through a Java argument file (`java @<file>`, Java 9+) written in its storage: the explicit
  jar list, needed to remove duplicates, can exceed the 32,767 characters of a Windows command line.
- **H3** – The adapter extensions are `openflexo.fml-json`, `openflexo.fml-csv`, `openflexo.fml-docx`, `openflexo.fml-owl`, shown as
  "FML JSON (OpenFlexo)"...; they have no code, only their bundle and the contribution.
- **H4** – A setting `fml.server.vmArgs` (a list) is added after the JVM options of the manifest; the heap is set there (`-Xmx2g`).
- **H5** – The FML extension and the adapter extensions declare `extensionKind: ["workspace"]`: in a remote window (WSL, SSH, container)
  they run where the files are, Java included.
- **H6** – Version `3.0.0` for all of them; the automatic `3.0.N` comes with the CI (`VSCODE-F-3`, `VSCODE-F-4`).

**Acceptance criteria.** With the JSON, CSV, DocX and OWL adapters chosen, the units of `mom-challenge` show no diagnostic caused by a
missing adapter; with none chosen, the extension behaves as today.

**Progress (2026-12-18) — implemented and checked locally, not published.** The extension reads `contributes.fmlTechnologyAdapters` of
the enabled extensions (`vscode.extensions.all`) and the folders of `fml.technologyAdapters.paths`, builds the classpath in `lib/classpath.js`
(server first, a module of the server left out of a bundle, a module of several bundles kept once in its highest version with a
warning, heap raised to the largest advice) and restarts the server when `vscode.extensions.onDidChange` changes the adapters. The four
adapter extensions are `adapters/json`, `csv`, `docx`, `owl` (no code, `extensionDependencies` on the FML extension). Unit tests:
`npm test` (9, `node --test`). Checked in an isolated VS Code 1.151 with the five `.vsix` built from local builds: the six units of a copy
of `mom-challenge` have no error (the server lists CSV, DOCX, JSON, OWL with their version); uninstalling `openflexo.fml-owl` while the
window runs restarts the server (130 jars, then 112) and brings back the OWL errors (39 in `PartsCatalogue`, 1 in `SatAlpha`).
Found on the way: `vscode-languageclient` 12 needs a log output channel (`createOutputChannel(name, { log: true })`), otherwise every line
of the standard error of the server fails with `outputChannel.error is not a function` and is lost; VS Code only opens the document of
the visible tab, so a unit is analysed when it is shown. Left: the publication (`VSCODE-F-3`, `VSCODE-F-4`).

**After the review (2026-12-18).** Decided with the user: a bundle of `fml.technologyAdapters.paths` replaces the bundle of an adapter
extension for the same adapter (a developer's build replaces the published one, said in the output channel); a bundle built for another
OpenFlexo version than the server gives a warning and is loaded. Fixed: start, stop and restart run one after the other (two settings
changes in a row left two servers running, one never stopped; a restart during a start, or after a failed start, threw and started
nothing: proven with a harness driving `extension.js` with mocks of VS Code and of the language client); `fml.server.path` follows the same
rule for duplicates (highest version, modules of the local server left out when its `fml-lsp.json` is there); one argument file per
window; `1.0.0.Final` equals `1.0.0`, qualifiers compared without case. Checked again in the isolated VS Code: the local JSON bundle
replaces the extension's, the units have no error. Not checked: Windows (a non-ASCII user folder may break the argument file, which Java 17
reads in the encoding of the system), remote windows.

**Checked by the user (2026-12-18)** in their own VS Code, with the five `3.0.0` `.vsix` installed: it works, and disabling an adapter
extension restarts the server without it.

**Resolution (2026-12-18).** The acceptance criteria are met (above), and the extensions are built and tested by the CI (`VSCODE-F-3`).
Not verified, left apart: Windows (the encoding of the argument file) and remote windows (`extensionKind: ["workspace"]`).

### VSCODE-F-6 — An extension for every technology adapter, from one catalogue  ·  `DONE`

**GitHub:** [openflexo-team/openflexo-vscode#6](https://github.com/openflexo-team/openflexo-vscode/issues/6)

**Problem (2026-12-24).** Only JSON, CSV, DocX and OWL had an extension (`VSCODE-F-1`) and an Eclipse feature (`ECLIPSE-F-2`), written by
hand: about ten files per adapter in two repositories, and lists of adapters in the scripts, the tests and the download page.

**Decided with the user (2026-12-24).**
- 21 adapters: all of the workspace but the templates `xx` and `dsl`, and Capella, whose model slot is not declared (`CAPELLA-D-2`). The proofs
  of concept (Kafka, MCP, ODT), the retired ones (OSLC, Rhapsody) and B (`formod`) are in.
- One catalogue, `adapters.json`, and a generator, `scripts/make-adapters.js`, whose files are committed in both repositories.

**Done (2026-12-24).** The generator writes the extensions here, the plug-ins and features of openflexo-eclipse, and the list of the download page
of website. The files of the first four adapters came out identical. `--check` reports what is out of date, and an adapter of the workspace that
is neither in the catalogue nor excluded with a reason. The names follow the formats (FML XLSX, FML PPTX), as DocX does, and the
new icons are labels, no logo (`VSCODE-F-4`). How to add an adapter: README, "Adding a technology adapter".

`npm run test:adapters`, also run by `scripts/ci.sh`, starts the embedded server with all the adapters and analyses one unit for each.

**Verified (2026-12-24, server and bundles of Artifactory).** The 21 adapters resolve together (298 jars, 82 MB of heap used after GC, for
512 MB); the test fails when Capella is added; the 22 `.vsix` (215 MB) pass the end-to-end test. The libraries that adapters bring in different
versions (`BUILD-F-11`) do not prevent the analysis of a unit; what else they break is not tested, in particular OSLC with the Jena of OWL (5.6.0
instead of 2.7.1).

**Jenkins (2026-12-24).** `openflexo-vscode-3.0` and `openflexo-eclipse-3.0` are started by the jobs of the 20 adapters other than B; not yet
observed in a cascade.

**Left.** The bundle of B is only as recent as the last build of `formod-3.0`, started by hand.

## Server

### VSCODE-F-2 — The FML language server is embedded in the extension; the extension finds a Java to run it  ·  `DONE`

**GitHub:** [openflexo-team/openflexo-vscode#2](https://github.com/openflexo-team/openflexo-vscode/issues/2)

**Problem (2026-12-17).** The user must build the server (`installDist` from openflexo-dev) and set `fml.server.path`: the extension is
usable only by a developer of OpenFlexo.

**Decided with the user (2026-12-17, see `CORE-F-37` in openflexo-core).**
- The server distribution (`CORE-F-38`: the `dist` zip of `fml-lsp` and its manifest `fml-lsp.json`) is embedded in the `.vsix`, about
  45 MB, one `.vsix` for every platform. Not downloaded at first start (no stable URL on downloads.openflexo.org, no offline use).
- The extension starts `java -cp <server jars>:<bundles>` with the main class and the JVM options of the manifest (`VSCODE-F-1`).
- **A Java 17 or later is required.** Found from `fml.java.home`, then `JAVA_HOME`, then the `java` of the `PATH`; its version is checked
  before starting, and a missing or too old Java gives a message saying what to install and which setting to fill. A `.vsix` per platform
  with an embedded `jlink` runtime may be reconsidered at the 3.0 release.
- `fml.server.path` stays, for a developer: a server built locally replaces the embedded one.

**Decided with the user (2026-12-18, phase 3).**
- **H2** – A script `scripts/prepare.js` (Node, no dependency) fills `server/fml-lsp/` and the `bundle/` of the adapter extensions before
  packaging, from Artifactory (the `dist` and `lsp-bundle` zips of a version) or from a local build (`--from-local <GIT-3.0>`); it unzips
  with the tool of the system (`unzip`, or `tar`) and checks the SHA-256 of every jar against the manifests.
- The extension reads `fml-lsp.json` (main class, JVM options, jars) and starts `java` itself; Java is found from `fml.java.home`, then
  `JAVA_HOME`, then the `PATH`, and its version is read (`java.specification.version`) before starting.
- **H7** – Developed and checked in an isolated VS Code profile; the user's own VS Code is left alone.

**Acceptance criteria.** On a machine with a Java 17, installing the `.vsix` and opening a folder of FML units shows the diagnostics, with
no setting; without a suitable Java, the message names the setting; with `fml.server.path` set, the local server is used.

**Progress (2026-12-18) — implemented and checked locally, not published.** `scripts/prepare.js` fills `server/fml-lsp/` and the bundles,
from Artifactory or `--from-local`, and checks every jar; `fml-language-3.0.0.vsix` is 39.5 MB (77 jars of the server). The extension reads
`fml-lsp.json`, finds Java in `lib/java.js` and starts `java @<file>`, the argument file in its global storage. Checked in an isolated
VS Code 1.151: with no setting, the embedded server starts with the Java 17 of the `PATH` and analyses the units; with `fml.java.home`
naming a missing Java, the message says so and names the setting, and no server starts; with `fml.server.path`, the local start script
is used and receives the adapters through `FML_LSP_CLASSPATH`. The acceptance criteria are met locally. Left: the `.vsix` built by the CI
from Artifactory (`VSCODE-F-3`). `prepare.js` was then run from Artifactory too: the five zips of `3.0-SNAPSHOT` downloaded and all their
jars checked (2026-12-18).

**After the review (2026-12-18).** Decided with the user: `JAVA_HOME` and the `PATH` are only candidates: one that is missing or older
than 17 is skipped and said so in the output channel, the next is tried; only `fml.java.home`, the user's explicit choice, blocks when it is
wrong. The "Install Java" button is shown for a problem of Java only.

**Checked by the user (2026-12-18)** in their own VS Code: the five `3.0.0` `.vsix` are self-contained (no local build, no setting, only a
Java 17 on the machine) and the server analyses the units.

**Resolution (2026-12-18).** The acceptance criteria are met, locally and by the user; the `.vsix` is built by the CI from Artifactory
(`VSCODE-F-3`). An embedded `jlink` runtime per platform may be reconsidered at the 3.0 release (`VSCODE-F-4`).

## Build and delivery

### VSCODE-F-3 — A Jenkins job builds and tests the extensions  ·  `DONE`

**GitHub:** [openflexo-team/openflexo-vscode#3](https://github.com/openflexo-team/openflexo-vscode/issues/3)

**Problem (2026-12-17).** The `.vsix` is built by hand on one machine; nothing tests the extension.

**Decided with the user (2026-12-17, see `CORE-F-37` in openflexo-core), replaced on 2026-12-18 (below).** A workflow
`.github/workflows/build.yml` in this repository, on push and by hand:
- fetches from maven.openflexo.org (anonymous read) the `dist` zip of `fml-lsp` (`CORE-F-38`) and the `lsp-bundle` zips of the adapters
  (`BUILD-F-10`), of the OpenFlexo version the build targets;
- `npm ci`, then a start test under `xvfb` (`@vscode/test-electron`) with the real server: a unit with an error gets its diagnostic;
- `npx @vscode/vsce package` for the FML extension and each adapter extension; the `.vsix` files are the artifacts of the run.

The server and the bundles stay built by the existing Gradle/Jenkins chain; Jenkins pushes no longer trigger builds (`JENKINS-D-2`), so a
snapshot may be older than the source: the manifests carry the versions, and the workflow prints them.

**Decided with the user (2026-12-18): Jenkins, downstream of the adapters, instead of GitHub Actions.** Jenkins knows when the core and the
adapters have just been published, so it rebuilds the `.vsix` right after each new snapshot; it publishes to downloads.openflexo.org
directly; one CI to watch. Node is on `of-jenkins-runner-1` (the job `website` runs npm there), and the UI tests of the adapters already run
under Xvnc. Given up: the tests on Windows and macOS, which only GitHub runners offered (to come back to if Windows users have problems).
- **A freestyle job `openflexo-vscode-3.0`** (view 3.0, `of-jenkins-runner-1`, Xvnc), triggered by `openflexo-json-3.0`, `-csv-`,
  `-docx-` and `-owl-3.0`, and by hand. Its one build step runs `scripts/ci.sh` of the repository: `node --version`, `npm ci`, `npm test`,
  `prepare.js` from Artifactory (the versions of the manifests printed), version `3.0.<BUILD_NUMBER>` set in the five `package.json`,
  `vsce` (pinned as a devDependency) and `package-adapters.js`, then the end-to-end test.
- **The end-to-end test** (`@vscode/test-electron` and `node:assert`, no mocha) installs the five `.vsix` in a VS Code of test, cached in the
  workspace of the job, and reads the diagnostics through `vscode.languages.getDiagnostics`: a correct unit has no error, a unit with a
  mistake has its error at its line, a unit that uses JSON has no error with FML JSON, and gets them back once FML JSON is uninstalled. Three
  small units in `test/fixtures/`, which need the JSON adapter only.
- **Nothing archived on the controller** (its 10 GB disk, `JENKINS-D-3`): the `.vsix` stay in the workspace of the agent until the next
  build, and on downloads.openflexo.org when published (`VSCODE-F-4`).

**After the review (2026-12-18).** Decided with the user: the VS Code of test is pinned (1.151.0, raised on purpose; `VSCODE_VERSION`
overrides it); the job waits while one of its upstream jobs builds (one build per cascade, all bundles fresh) and has no push trigger.
Also: the end-to-end test has 15 minutes at most (`timeout`, so that a VS Code that hangs does not block the job), the earlier versions of
VS Code are removed from the cache of the workspace, and the logs of a failed run go to `build/e2e-logs/` of the workspace. A failing unit
test makes the build fail (FAILURE), not UNSTABLE. The end-to-end test knew that `Ok.fml` was analysed from its warnings; since those
warnings are gone (`CORE-D-108`, 2026-12-18), it types a mistake in the buffer of a correct unit, awaits its error, removes it and awaits the
diagnostics of the restored text.

**Acceptance criteria.** A build of `openflexo-vscode-3.0` produces the FML `.vsix` and the four adapter `.vsix` (JSON, CSV, DocX, OWL), and
fails if the server does not publish the expected diagnostics.

**Progress (2026-12-18) — the job runs.** `openflexo-vscode-3.0` was created (view 3.0) from the planned configuration. Build #1 failed at
`prepare.js`: the agent `of-jenkins-runner-1` has no `unzip`, and its GNU `tar` does not read zip archives; `prepare.js` now falls back on
the `jar` of the JDK, then `tar`, then `python3`. Build #2 (`PUBLISH=true`, `DRY_RUN=true`) is green in 54 s: Node 24.20.0 and npm 12.0.2,
10 unit tests in the JUnit report, the server and the four bundles from Artifactory checked, the five `.vsix` at `3.0.2` packaged as
pre-release, VS Code 1.151.0 downloaded and the end-to-end test passed under Xvnc (the same five checks as locally), and the folder to publish
prepared (5 `.vsix`, 4 bundle zips, `SHA256SUMS`). The acceptance criteria are met; the trigger by the adapter jobs is still to be seen at
the next cascade.

**Resolution (2026-12-18).** The trigger by the adapters is seen: the four adapter jobs started by hand within a second (json #161, csv
#160, docx #200, owl #196, ended between 17:31 and 17:33) gave one build, #5 at 17:36, whose causes list the four of them. It used the
bundles deployed by those builds (created 17:31-17:32 on Artifactory, under the snapshot number of the previous build, see `BUILD-F-10`),
packaged the five `.vsix` at `3.0.5` and passed the unit and end-to-end tests in 45 s; no second build followed.

### VSCODE-F-4 — The extensions are published: downloads.openflexo.org, then the Marketplace and Open VSX  ·  `IN PROGRESS`

**GitHub:** [openflexo-team/openflexo-vscode#4](https://github.com/openflexo-team/openflexo-vscode/issues/4)

**Problem (2026-12-17).** The extension is installed by hand from a `.vsix` built locally; it is published nowhere.

**Decided with the user (2026-12-17, see `CORE-F-37` in openflexo-core).**
- **Snapshots on downloads.openflexo.org**: the `.vsix` files of a successful run of `VSCODE-F-3`, and the `lsp-bundle` zips of the
  adapters (for editors other than VS Code), copied to a dated folder by a Jenkins PUBLISH job like those of the installers (same script,
  its own `REPO` and download root, the folder name to be chosen); the home page of the download server lists the product (`WEB-F-21` in
  website).
- **Marketplace and Open VSX at the 3.0 release**, publisher `openflexo`. The accounts, the tokens and the secrets of the repository are
  created by the user.
- **Versions `3.0.N`**, `N` increasing at each publication, published as pre-release until OpenFlexo 3.0 is released (VS Code accepts no
  `-SNAPSHOT`); the OpenFlexo version of the embedded server is in its manifest. The adapter extensions follow the same numbering.

**Revised with the user (2026-12-18), with the move of `VSCODE-F-3` to Jenkins.**
- **The job `openflexo-vscode-3.0` publishes, on demand**: a parameter `PUBLISH`, false by default (the builds triggered by the adapters do
  not publish), copies by `scp` the five `.vsix`, the four `lsp-bundle` zips and a `SHA256SUMS` to `~/downloads/FML-VSCode/<version>/<date>/`
  of downloads.openflexo.org, as the installers are (no separate PUBLISH job).
- **Versions `3.0.<BUILD_NUMBER>`** of the job, of every build. Never recreate the job: its numbers would start again from 1 and VS Code
  would not offer the update; if it must be recreated, set its next build number above the last published one (decided with the user,
  2026-12-18).
- **Pre-release** (`vsce package --pre-release`) while the embedded server is a snapshot of OpenFlexo, from now on (decided with the user,
  2026-12-18).
- With `FORCE`, the folder of the day is replaced on the server, not merged.
- **Marketplace and Open VSX from the same job**, with a parameter, at the 3.0 release: two Jenkins credentials (the `vsce` and `ovsx` tokens)
  created by the user then.

**Progress (2026-12-18) — first publication.** Build #3 of `openflexo-vscode-3.0` (`PUBLISH=true`) published
`https://downloads.openflexo.org/FML-VSCode/3.0-SNAPSHOT/2026-12-18/`: the five `.vsix` at `3.0.3` (pre-release), the four adapter bundles
(the very zips of Artifactory, same SHA-256) and `SHA256SUMS`. Left: the home page of the download server (`WEB-F-21` in website); the
Marketplace and Open VSX at the 3.0 release.

**Decided with the user (2026-12-18): no trademark in the icons.** The icon of FML DocX showed the logo of Word (the icon of `docx-ta-ui`),
a trademark that the Marketplace may refuse in the icon of a third-party extension. It is now a neutral "DOCX" label, drawn like the CSV one
in a blue of its own (`scripts/MakeIcons.java`). The JSON and OWL icons are those of the adapters, not logos of a company. The names of
the formats in the descriptions ("Word documents") only say what the extension reads, and stay.

**Acceptance criteria.** A snapshot is installable from downloads.openflexo.org; at the 3.0 release, the FML extension and the adapter
extensions are found by name in the Marketplace and in Open VSX, and install the adapters with their extension.

## Views

### VSCODE-F-5 — A view "FML" in the Explorer: the unit of the active editor, with the natures and the icons of OpenFlexo  ·  `DONE`

**GitHub:** [openflexo-team/openflexo-vscode#5](https://github.com/openflexo-team/openflexo-vscode/issues/5)

**Problem (2026-12-21).** The outline of the language server (`documentSymbol`, `CORE-F-35` phase 3) only has the kinds of LSP (module,
class, property, method...), drawn by VS Code with its own icons: a role, a primitive property, a model slot, a creation scheme and an
action scheme all look alike, and the icons of OpenFlexo (`FMLIconLibrary` of flexo-ui) cannot be used there.

**Decided with the user (2026-12-21).**
1. A section "FML" of the Explorer, under the files (as the Outline view).
2. It shows the unit of the active editor.
3. Each object with its OpenFlexo nature and icon: the VirtualModel, concepts (abstract or not), enums and events, the properties by nature
   (model slot, primitive role by type, concept instance role, technology role, expression or get-set property, abstract property) and the
   behaviours by nature (creation, action, deletion, synchronization, cloning, navigation scheme, event listener); a click goes to the
   declaration. The view does not follow the cursor (not asked).

**Design.** A request of the server proper to OpenFlexo, `fml/outline` (`CORE-F-35`), gives the tree of the unit with the nature of each
object; the icons are PNG files copied from flexo-ui into the extension by `scripts/MakeFMLIcons.java` (the markers composed as
`IconFactory` does), committed as the icons of the extensions are; the extension shows the tree in a `TreeView`.

**Acceptance criteria.** With an FML unit in the active editor, the section "FML" of the Explorer shows its VirtualModel, concepts,
properties and behaviours with the icons of OpenFlexo; a click selects the name of the declaration; the view follows the active editor and
the edits of the unit.

**Progress (2026-12-21) — implemented, checked by the tests.**
- Server: the request `fml/outline` (`FMLLanguageServer`, `FMLOutline.nodes`, `FMLOutlineNode`: name, nature, abstract, overrides, detail,
  range, selection range, children; null when there is no outline to give now: not a unit, or a buffer that does not parse);
  `documentSymbol` is built from the same tree. The detail of a behaviour is its typed parameters and return type (`(int factor) : int`);
  an anonymous constructor or destructor is named `create` or `delete`. `TestFMLOutlineRequest` (fml-lsp): primitive roles, an enum and
  its values, an event, an abstract concept and an abstract behaviour, a concept instance role, a get-only property (`GetProperty`), a
  constructor, an overriding behaviour, an action scheme, a destructor.
- Icons: `scripts/MakeFMLIcons.java` writes 62 files in `icons/fml/`, with the rules of `FMLIconLibrary.iconForObject`: an abstract concept;
  a behaviour abstract, else overriding, else with the marker "empty"; an overriding property; an event listener with the marker "notify";
  a synchronization scheme as the VirtualModel with the marker "sync"; expression and get properties with the marker "property". All are
  drawn on one canvas (22 x 18), so that VS Code shows them at one scale.
- Extension: `lib/outlineView.js` (a `TreeDataProvider`, refreshed when the active editor changes, when the server publishes the
  diagnostics of the active document, when the server starts, stops or fails to start; the last outline of a document is kept while the
  server has none to give; stable identifiers, so that what the user collapsed stays collapsed; a click opens the declaration with its name
  selected), `lib/outline.js` (the icon of a node, with a fallback for a nature unknown to the extension; the identifiers), the view
  `fmlOutline` in the Explorer, shown when the active editor is an FML unit; `activate` returns an API `{ outline(uri) }`. `npm test`: 14
  tests (4 for the view); the end-to-end test checks the outline of `Ok.fml` with its natures, green in VS Code 1.151 with a local server.
- Reviewed (`openflexo-reviewer`); fixed after it: a get-only property, the event listener and the synchronization scheme had other icons
  than in OpenFlexo, the markers "empty" and "overrides" were missing, icons of several sizes, the view emptied at each parse error, the
  collapsed nodes re-opened, no refresh when the server stops.
- Not done: the icons of the technology adapters (a model slot, a role or a behaviour of a technology gets the generic icon: the icons of
  the adapters are in their `-ui` modules).
- Checked by the user (2026-12-21) in their own VS Code: the view works.
- The end-to-end test of `openflexo-vscode-3.0` needs a server published with `fml/outline`: openflexo-core must be published (its Jenkins
  job) before the next build of the extensions.
