# openflexo-vscode — Backlog

Features and evolutions to develop in openflexo-vscode, the VS Code extension for FML. Known bugs go to `KNOWN_DEFECTS.md`
(identifiers `VSCODE-D-<n>`), not here. What the FML language server itself does is recorded in openflexo-core (`CORE-F-<n>`).

Identifiers are stable and never reused: `VSCODE-F-<n>`. Reference them from commits and from other entries.

Status legend: `TODO` · `IN PROGRESS` · `BLOCKED` · `NOT REPRODUCED` · `DONE` · `DEFERRED`.

---

## Technology adapters

### VSCODE-F-1 — Choose the technology adapters the FML language server supports  ·  `TODO`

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

**Acceptance criteria.** With the JSON, CSV, DocX and OWL adapters chosen, the units of `mom-challenge` show no diagnostic caused by a
missing adapter; with none chosen, the extension behaves as today.

## Server

### VSCODE-F-2 — The FML language server is embedded in the extension; the extension finds a Java to run it  ·  `TODO`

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

**Acceptance criteria.** On a machine with a Java 17, installing the `.vsix` and opening a folder of FML units shows the diagnostics, with
no setting; without a suitable Java, the message names the setting; with `fml.server.path` set, the local server is used.

## Build and delivery

### VSCODE-F-3 — A GitHub Actions workflow builds and tests the extensions  ·  `TODO`

**GitHub:** [openflexo-team/openflexo-vscode#3](https://github.com/openflexo-team/openflexo-vscode/issues/3)

**Problem (2026-12-17).** The `.vsix` is built by hand on one machine; nothing tests the extension.

**Decided with the user (2026-12-17, see `CORE-F-37` in openflexo-core).** A workflow `.github/workflows/build.yml` in this repository, on
push and by hand:
- fetches from maven.openflexo.org (anonymous read) the `dist` zip of `fml-lsp` (`CORE-F-38`) and the `lsp-bundle` zips of the adapters
  (`BUILD-F-10`), of the OpenFlexo version the build targets;
- `npm ci`, then a start test under `xvfb` (`@vscode/test-electron`) with the real server: a unit with an error gets its diagnostic;
- `npx @vscode/vsce package` for the FML extension and each adapter extension; the `.vsix` files are the artifacts of the run.

The server and the bundles stay built by the existing Gradle/Jenkins chain; Jenkins pushes no longer trigger builds (`JENKINS-D-2`), so a
snapshot may be older than the source: the manifests carry the versions, and the workflow prints them.

**Acceptance criteria.** A run on branch `3.0` produces the FML `.vsix` and the four adapter `.vsix` (JSON, CSV, DocX, OWL), and its test
fails if the server does not publish the expected diagnostic.

### VSCODE-F-4 — The extensions are published: downloads.openflexo.org, then the Marketplace and Open VSX  ·  `TODO`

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

**Acceptance criteria.** A snapshot is installable from downloads.openflexo.org; at the 3.0 release, the FML extension and the adapter
extensions are found by name in the Marketplace and in Open VSX, and install the adapters with their extension.
