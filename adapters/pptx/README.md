# FML PPTX (OpenFlexo)

The PPTX technology adapter of OpenFlexo for the FML language server of the extension **FML (OpenFlexo)**
(`openflexo.fml-language`), which it requires.

With it installed and enabled, the FML units that `use` PowerPoint presentations (BasicPowerpointModelSlot) are analysed: their roles, behaviours and types of that
technology resolve, instead of being reported as unresolved. Disabling it (for a workspace, or everywhere) removes the adapter; the
FML language server restarts by itself.

The extension holds no code: only the bundle of jars of the adapter (`bundle/`, built by the build of OpenFlexo, `BUILD-F-10`), which
the FML extension adds to the classpath of its server.
