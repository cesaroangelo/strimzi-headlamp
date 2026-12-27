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

[![Demo](https://img.youtube.com/vi/4C3G2nlnKys/maxresdefault.jpg)](https://www.youtube.com/watch?v=4C3G2nlnKys)

## Features

- **Kafka clusters** — status, version, node count, listener addresses, KRaft
  or ZooKeeper mode, a live topology of node pools and pods, and the Connect
  clusters, MirrorMaker 2 and Bridges that read from or write to it; pause and
  resume reconciliation
- **Node pools** — roles, storage, node IDs and pods; scale, and restart the
  whole pool or a single pod
- **Rebalances** — create a Cruise Control rebalance, read its proposal,
  approve, refresh or stop it, and follow its progress
- **Topics** — create, edit and delete: partitions, replicas, retention,
  compression and min in-sync replicas
- **Users** — create, edit and delete: SCRAM-SHA-512 or TLS authentication,
  allow and deny ACL rules, and quotas; view the generated password or
  certificate
- **Connect clusters** — the Kafka cluster they use, their connectors with
  the way each moves data, replicas, version, REST endpoint and connector
  plugins
- **Connectors** — source or sink, desired and runtime state, tasks, and the
  error of a failed one; pause, resume or restart the connector or a single
  task
- **MirrorMaker 2** — the Kafka clusters it reads from and writes to, the
  topics and groups each mirror copies, and the state, tasks and errors of its
  connectors
- **Bridges** — the Kafka cluster they use and whether they read, write or
  both; replicas, URL, and the HTTP, producer and consumer settings
- **Resource map** — Strimzi resources on Headlamp's map, linked to their
  cluster
- **Several clusters** — every action goes to the cluster of the row you act on
- **Permissions** — an action shows only when you may run it
- **Status** — a resource that is not ready says why, in the operator's words:
  hover its status in a list, or open its page

## Requirements

- Headlamp 0.30 or later
- A cluster running the Strimzi operator. Both API versions work: `v1beta2` on
  Strimzi 0.x, and `v1` on Strimzi 1.0 and later. The plugin uses the one the
  cluster serves.
- To view a Strimzi 0.x cluster and a 1.x one at the same time, Headlamp 0.47
  or later. Older versions read both with the same API version, so the lists
  miss the resources of one.

## Install

**From the plugin catalog**, the simplest way. In Headlamp open **Plugin
Catalog**, search for "Strimzi", pick the entry from the `strimzi-headlamp`
repository and install it. Updates arrive the same way.

**By hand.** Download the `.tar.gz` from the
[latest release](https://github.com/cesaroangelo/strimzi-headlamp/releases/latest)
and extract it into Headlamp's plugin folder:

```bash
# macOS. On Linux the folder is ~/.config/Headlamp
DIR=~/Library/Application\ Support/Headlamp/user-plugins/strimzi
mkdir -p "$DIR"
tar -xzf *strimzi-headlamp-*.tar.gz -C "$DIR" --strip-components=1
```

Then quit Headlamp and open it again. Older Headlamp versions have no
`user-plugins` folder; use `plugins` there.

**In a cluster or as a server.** Point `-plugins-dir` at the folder that holds
the extracted plugin. [`deploy/`](deploy/README.md) has ready manifests.

The package is also on npm as
[`@acesaro/strimzi-headlamp`](https://www.npmjs.com/package/@acesaro/strimzi-headlamp).

## What it does to your resources

- An edit, a scale or a connector action sends a JSON merge-patch with only
  the changed fields. The rest of the resource is untouched, so resources
  managed by GitOps are safe.
- A restart sets an annotation, which the operator removes once done:
  `strimzi.io/restart` or `strimzi.io/restart-task` on a connector,
  `strimzi.io/manual-rolling-update` on each pod to restart. The operator
  restarts pods one at a time.
- Pausing a Kafka cluster sets `strimzi.io/pause-reconciliation: "true"` on
  it; resuming removes the annotation.
- Approving, refreshing or stopping a rebalance sets `strimzi.io/rebalance`,
  which the operator removes once done. Deleting a rebalance does not stop
  one in progress.
- A user's password or certificate is read from its Secret only after you
  confirm a warning, and is kept only while the dialog is open. Connector
  config values that look like credentials stay masked until you ask for
  them.
- The plugin has no form of its own for Connect clusters, MirrorMaker 2 and
  Bridges: their specs are easier to keep in YAML. Headlamp's own buttons on
  their pages still edit and delete them. Pod sets belong to the operator, so
  the plugin only reads them.
- The topology view can edit the Kafka cluster and its node pools as JSON, if
  you may update them. Saving sends the whole resource, not a patch, and fails
  if it changed since you opened it.

## Development

Use Node 22 or 24.

```bash
npm install
npm run build
npm run test
```

- [Contributing](CONTRIBUTING.md) — commands, code layout and pull requests
- [Local testing](docs/LOCAL-TESTING.md) — run your build in Headlamp
- [Examples](examples/README.md) — Strimzi and Kafka clusters for each use case
- [Demo walkthrough](docs/DEMO.md) — set up a cluster and tour the UI
- [Storybook](docs/STORYBOOK.md) — components with mock data, no cluster
- [Releasing](docs/RELEASING.md) — version, tag and publish

## Downloads

Downloads of the release archives, recorded once a day. The Headlamp catalog
downloads the archive at each install or update, so this is the closest count
of real use.

[![Release downloads](https://raw.githubusercontent.com/cesaroangelo/strimzi-headlamp/badges/downloads.svg)](https://github.com/cesaroangelo/strimzi-headlamp/releases)

## License

Apache 2.0 — see [LICENSE](LICENSE). The build bundles its runtime
dependencies into `dist/main.js`; their licences are in
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md), which ships with every
release archive.
