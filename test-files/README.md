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
| `kafka/kraft-cruise-control.yaml`     | KRaft cluster `strimzi-demo-cc` with Cruise Control and three brokers                      |
| `kafka/zookeeper-ephemeral.yaml`      | ZooKeeper cluster `strimzi-demo-zk`. Strimzi 0.45 or earlier only                          |
| `kafka/kafka-invalid-version.yaml`    | A cluster that never gets ready, to see the Not Ready status. Strimzi 0.45 or earlier only |
| `topics/*-kraft.yaml`                 | Topics on the KRaft cluster                                                                |
| `topics/topic-cruise-control.yaml`    | A topic with 12 partitions on the Cruise Control cluster                                   |
| `users/*-kraft.yaml`                  | Users on the KRaft cluster: SCRAM, TLS, and one with ACL rules                             |
| `topics/*-zk.yaml`, `users/*-zk.yaml` | The same for the ZooKeeper cluster                                                         |
| `rebalances/*.yaml`                   | Rebalances of the Cruise Control cluster: full, add-brokers and remove-brokers             |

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

## Cruise Control

`kafka/kraft-cruise-control.yaml` runs four Kafka pods and Cruise Control,
so give the cluster about 6 GB of memory.

```bash
kubectl apply -f namespace.yaml
kubectl apply -f kafka/kraft-cruise-control.yaml
kubectl wait kafka/strimzi-demo-cc -n strimzi-headlamp-test --for=condition=Ready --timeout=15m
kubectl apply -f topics/topic-cruise-control.yaml
kubectl apply -f rebalances/rebalance-full.yaml
```

Cruise Control needs a few minutes of broker metrics before it can make a
proposal. Until then a rebalance is Not ready, with an error about valid
windows: wait, then refresh it.

The brokers have node IDs 10, 11 and 12. To try the other modes:

1. Scale the `brokers` pool to 4. The new broker is 13.
2. Apply `rebalances/rebalance-add-brokers.yaml` and approve its proposal.
3. Before scaling back to 3, apply `rebalances/rebalance-remove-brokers.yaml`
   and approve it: the operator refuses to remove a broker that still holds
   partitions.

## Clean up

```bash
kubectl delete namespace strimzi-headlamp-test
```

## Change the samples

- **Storage.** Replace `ephemeral` with `persistent-claim` and set a `size`.
- **Kafka version.** The KRaft sample sets none, so the operator uses its
  default. To pin one, set `spec.kafka.version` to a version your operator
  supports.
