import json, os, hashlib
from collections import Counter
from pathlib import Path
E,G,R,B=(Path(os.environ[k]) for k in ['E','G','R','B']); V=json.loads((E/'validation.json').read_text()); old={r['skill']:r for r in json.loads((G/'coverage-inventory.json').read_bytes())['skills']}; retained={r['skill']:r['boundaries'] for r in json.loads((G/'unresolved-external-definitions.json').read_bytes())['boundaries']}; rows={}
known={
'converting-and-parsing-documents':'HTML conversion only. Other document types, DoclingDocument and chunk models depend on the selected Docling runtime. No file type or model revision is inferred from an extension.',
'comfyui':'The native prompt graph is checked by ComfyUI execution.validate_prompt; the Cloud search, upload, partner and job tool envelopes are not that graph.',
'pixelcore':'Missing on both surfaces. plan.json is owned by tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md; no placeholder, new reader or migration.',
'figlens':'The v0.14.7 MCP argument definition covers tool calls only. Saved Figma .fig data is owned by Figma. Returned design data, tokens and rendering semantics are not defined by the argument schema.',
'db-seed':'TypeScript input schemas and seed source only. SQLite SQL and Prisma schema grammar have separate owners; generated fixture semantics belong to the target app.',
'hono-api-scaffolder':'TypeScript templates and generated middleware/routes only. Hono, Zod and the application own request/response semantics.',
'proxmox-skill-robnew':'Native node index, node status and cluster resources are inputs to the helper. The ok/data or ok/error helper result is not native Proxmox input; guest control and task responses also have separate definitions.',
'proxmox-skill-sunwood':'Native node index is consumed and returned unchanged by nodes. Other helper aggregates, dotenv configuration, guest operations and task records are not the node index.',
'home-assistant-best-practices':'Automation and native scene config only, not integration-specific helper schemas, Jinja semantics or the bulk-ops snapshot format.',
'home-assistant-cli-ops':'State dictionaries and native REST service calls only. Registries, events, CLI output transforms and integration-specific service parameters require separate support mappings.',
'troubleshooting':'Chrome DevTools tool request and result mappings cover troubleshooting calls. Host .mcp.json, VS Code and Gemini setup files are not the MCP request/result format.',
'creating-tern-plugins':'Tern schema 1 plugin.toml only. Generated host/window API types, Luau, styling and diagnostic results are external.',
'debugging-tern-plugins':'Tern schema 1 plugin.toml only. Generated host/window API types, Luau, styling and diagnostic results are external.',
'creating-tern-surface-apps':'Tern native document frames and input events. SDK language packaging, recording format, transport and feature-specific node semantics are not independent declarations here.',
'website-documentation':'Mise configuration input only. The website owns docs.json (docs/website/src/lib/module-files.ts), content frontmatter and compiled page metadata. Request a separate website owner decision on identifier and compatibility; do not stamp module or site files.',
'yubikey-bazzite':'Only GnuPG agent and scdaemon configuration. udev rule and systemd unit syntax have other owners. No secrets, key material, devices or services accessed.',
'godot-mentor':'Current owner preferences, legacy preference input and native GDScript are declared. C# examples need their own external authority; no preference migration added.',
'godot-brainstorming':'Current owner preferences, legacy preference input, GDScript and TSCN declared; other native project and C# formats are not included.',
'cloudflare-api':'Owned DNS and redirect CSV contracts retained; native REST OpenAPI restored. GraphQL is distinct from REST.',
}
for record in V['checks']:
 s=record['skill'];r=rows.setdefault(s,{'skill':s});r[record['surface']]={k:record.get(k) for k in ['status','exit_code','manifest_sha256_before','accepts','produces']};
for s,r in rows.items():
 name=s.rsplit('/',1)[-1]; prev=old.get(s); a=r.get('source',{}); ins=r.get('installed',{}); r['installed_matches_source_manifest']=a.get('manifest_sha256_before')==ins.get('manifest_sha256_before'); r['prior_classification']=prev['current_semantic_classification'] if prev else None
 if name in known:r['open_boundaries']=[known[name]]
 elif '/atlassian/twg' in s and not name.endswith('bench-lite'):r['open_boundaries']=['Only the TWG-authored summary/pointer reading rules in twg/references/OUTPUT.md. Command-specific schemas for the referenced inline/compact/raw data come from TWG and product owners; no general Jira, Confluence or Rovo payload contract claimed.']
 elif name in ['to-spec','to-tickets']:r['open_boundaries']=[];r['disposition']='Current output examples corrected to v2; retained v1 input does not authorize v1 production.'
 elif s in retained:r['open_boundaries']=retained[s];r['disposition']='Retained prior boundary assessment, not a new owner decision. See accepted/produced IDs for current support.'
 elif prev and prev['current_semantic_classification']=='blocked':r['disposition']='Reconciled owner now supplies its manifest; consult current support collections. Prior missing-owner request is not a current absence.';r['open_boundaries']=[]
 else:r['disposition']='Retained owner declaration or prior audit; structural validation does not establish additional semantic support.';r['open_boundaries']=[]
 if name=='improve-codebase-architecture':r['open_boundaries'].append('Domain glossary/ADR consultation and delegated owner edits are not declared as direct version-specific readers/writers here.')
 if name=='to-tickets' and prev:r['prior_boundaries_resolved']='Unsupported new v1 output instructions replaced; no historical tracker mutation.'
 if prev:r['prior_audit_ref']=str((G/'coverage-inventory.json').relative_to(R))+' (skill='+s+')'
 if a.get('status')=='unresolved' or ins.get('status')=='unresolved':r['resolution_failure']='Exact stderr, argv and byte hashes in validation.json. No failed manifest counted as valid.'
source={r['skill'] for r in rows.values() if 'source' in r};installed={r['skill'] for r in rows.values() if 'installed' in r}; summary={'full_coverage':False,'source_count':len(source),'installed_count':len(installed),'source_only':sorted(source-installed),'installed_only':sorted(installed-source),'unaccounted_skills':0,'validation':V['counts'],'with_noted_open_boundaries':sum(bool(r['open_boundaries']) for r in rows.values()),'source_commit':os.environ['SHA'],'source_tree':os.environ['TREE'],'note':'Presence and resolution are not exhaustive semantic coverage. Installed state was observed, not updated. Read validation.json for all commands and exit codes.'}
with (E/'assessment.json').open('x') as f:json.dump(dict(summary=summary,skills=list(sorted(rows.values(),key=lambda r:r['skill'])),owner_requests=['Pixelcore plan: existing ticket 40; still unclaimed at inspection.','Website module docs.json: website owns persisted manifests and parser. Request a separate owner ticket for identifier, supported versions and compatibility; no module file changes.','Proxmox helper output: identify a persistence consumer before treating command wrappers as persistent records. Retain external native data and local wrapper distinction.']),f,indent=2);f.write('\n')
print(json.dumps(summary,indent=2))
