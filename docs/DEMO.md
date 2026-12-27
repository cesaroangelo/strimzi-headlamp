# Demo walkthrough

Set up Strimzi and a small Kafka cluster from [`examples/`](../examples/README.md),
then tour the plugin. It takes about ten minutes.

## You need

- A Kubernetes cluster and `kubectl` pointing at it. Minikube or kind is
  enough: `minikube start --cpus=4 --memory=8192`. The optional Cruise Control
  and MirrorMaker 2 steps need about 10 GB: `--memory=10240`.
- Headlamp with this plugin, on the same cluster. See the
  [README](../README.md#install) to install it.

## 1. Deploy Strimzi and a cluster

From the repository root:

```bash
examples/strimzi.sh install
examples/strimzi.sh deploy kraft
```

This installs Strimzi 1.3.0 in the `strimzi-demo` namespace, then the KRaft
cluster `strimzi-demo-kraft` with one node, two topics, four users and an
HTTP Bridge. If Strimzi is already installed, the script uses its version and
namespace and prints them. For other Strimzi versions and use cases, see
[`examples/`](../examples/README.md).

If the cluster does not become ready, the script prints the command to see
why.

## 2. Tour the plugin

Open Headlamp and pick **Strimzi** in the sidebar.

1. **Kafka Clusters.** `strimzi-demo-kraft` shows mode KRaft, one replica and
   status Ready. Open it for its node pool, listeners and clients: the Bridge
   `kraft-http`. **Pause reconciliation** turns the status to Paused; resume
   it before going on.
2. **Topology.** Click **Topology** on the same page, or **View** on the list.
   The graph shows the node pool and its pod, and follows the cluster live.
3. **Kafka Node Pools.** Open `dual-role` for its roles, storage and pod.
   **Scale** changes the number of nodes. **Restart pods** restarts them one
   at a time; with one node, Kafka is down until the pod is back.
4. **Kafka Topics.** Open `kraft-basic` for its configuration. On the
   list, **Edit** it and raise the partitions; only that field is sent.
   **+ Create Topic** adds a new one.
5. **Kafka Users.** `kraft-acls` has two ACL rules: **Edit** changes rules
   and quotas. **View Secret** on `kraft-scram` shows its password, and on
   `kraft-tls` its certificate, after a warning.
6. **Kafka Bridges.** `kraft-http` shows its URL, and on its page the
   producer, consumer and CORS settings.
7. **Map.** Headlamp's map shows the Strimzi resources linked to their
   cluster, the Bridge included.

The example has no Kafka Connect, so the Connect and Connectors lists stay
empty.

## 3. Rebalance with Cruise Control

Optional, and heavier: four Kafka pods and Cruise Control.

```bash
examples/strimzi.sh deploy cruise-control
```

Then, in **Kafka Rebalances**:

1. **+ Create Rebalance** on `strimzi-demo-cc`, mode `full`. The state goes
   from Pending proposal to Proposal ready. Cruise Control first needs a few
   minutes of metrics: a Not ready rebalance just needs a **Refresh** later.
2. Open it to read the proposal: replica and leader movements, data to move,
   balancedness before and after.
3. **Approve** it. While it is Rebalancing, the page shows its progress, and
   **Stop** ends it.

To try `add-brokers`, scale the `brokers` pool to 4 first, then create a
rebalance with broker 13.

## 4. MirrorMaker 2

Optional, after the Cruise Control step: it copies the topics of
`strimzi-demo-kraft` to `strimzi-demo-cc`.

```bash
examples/strimzi.sh deploy mirror-maker-2
```

In **Kafka MirrorMaker 2**, `kraft-to-cc` reads from `strimzi-demo-kraft`
and writes to `strimzi-demo-cc`, with its connectors running. Its page lists
the mirror with its topic pattern, and the state and tasks of each connector.
On the map it links to both Kafka clusters, and the page of each Kafka
cluster lists it under Clients: it reads from `strimzi-demo-kraft` and writes
to `strimzi-demo-cc`.

## 5. Clean up

```bash
examples/strimzi.sh uninstall
```

It asks first: it removes the Strimzi CRDs, so the Strimzi resources in every
namespace.
