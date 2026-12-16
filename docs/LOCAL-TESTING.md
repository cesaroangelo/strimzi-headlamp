# Local testing

How to run your build in Headlamp against a real cluster. Use Node 22 or 24;
the build does not run on Node 26 or later.

## Build

```bash
npm install
rm -f acesaro-strimzi-headlamp-*.tar.gz
npm run build && npm run package
mkdir -p plugins && rm -rf plugins/strimzi-headlamp
tar -xzf acesaro-strimzi-headlamp-*.tar.gz -C plugins/
```

This leaves `plugins/strimzi-headlamp/` with `main.js` and `package.json`.
Headlamp needs both: it reads the SDK version from `package.json` and does
not load a plugin without it. Both `plugins/` and the archive are ignored by
git.

## Headlamp desktop app

Uninstall the catalog version first, so only one copy of the plugin is
loaded. Then copy the build into Headlamp's folder:

```bash
# macOS. On Linux the folder is ~/.config/Headlamp
DIR=~/Library/Application\ Support/Headlamp/user-plugins
mkdir -p "$DIR"
rm -rf "$DIR/strimzi-dev"
cp -r plugins/strimzi-headlamp "$DIR/strimzi-dev"
```

Quit Headlamp and open it again. Closing the window is not enough on some
systems.

Headlamp also has a `plugins` folder next to `user-plugins`, meant for
development. The packaged app reads it only when **Settings → Plugins →
Advanced → Load development plugins** is on.

To go back, delete `strimzi-dev` and install the plugin from the catalog.

## Headlamp server

Point the server at the `plugins` folder, not at `dist`: it looks for one
subfolder per plugin.

```bash
headlamp-server -plugins-dir="$PWD/plugins"
```

## Headlamp on Kubernetes

Useful to test in-cluster RBAC. See [`deploy/`](../deploy/README.md).

## A Kafka cluster to test with

[`examples/`](../examples/README.md) installs Strimzi at the version you choose
and deploys a Kafka cluster for each use case: KRaft or ZooKeeper, with or
without Cruise Control, plus an HTTP Bridge and MirrorMaker 2. The
[demo walkthrough](DEMO.md) tours the plugin on one of them.
