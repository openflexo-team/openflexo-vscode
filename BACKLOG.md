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
2. **The choice of the adapters**, two levels that can be combined:
   - a setting `fml.technologyAdapters` with a boolean per known adapter, shown as check boxes in the settings of VS Code (to be checked
     on the current VS Code);
   - extension points: this extension declares a contribution point (for instance `contributes.fmlTechnologyAdapters`); an extension per
     adapter ("FML JSON", "FML Excel") carries its bundle and declares its jars there; this extension collects them from the installed
     extensions (`vscode.extensions.all`) at startup. Installing or disabling such an extension enables or disables the adapter; the
     Extensions view manages them (updates included). The Java extension of Red Hat works this way for the bundles of its server.
3. **Restart on change**: changing the chosen adapters restarts the server, as a change of `fml.server.path` does.

**Open questions.** Where the bundles come from (inside the adapter extensions, downloaded from downloads.openflexo.org, or a local folder for
a developer), to be decided with the distribution of the server itself; check boxes, extension points, or both; the memory given to the
server when several adapters are loaded.

**Acceptance criteria.** With the JSON, CSV, DocX and OWL adapters chosen, the units of `mom-challenge` show no diagnostic caused by a
missing adapter; with none chosen, the extension behaves as today.
