# Lossless domain record upgrades

Only domain-glossary/v1 to domain-glossary/v2, domain-navigation/v1 to domain-navigation/v2 and architecture-decision/v1 to architecture-decision/v2 are declared. The installed scripts/owner.ts implements this procedure.

Validate the supported unversioned shape and canonical live path first. Insert schemaVersion as the first YAML key, without serialising the existing frontmatter. If no frontmatter exists, prepend a minimal envelope and one blank line. Preserve every original byte after removing only that inserted envelope or identity line for comparison. Reject unsafe YAML and unsupported identities before persistence.

Before an authorised append or status operation, use the public shared safeUpgrade API. It resolves declarations, validates the source and destination, compares preserved content and commits only validated output under its lock. Conversion alone does not authorise a content change. Pure conversion of current records is a no-op. Bulk conversion reports partial persistence and does not roll back successful items.

Read-only operations never upgrade. No conversion of immutable history, external formats or other families is declared. No conversion chooses a destination from numeric ordering.

