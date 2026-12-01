# Strimzi Headlamp Plugin

[![CI](https://github.com/cesaroangelo/strimzi-headlamp/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/cesaroangelo/strimzi-headlamp/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/cesaroangelo/strimzi-headlamp)](https://github.com/cesaroangelo/strimzi-headlamp/releases/latest)
[![License](https://img.shields.io/github/license/cesaroangelo/strimzi-headlamp)](LICENSE)
[![Artifact Hub](https://img.shields.io/endpoint?url=https://artifacthub.io/badge/repository/strimzi-headlamp)](https://artifacthub.io/packages/search?repo=strimzi-headlamp)
[![Downloads](https://img.shields.io/github/downloads/cesaroangelo/strimzi-headlamp/total?label=downloads)](https://github.com/cesaroangelo/strimzi-headlamp/releases)
[![npm](https://img.shields.io/npm/v/@acesaro/strimzi-headlamp)](https://www.npmjs.com/package/@acesaro/strimzi-headlamp)
[![npm pulls](https://img.shields.io/npm/d18m/@acesaro/strimzi-headlamp?label=npm%20pulls)](https://www.npmjs.com/package/@acesaro/strimzi-headlamp)
[![Headlamp](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/cesaroangelo/strimzi-headlamp/badges/headlamp.json)](https://headlamp.dev/)
[![Strimzi API](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/cesaroangelo/strimzi-headlamp/badges/strimzi.json)](https://strimzi.io/)

Manage [Strimzi](https://strimzi.io/) resources — Apache Kafka on Kubernetes —
from the [Headlamp](https://headlamp.dev/) UI.

[![Demo](https://img.youtube.com/vi/MNt28s6b5d8/sddefault.jpg)](https://www.youtube.com/watch?v=MNt28s6b5d8)

## Features

- **Kafka clusters** — status, version, node count, node pools, listener
  addresses, and KRaft or ZooKeeper mode, plus a live topology view of node
  pools and pods
- **Node pools** — their own list and page, with roles, storage, node IDs and
  pods, and a scale action
- **Topics** — create, edit and delete, with partitions, replicas, retention,
  compression and min in-sync replicas. An edit changes only the fields you
  touch
- **Users** — create, edit and delete, with SCRAM-SHA-512 or TLS
  authentication, allow and deny ACL rules, and quotas; view the generated
  password or certificate
- **Connect clusters** — replicas, version, bootstrap servers, the REST
  endpoint, and the connector plugins the operator found
- **Connectors** — desired state against runtime state, per-task detail with
  the error of a failed task, and pause, resume, start or restart in one step,
  for the connector or a single task; values that look like credentials stay
  masked until you ask for them
- **Resource map** — Strimzi resources appear on Headlamp's map, linked to the
  cluster they belong to
- Works across namespaces, with search and sorting on every list
- Works with several clusters in view: every action goes to the cluster of
  the row you act on
- Shows edit, delete and other actions only when you have the permission

## Requirements

- Headlamp 0.30 or later
- A cluster running the Strimzi operator. Both API versions work: `v1beta2` on
  Strimzi 0.x, and `v1` on Strimzi 1.0 and later. The plugin uses the one the
  cluster serves.

## Install

From a release archive:

```bash
# macOS
mkdir -p ~/Library/Application\ Support/Headlamp/plugins/strimzi
tar -xzf *strimzi-headlamp-*.tar.gz \
  -C ~/Library/Application\ Support/Headlamp/plugins/strimzi --strip-components=1

# Linux
mkdir -p ~/.config/Headlamp/plugins/strimzi
tar -xzf *strimzi-headlamp-*.tar.gz \
  -C ~/.config/Headlamp/plugins/strimzi --strip-components=1
```

Then restart Headlamp.

From npm:

```bash
npm install @acesaro/strimzi-headlamp
```

With Headlamp server:

```bash
headlamp-server -plugins-dir=/path/to/plugin
```

To run Headlamp in your cluster with the plugin, see [`deploy/`](deploy/README.md).

## Supported resources

All of these are served as `kafka.strimzi.io/v1` or `v1beta2`, depending on the
operator version. `StrimziPodSet` comes from `core.strimzi.io`.

| Resource | What you can do |
|---|---|
| `Kafka` | View status, node pools, listener addresses, and KRaft or ZooKeeper mode; open the topology view; edit as JSON from the topology |
| `KafkaNodePool` | List and page with roles, storage, node IDs and pods; scale; shown on the Kafka cluster page and in the topology view; edit as JSON from the topology |
| `StrimziPodSet` | Shown in the topology view. Read-only: the operator owns it |
| `KafkaTopic` | Create, edit and delete. Set partitions, replicas, retention, min in-sync replicas, and compression (`gzip`, `snappy`, `lz4`, `zstd`, `uncompressed`, `producer`) |
| `KafkaUser` | Create, edit and delete, with SCRAM-SHA-512 or TLS authentication, `simple` allow and deny ACL rules on topics, groups, transactional IDs and the cluster, and quotas. Reveal the generated password or certificate |
| `KafkaConnect` | View spec, status, the REST endpoint, and the connector plugins the operator found |
| `KafkaConnector` | View the full config, the per-task state and the error of a failed task; pause, resume, start, and restart the connector or one task. Credential-like config values stay masked until revealed |

Connect clusters are read-only on purpose. Their spec covers images, config,
TLS and authentication, which are easier to keep in YAML.

Topic and user edits, scaling and connector actions send a JSON merge-patch
with only the changed fields, so the rest of the resource is untouched. This
is safe for resources managed by GitOps.

A restart adds the `strimzi.io/restart` or `strimzi.io/restart-task`
annotation; the operator restarts at its next reconciliation and removes it.

The password or certificate of a user is read from its Secret only after you
confirm the warning.

## Development

```bash
npm install
npm run build      # writes dist/
npm run test       # unit tests
npm run lint       # eslint
npm run tsc        # type check
npm run package    # build a .tar.gz
npm run storybook  # component workbench
npm run licenses   # regenerate THIRD-PARTY-LICENSES.md
```

Layout:

```
src/
├── components/   UI, with detail views under one folder per resource
├── resources/    KubeObject classes for the Strimzi CRDs
├── hooks/        shared React hooks
├── utils/        pure helpers, covered by the unit tests
├── testing/      test doubles for the Headlamp SDK
├── mapView.tsx   resource map sources
└── index.tsx     routes, sidebar and registration
```

Guides:

- [Local testing](docs/LOCAL-TESTING.md) — run the plugin against a cluster
- [Demo walkthrough](docs/DEMO.md) — set up a cluster and tour the UI
- [Storybook](STORYBOOK_AND_LOCAL_TESTING.md) — component workbench
- [Releasing](docs/RELEASING.md) — version, tag and publish

## Downloads

Release archive downloads, recorded once a day. Installs and updates from the
Headlamp catalog download the archive, so this is the closest count of real
use.

[![Release downloads](https://raw.githubusercontent.com/cesaroangelo/strimzi-headlamp/badges/downloads.svg)](https://github.com/cesaroangelo/strimzi-headlamp/releases)

## License

Apache 2.0 — see [LICENSE](LICENSE).

The build bundles its runtime dependencies into `dist/main.js`. Their licences
are listed in [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md), which ships
with every release archive.

## Links

- [Strimzi documentation](https://strimzi.io/documentation/)
- [Headlamp plugin development](https://headlamp.dev/docs/latest/development/plugins/)
- [Apache Kafka](https://kafka.apache.org/)
