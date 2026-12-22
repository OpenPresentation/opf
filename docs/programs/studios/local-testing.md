# Testing Studios before a package release

The two sites can run the same development editor on their local Workers while the release archive stays pinned. This is an optional integration test. Keep it outside publishing, deployment and the site bump workflows.

## Prepare two clean consumers

Use Node 24 and each repository's pinned pnpm. Start with an OPF checkout containing the Studio changes on the release baseline. Build it with `pnpm build`. Use a fresh, short scratch directory outside the source checkouts. Put clean copies of the two Studio site trees under `org` and `com` in it, including the reviewed changes and the public tour files. Omit installed dependencies, caches, generated builds, credentials and local account state. Keep private captures outside both trees.

From OPF, set `packs` to the absolute path of the scratch directory. Pack the built workspace into it. For example in a POSIX shell, run

```sh
for name in gallery javascript render pptx editor cli mcp
do
  pnpm --config.ignore-scripts=true --config.offline=true --dir "packages/$name" pack --pack-destination "$packs" || exit 1
done
```

The development builds for this rehearsal carry the source version 0.38.0. They must stay local. Use these substitutions only in the scratch copies.

| Consumer | Temporary changes |
| --- | --- |
| org | Add the two overrides below. Keep the published core, CLI, gallery, PPTX and MCP packages and the matching source pin. |
| com | Add overrides for all seven tarballs using the same pattern. Set the direct OPF dependencies in the root manifest to the version in the tarballs. Keep the original checkout and its lockfile unchanged. |

Add the lines under the existing `overrides` key in each `pnpm-workspace.yaml`. Preserve the other overrides.

```yaml
  "@openpresentation/opf-editor": "file:../openpresentation-opf-editor-0.38.0.tgz"
  "@openpresentation/opf-render": "file:../openpresentation-opf-render-0.38.0.tgz"
```

In each disposable site root, run `pnpm install --no-frozen-lockfile --ignore-scripts`. Keep supply-chain checks enabled. A stale local registry index may predate the tagged packages. Refresh it if a pinned version cannot be found. Leave `OPF_LOCAL_SOURCE` unset. The .org content sync uses the official release commit to verify the docs, core and MCP resources. An unpublished tarball has no registry commit identity. A failure there should stop the rehearsal.

## Check what was installed

Run the following from the OPF checkout with the same `packs` value. It compares the direct dependencies under test with their archives, including the exported files, type declarations and styles. A version number alone cannot distinguish a locally packed editor from the published one.

```sh
node --input-type=module - "$packs" <<'JS'
import assert from "node:assert/strict"
import { readFileSync, realpathSync } from "node:fs"
import { join, resolve, sep } from "node:path"
import { readTarball } from "./scripts/workspace-pack.mjs"

const root = resolve(process.argv[2])
const shared = ["opf-editor", "opf-render"]
const release = "2c7d61f936542c68e73139414406d89ee63b3e21"
for (const site of ["org", "com"]) {
  const modules = realpathSync(join(root, site, "node_modules"))
  const scoped = join(modules, "@openpresentation")
  if (site === "org") {
    for (const name of ["opf", "mcp"]) {
      const pkg = JSON.parse(readFileSync(join(scoped, name, "package.json")))
      assert.equal(pkg.gitHead, release)
    }
  }
  const names = site === "org" ? shared : [...shared, "gallery", "opf", "opf-pptx"]
  for (const name of names) {
    const dir = realpathSync(join(scoped, name))
    assert(dir.startsWith(modules + sep), dir)
    const files = readTarball(join(root, "openpresentation-" + name + "-0.38.0.tgz"))
    assert(files.has("package.json"))
    for (const [file, bytes] of files) {
      assert(bytes.equals(readFileSync(join(dir, file))), name + "/" + file)
    }
    console.log(site, name, files.size)
  }
}
JS
```

## Exercise the two Workers

1. In the disposable .com root, run `pnpm build` without account credentials. Build the full application. The public homepage build omits the library.
2. In .org, set `OPF_LOCAL_STUDIO_PORT=4325` and `OPF_STUDIO_APP_ROOT` to the absolute path of the disposable .com root. Run `pnpm build` and `node scripts/cf-check-limits.mjs`.
3. With those variables still set, run `pnpm exec playwright test --config playwright.studios.config.ts` in .org. Leave ports 4321 and 4325 free. The test checks the actual account-site controls and SVG after the transfer. An intercepted redirect alone cannot prove the edit survived.
4. After both Workers exit, run `pnpm exec playwright test tests/e2e/chart-studio.spec.ts tests/e2e/studio-storage.spec.ts` from .com. This suite intercepts storage calls. The separate signed-in test requires a development identity on a verified Preview.
5. To run the four public gallery tests, rebuild the disposable .com application with `PUBLIC_CONVEX_URL=http://127.0.0.1:3290` and no Clerk key. Follow **Rehearse public discovery and reuse** in the account site's `docs/studio-pilot.md`. Its local runner creates a fresh database and publishes the examples needed for search and reuse.

Keep test output in scratch. A successful local rehearsal does not qualify hosted account isolation, grant publication rights to native screenshots or authorize a package version change.
