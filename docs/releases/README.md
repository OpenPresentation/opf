# Release highlights

One file per release, `<X.Y.Z>.md`: the few things a reader should know, in plain words, above the changelog on the GitHub release page. `node scripts/release.mjs notes <X.Y.Z>` puts it first. When the full changelog is longer than GitHub allows, the page is the highlights and a link to each package's changelog, so a long release needs this file or its page says nothing about what changed (the command warns).

- About five highlights: what a person can do now, in one or two sentences each, with a picture where it helps.
- How to update from the release before, when keys changed.
- Pictures go in `docs/images/releases/<X.Y.Z>/`, under 200 KB each. Write their address as `{images}/<file>`; `{tag}` is the release's tag. Both are filled in at the release, so the page keeps showing that version's files.

Write the file before the Release workflow runs: the page is made from the tag.
