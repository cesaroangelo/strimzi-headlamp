# Sample manifests

Kafka clusters, topics and users to try the plugin against a real cluster.
The [demo walkthrough](../docs/DEMO.md) applies the main ones for you.

You need a cluster with the
[Strimzi operator](https://strimzi.io/quickstarts/) watching the
`strimzi-headlamp-test` namespace.

## Files

| File                                  | What it creates                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| `namespace.yaml`                      | The `strimzi-headlamp-test` namespace                                                      |
| `kafka/kraft-ephemeral.yaml`          | KRaft cluster `strimzi-demo-kraft` with one node pool                                      |
| `kafka/zookeeper-ephemeral.yaml`      | ZooKeeper cluster `strimzi-demo-zk`. Strimzi 0.45 or earlier only                          |
| `kafka/kafka-invalid-version.yaml`    | A cluster that never gets ready, to see the Not Ready status. Strimzi 0.45 or earlier only |
| `topics/*-kraft.yaml`                 | Topics on the KRaft cluster                                                                |
| `users/*-kraft.yaml`                  | Users on the KRaft cluster: SCRAM, TLS, and one with ACL rules                             |
| `topics/*-zk.yaml`, `users/*-zk.yaml` | The same for the ZooKeeper cluster                                                         |

The files use `kafka.strimzi.io/v1beta2`. On Strimzi 1.0 or later, which
serves only `v1`, change the version as you apply:

```bash
sed 's#kafka.strimzi.io/v1beta2#kafka.strimzi.io/v1#' kafka/kraft-ephemeral.yaml | kubectl apply -f -
```

## Apply

```bash
kubectl apply -f namespace.yaml
kubectl apply -f kafka/kraft-ephemeral.yaml
kubectl wait kafka/strimzi-demo-kraft -n strimzi-headlamp-test --for=condition=Ready --timeout=15m

kubectl apply -f topics/topic-basic-kraft.yaml
kubectl apply -f topics/topic-high-partitions-kraft.yaml
kubectl apply -f users/user-scram-kraft.yaml
kubectl apply -f users/user-tls-kraft.yaml
kubectl apply -f users/user-with-acls-kraft.yaml
```

A topic or user belongs to the cluster named in its `strimzi.io/cluster`
label, so apply only the files that match the cluster you created.

## Clean up

```bash
kubectl delete namespace strimzi-headlamp-test
```

## Change the samples

- **Storage.** Replace `ephemeral` with `persistent-claim` and set a `size`.
- **Kafka version.** The KRaft sample sets none, so the operator uses its
  default. To pin one, set `spec.kafka.version` to a version your operator
  supports.
