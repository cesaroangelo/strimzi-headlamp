# Headlamp in a cluster

Manifests that run Headlamp with the plugin inside a local cluster. They mount
the plugin from a folder on the node (`hostPath`), so they fit Docker Desktop,
kind or Minikube, not a shared cluster.

| File                    | Access of the `headlamp` service account                   |
| ----------------------- | ---------------------------------------------------------- |
| `headlamp.yaml`         | `cluster-admin`. The simplest for a first try              |
| `headlamp-minimal.yaml` | Only what the plugin needs. Use it to test with least RBAC |

## Deploy

1. Build and unpack the plugin, from the repository root:

   ```bash
   npm install
   rm -f acesaro-strimzi-headlamp-*.tar.gz
   npm run build && npm run package
   mkdir -p plugins && rm -rf plugins/strimzi-headlamp
   tar -xzf acesaro-strimzi-headlamp-*.tar.gz -C plugins/
   ```

2. In the manifest, set the `hostPath` `path` to the absolute path of that
   `plugins` folder. The path is read on the node: with kind or Minikube,
   mount the folder into the node first.

3. Apply it and create a sign-in token:

   ```bash
   kubectl apply -f deploy/headlamp.yaml
   kubectl -n headlamp create token headlamp --duration=24h
   ```

4. Open http://localhost:30080 and sign in with the token. If the node port
   is not reachable on your cluster, forward a port and open
   http://localhost:8080:

   ```bash
   kubectl port-forward -n headlamp svc/headlamp 8080:80
   ```

To load a new build, repeat step 1, then restart Headlamp and reload the
browser with a hard refresh (`Cmd+Shift+R` or `Ctrl+Shift+R`):

```bash
kubectl rollout restart deployment/headlamp -n headlamp
```

To remove everything: `kubectl delete -f deploy/headlamp.yaml`.

## Minimal permissions

The ClusterRole in `headlamp-minimal.yaml` grants:

| Resources                                                                                     | Access                  |
| --------------------------------------------------------------------------------------------- | ----------------------- |
| `kafkas`, `kafkanodepools`, `kafkatopics`, `kafkausers`, `kafkaconnectors`, `kafkarebalances` | read and write          |
| `kafkaconnects`, `kafkamirrormaker2s`, `kafkabridges`, `strimzipodsets`                       | read                    |
| `pods`                                                                                        | read and patch          |
| `events`, `configmaps`                                                                        | read                    |
| `secrets`                                                                                     | read, for user password |

ConfigMaps are read only for the progress of a running rebalance. Reading
Secrets is the sensitive part. Remove that rule if nobody should see
user credentials in Headlamp: the plugin then hides the button. Patching pods
is only for restarts. To make the plugin read-only, keep only `get`, `list`
and `watch` everywhere.

Headlamp's own pages, such as workloads or nodes, show a permission error
with this role. That is expected.

## Shared clusters

Do not use these manifests as they are. Install Headlamp with its
[Helm chart](https://headlamp.dev/docs/latest/installation/in-cluster/), let
it fetch the plugin from Artifact Hub, and give your users the rules of the
ClusterRole above.

## Troubleshooting

- **The plugin is missing.** Check that the `hostPath` folder holds
  `strimzi-headlamp/main.js` and `strimzi-headlamp/package.json`, then read
  the logs: `kubectl logs -n headlamp -l app=headlamp`.
- **The pod does not start.** `kubectl describe pod -n headlamp -l app=headlamp`
  usually shows a wrong `hostPath`.
- **"Strimzi not detected".** The token cannot see the Strimzi API groups,
  or the operator is not installed.
