# Dependency notes

## Keynote Interchange Format

The format is documented by Apple at <https://developer.apple.com/documentation/keynoteinterchangeformat>, which also offers a JSON Schema to download. The code here was written from that documentation. Apple's schema and documentation are all rights reserved, so no part of them is in this repository or in the published package. To check files against the schema, download it from Apple and keep it outside the repository.

## Shared code

`scripts/sync-shared.mjs` copies files from `packages/odp/src`, and the bounded ZIP reader from `packages/pptx/src/input-safety.js`. `test/shared.mjs` fails while a copy differs. None of the copied files holds code adapted from officeParser, which only the OpenDocument reader is.
