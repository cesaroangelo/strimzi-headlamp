# Demo walkthrough

Set up a small Kafka cluster with the sample files, then tour the plugin.
It takes about ten minutes.

## You need

- A Kubernetes cluster and `kubectl` pointing at it. Minikube or kind is
  enough: `minikube start --cpus=4 --memory=8192`.
- The [Strimzi operator](https://strimzi.io/quickstarts/) watching the
  `strimzi-headlamp-test` namespace, or all namespaces.
- Headlamp with this plugin, on the same cluster. See the
  [README](../README.md#install) to install it.

Check that the operator's resources are there:

```bash
kubectl get crd | grep kafka.strimzi.io
```

## 1. Deploy the sample stack

From the repository root:

```bash
bash docs/demo-apply-test-stack.sh
```

The script creates the namespace, a KRaft Kafka cluster with one node, a
topic and two users, and waits for the cluster to be ready. To apply the
files one by one, or to add more, see
[`test-files/`](../test-files/README.md).

If the cluster does not become ready:

```bash
kubectl get kafka,kafkanodepool,pods -n strimzi-headlamp-test
kubectl describe kafka strimzi-demo-kraft -n strimzi-headlamp-test
```

## 2. Tour the plugin

Open Headlamp and pick **Strimzi** in the sidebar.

1. **Kafka Clusters.** `strimzi-demo-kraft` shows mode KRaft, one replica and
   status Ready. Open it for its node pools and listener addresses. **Pause
   reconciliation** turns the status to Paused; resume it before going on.
2. **Topology.** Back on the list, click **View**. The graph shows the node
   pool and its pod, and follows the cluster live.
3. **Kafka Node Pools.** Open `brokers` for its roles, storage and pod. **Scale**
   changes the number of nodes. **Restart pods** restarts them one at a time;
   with one node, Kafka is down until the pod is back.
4. **Kafka Topics.** Open `headlamp-demo-basic` for its configuration. On the
   list, **Edit** it and raise the partitions; only that field is sent.
   **+ Create Topic** adds a new one.
5. **Kafka Users.** `headlamp-demo-acls` has two ACL rules: **Edit** changes
   rules and quotas. **View Secret** on `headlamp-demo-scram` shows its
   password, after a warning.
6. **Map.** Headlamp's map shows the Strimzi resources linked to their
   cluster.

The sample stack has no Kafka Connect, so the Connect and Connectors lists
stay empty.

## 3. Clean up

```bash
kubectl delete namespace strimzi-headlamp-test
```
