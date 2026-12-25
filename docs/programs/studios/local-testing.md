# Testing Studios before a package release

Use `docs/studio-testing.md` in the openpresentation.org repository for the full procedure, including package identity checks. From a clean OPF build, pack the workspace and install the archives only in disposable site trees. Preserve the historical release pins for tour replay.

Run the paired Playwright configuration on ports 4321 and 4325. Verify the same selection in both Studios after link and file transfers. Once those Workers exit, run the account application’s storage suite, then the isolated gallery runner with synthetic identities. Local results never qualify a deployment.
