# Contributing

Thanks for your interest in the plugin.

## Getting started

Use Node 22 or 24 (`.nvmrc` says 24). The Headlamp SDK's build tools do not
run on Node 26 or later.

```bash
git clone https://github.com/cesaroangelo/strimzi-headlamp.git
cd strimzi-headlamp
npm install
git switch -c my-change
```

## Before you open a pull request

```bash
npm run format
npm run lint
npm run tsc
npm run test
npm run build
```

Pull request checks run the same steps on Node 24, and the type check, tests
and build on Node 22 too.

To try your change in Headlamp, see [Local testing](docs/LOCAL-TESTING.md).

## Code style

- TypeScript everywhere.
- Function components with hooks.
- Comment why, not what. Explain the non-obvious choices.
- Pure logic belongs in `src/utils/`, where it can be unit tested. Resource
  classes and components call it; they do not repeat it.
- Act on a resource through its object (`item.patch()`, `item.delete()`),
  never through a hand-built URL. The object knows which cluster it came
  from; with several clusters in view, a hand-built request goes to the
  first one.
- Component tests replace the Headlamp SDK with the doubles in
  `src/testing/`.

## Commit messages

- One short line in the present tense: "Add", "Fix", "Update".
- Explain the reason in the body when the change is not obvious.
- Do not add trailers such as `Co-Authored-By`. Pull request checks reject them.

## Pull requests

- Update `CHANGELOG.md` under an `Unreleased` heading.
- Update the docs if behaviour changes.
- Link the related issue.
- Do not sign the description with the name of a tool. A workflow removes
  such a line when it finds one.

Maintainers merge with the "Merge pull request" workflow
(`gh workflow run merge-pr.yml -f number=N`). It merges only when every check
has passed, and gives each commit on `main` the same shape: the pull request
title, no body, signed by GitHub.

## Questions

Open an issue.
