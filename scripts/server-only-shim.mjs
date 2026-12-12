// Lets local scripts import lib/data/* (which starts with `import "server-only"`).
// That guard only matters inside the Next.js client bundle; a Node script is
// already server-side. Resolves "server-only" to this file, which exports nothing.
import { registerHooks } from "node:module"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: import.meta.url, shortCircuit: true } // this file: already loaded, exports nothing
    return nextResolve(specifier, context)
  },
})
