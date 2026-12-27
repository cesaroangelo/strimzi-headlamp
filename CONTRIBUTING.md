# Contributing

Thanks for your interest in the plugin.

## Getting started

Use Node 22 or 24 (`.nvmrc` says 24). The Headlamp SDK's build tools do not
run on Node 26 or later.

```bash
git clone https://github.com/cesaroangelo/strimzi-headlamp.git
cd strimzi-headlamp
npm install
git switch -c fix/my-change
```

## Commands

```bash
npm run build      # writes dist/
npm run test       # unit and component tests
npm run lint       # eslint
npm run tsc        # type check
npm run format     # prettier
npm run package    # build a .tar.gz
npm run storybook  # components with mock data
npm run licenses   # regenerate THIRD-PARTY-LICENSES.md
npm run icons      # bundle the icons src uses, after adding one
```

## Code layout

```
src/
├── components/   UI, with detail pages under one folder per resource and
│                 the topology graph under topology/
├── resources/    KubeObject classes for the Strimzi CRDs
├── hooks/        shared React hooks
├── utils/        pure helpers, covered by the unit tests
├── testing/      test doubles for the Headlamp SDK
├── mapView.tsx   resource map sources
└── index.tsx     routes, sidebar and registration
```

Outside `src/`: `examples/` holds Strimzi and Kafka clusters to test with,
`deploy/` runs Headlamp in a cluster, and `scripts/` holds the helpers the
release and the pull request checks use.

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
To look at components without a cluster, see [Storybook](docs/STORYBOOK.md).

## Code style

- TypeScript everywhere.
- Function components with hooks.
- Comment why, not what. Explain the non-obvious choices.
- Pure logic belongs in `src/utils/`, where it can be unit tested. Resource
  classes and components call it; they do not repeat it.
- Act on a resource through its object (`item.patch()`, `item.delete()`).
  The object knows which cluster it came from; a hand-built URL goes to the
  first cluster in view. When there is no object yet, as for a new resource
  or a Secret, name the cluster in the request.
- Show an action behind `Authorized`, not Headlamp's `AuthVisible`: before
  Headlamp 0.47 its cache mixes up resources with the same name in different
  namespaces.
- Show a state with `StatusChip` and link by name with `ResourceNameLink`. The
  columns that lists share are in `src/components/columns.tsx`.
- Component tests replace the Headlamp SDK with the doubles in
  `src/testing/`.

## Commit messages

- One short line in the present tense: "Add", "Fix", "Update".
- Explain the reason in the body when the change is not obvious.
- Do not add trailers such as `Co-Authored-By`. Pull request checks reject them.
- Commit as yourself: the author and committer of every commit must be the
  account that opens the pull request. Pull request checks reject commits made
  under any other identity, such as a tool's.
- `main` takes only signed commits, and only through a pull request: a push
  to it is refused. The commits on your branch need no signature: the merge
  squashes them into one commit that GitHub signs.

## Branch names

`type/topic`, in lower case: `fix/replicas-and-secret-cache`,
`ci/monthly-dependency-update`. The type is one of `feat`, `feature`, `fix`,
`docs`, `ci`, `chore`, `refactor`, `review`, `release`, `deps` or `port`. Pull
request checks reject other names.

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

## Dependency updates

The "Dependency update" workflow runs on the 3rd of each month. It moves the
direct dependencies to the newest versions `package.json` allows, and the
indirect ones with a known advisory as far as `npm audit fix` can, opens a pull
request, checks it on Node 22 and 24, and merges it when every check passes.
When a check fails, the pull request stays open and an issue labelled
`dependency-update` says so; the next successful update closes both. Start it
by hand with `gh workflow run dependencies.yml`.

Major versions are not moved: change the range in `package.json` in a pull
request of your own.

## Questions

Open an issue.
