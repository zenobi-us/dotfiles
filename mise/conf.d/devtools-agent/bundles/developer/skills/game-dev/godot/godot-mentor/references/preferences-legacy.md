# Historical Godot project preferences

The godot-mentor skill owns `godot-project-preferences-legacy/v1`. This identifier names an unversioned historical shape, not a produced output. No schemaVersion or schema field is present. The object has a canonical project field and at least one valid mode, level, language, or section_offer field. Allowed values and meanings match [current preferences](preferences.md). Unknown keys remain authored metadata.

The explicit legacy detector accepts exactly this shape. Projectless refusal files cannot prove collision identity and are rejected. Noncanonical project paths require a user decision; do not silently relocate or rewrite them. An explicit legacy identifier is not supported on disk. Read-only operations preserve original bytes. An authorized merge uses the declared lossless upgrade before it applies the requested fields.
