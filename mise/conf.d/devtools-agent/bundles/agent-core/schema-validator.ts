import type AjvConstructor from "ajv";
import { createRequire } from "node:module";

// OMP's compiled loader cannot resolve bare Ajv imports in this workspace.
// Load the bundle's declared CommonJS dependency from its installed location.
export const Ajv: typeof AjvConstructor = createRequire(import.meta.url)("./node_modules/ajv/dist/ajv.js");
