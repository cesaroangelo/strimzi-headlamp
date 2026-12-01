# Releasing

Releases use semantic versioning and run from `main`.

## Steps

1. Merge your work into `main` through a pull request, with all checks green.

2. Bump the version in a pull request. `main` only takes pull requests, so
   the version commit cannot be pushed to it directly:

   ```bash
   git switch -c release/vX.Y.Z
   npm version patch --no-git-tag-version   # or minor, or major
   ```

   In the same pull request, rename the `Unreleased` section of
   `CHANGELOG.md` to the new version. Commit both files and merge.

3. Tag the merged commit on `main` and push the tag:

   ```bash
   git checkout main && git pull origin main
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

   Tag `main` after the merge, not the branch: a squash merge creates a new
   commit, and the release refuses a tag that is not on `main`.

The tag starts `release.yml`, which checks that the tagged commit is on
`main` and that the tag matches the version in `package.json`. It then audits
the shipped dependencies, runs the linter, the type check and the tests,
builds and packages the plugin, works out the SHA-256 checksum, creates the
GitHub release, and publishes the Artifact Hub metadata.

## Artifact Hub metadata

Each release has its own directory, `<version>/artifacthub-pkg.yml`. The
release workflow writes a new one after the build, when it knows both the
archive URL and its checksum, then opens and merges that pull request itself.

Never bump a version or change an archive URL or checksum in these files by
hand. A file that
names one version while still pointing at the previous archive is a state
Artifact Hub can index, and it will keep serving the wrong archive until the
next version appears. That is what happened to 0.5.0: the catalog offered
0.5.0 and installed 0.3.9 for six weeks.

`main` requires signed commits. The workflow's own commit is not signed, so
it merges the metadata pull request as a squash, which GitHub signs. If the
merge still fails, the release is already out: merge the pull request by
hand.

Two checks guard this. Pull request validation rejects a metadata file whose
version, directory and archive URL disagree. `artifacthub-drift.yml` runs
daily, compares what Artifact Hub serves against the latest release, and
opens an issue when they differ.

If the tag and `package.json` disagree, the workflow stops. Fix the version
and tag again.

### Supported Headlamp version

`headlamp/plugin/version-compat` in the metadata says which Headlamp versions
can run the plugin, and the README badge is built from it. Each release
copies it from the newest directory. When the plugin starts to need a newer
Headlamp, change it there, and in the README, in the same pull request as the
code that needs it.

## Before you tag

- Keep the Features and Requirements sections of `README.md` current. The
  release copies them, with the introduction, into the description on
  Artifact Hub.
- Add a `CHANGELOG.md` section for the new version. The release stops if it is
  missing. The section becomes the notes of the GitHub release, and its
  bullets become the change list on Artifact Hub, one per bullet, using the
  first sentence.
- Run `npm run licenses` if any runtime dependency changed, so the bundled
  licence notices stay correct.

## Publishing to npm

The release workflow does not publish to npm. Do it by hand after the
GitHub release, on Node 22 or 24 (see `.nvmrc`):

```bash
git checkout main && git pull origin main
npm ci
npm publish
```

`prepublishOnly` checks the Node version, builds the plugin, and refuses to
publish if `dist/main.js` is missing. The Headlamp SDK's build does not run on
Node 26 or later, which is how 0.5.0 reached npm without the plugin.
