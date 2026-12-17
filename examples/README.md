# Kafka examples

Kafka clusters to try the plugin with, for each kind of Strimzi installation.
Strimzi 1.0 and later serve only the `kafka.strimzi.io/v1` API, and 0.x only
`v1beta2`, so each use case has a folder per generation.

| Use case                   | Strimzi 1.0+               | Strimzi 0.x                                             | What you get                                                                      |
| -------------------------- | -------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `kraft`                    | `strimzi-1/kraft`          | `strimzi-0/kraft` (0.40+)                               | `strimzi-demo-kraft`: one node, two topics, SCRAM, TLS and ACL users, HTTP Bridge |
| `cruise-control`           | `strimzi-1/cruise-control` | `strimzi-0/cruise-control` (0.40+)                      | `strimzi-demo-cc`: one controller, three brokers, Cruise Control, a topic         |
| `zookeeper`                | -                          | `strimzi-0/zookeeper` (0.45 and earlier)                | `strimzi-demo-zk`: one broker, one ZooKeeper node, topics and users               |
| `zookeeper-cruise-control` | -                          | `strimzi-0/zookeeper-cruise-control` (0.45 and earlier) | `strimzi-demo-zk-cc`: three brokers, one ZooKeeper node, Cruise Control           |
| `mirror-maker-2`           | `strimzi-1/mirror-maker-2` | `strimzi-0/mirror-maker-2` (0.40+)                      | `kraft-to-cc`: MirrorMaker 2 from `strimzi-demo-kraft` to `strimzi-demo-cc`       |

The clusters use ephemeral storage, SCRAM-SHA-512 and TLS authentication, and
simple authorization, so the sample users and their ACL rules take effect.
`kraft` and `zookeeper` fit in about 2 GB of memory; the Cruise Control ones
need about 6 GB, and `mirror-maker-2` about 1 GB more.

## Quick start

`strimzi.sh` installs the operator and deploys a use case. It needs `kubectl`
and `curl`, and a cluster where you may create CRDs.

```bash
examples/strimzi.sh install          # Strimzi 1.3.0; or install 0.45.1, 0.51.0, ...
examples/strimzi.sh deploy kraft     # or cruise-control, zookeeper, zookeeper-cruise-control, mirror-maker-2
```

`deploy` reads the version of the running operator, picks the folder that
matches it, and waits for the cluster to be ready. Everything runs in one
namespace: the operator's when one is installed, else `strimzi-demo` (set
`NAMESPACE` to choose another). Use cases can run side by side there: each
names its topics, users and rebalances after itself, such as `kraft-basic`.

To try another Strimzi version, remove this one first, because its CRDs
belong to the whole cluster:

```bash
examples/strimzi.sh uninstall
examples/strimzi.sh install 0.45.1
examples/strimzi.sh deploy zookeeper
```

`uninstall` asks first, because removing the CRDs deletes the Strimzi
resources in every namespace. It deletes the namespace only if `install`
created it. `YES=1` skips the question.

## By hand

Apply a folder to a namespace your operator watches:

```bash
kubectl apply -n strimzi-demo -f examples/strimzi-1/kraft/
```

`kubectl apply -f` does not enter subfolders, so the `rebalances/` folders
are left for later.

## MirrorMaker 2

`mirror-maker-2` copies the `kraft-*` topics of `strimzi-demo-kraft` to
`strimzi-demo-cc`, so deploy `kraft` and `cruise-control` first. On the target
the copies take the source alias as a prefix, such as `kraft.kraft-basic`.
Strimzi 1.0 and later use the `v1` shape of the resource, with a `target` and a
`source` in each mirror; the 0.x file uses `clusters`, which every 0.x release
accepts.

## Rebalances

The Cruise Control use cases come with three rebalances in `rebalances/`:
`full`, `add-brokers` and `remove-brokers`. You can also create them in the
plugin.

Cruise Control needs a few minutes of broker metrics before it can make a
proposal. Until then a rebalance is Not ready, with an error about valid
windows: wait, then refresh it.

To try `add-brokers`, add a broker first. In `cruise-control`, scale the
`brokers` pool to 4: the new broker is 13. In `zookeeper-cruise-control`, set
`spec.kafka.replicas` to 4: the new broker is 3. Then apply
`rebalances/add-brokers.yaml` and approve it. Before you scale back, apply
`rebalances/remove-brokers.yaml` and approve it: the operator refuses to
remove a broker that still holds partitions.

## Change the examples

The files are written by `scripts/generate-examples.py`, so both Strimzi
generations stay the same apart from the API version and the shape of
MirrorMaker 2. Edit the script, then run it:

```bash
python3 scripts/generate-examples.py
python3 scripts/validate-examples.py
```

The second command checks every file against the CRDs of Strimzi 1.3.0,
0.51.0 and 0.45.1. Pull request checks run both and fail if the files differ
from the script's output.
