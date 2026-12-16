#!/usr/bin/env bash
# Installs the Strimzi operator and deploys the example Kafka clusters.
#
#   examples/strimzi.sh install [VERSION]   install the operator, 1.3.0 by default
#   examples/strimzi.sh deploy [USE_CASE]   kraft (default), cruise-control,
#                                           zookeeper, zookeeper-cruise-control,
#                                           mirror-maker-2 (after kraft and
#                                           cruise-control)
#   examples/strimzi.sh uninstall           remove the clusters and the operator,
#                                           after a confirmation (YES=1 skips it)
#
# The operator and the clusters run in one namespace: the operator's, when one
# is installed, else NAMESPACE (strimzi-demo by default). `deploy` picks the
# files for the operator it finds: strimzi-1/ for 1.0 and later, strimzi-0/
# for 0.x. `uninstall` removes the operator's CRDs, so the Strimzi resources
# in every namespace, and the namespace only if `install` created it.
set -euo pipefail

DEFAULT_VERSION="1.3.0"
WAIT_TIMEOUT="${WAIT_TIMEOUT:-15m}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

die() {
  echo "error: $*" >&2
  exit 1
}

command -v kubectl >/dev/null 2>&1 || die "kubectl not found"

# Label of the namespaces `install` creates, so `uninstall` deletes only those.
CREATED_BY="strimzi.sh"

# "<namespace> <image>" of the running operator, or nothing.
OPERATOR="$(kubectl get deployments --all-namespaces -l app=strimzi \
  -o jsonpath='{range .items[*]}{.metadata.namespace} {.spec.template.spec.containers[0].image}{"\n"}{end}' \
  2>/dev/null | head -1)"
OPERATOR_NAMESPACE="${OPERATOR%% *}"
OPERATOR_IMAGE="${OPERATOR#* }"
OPERATOR_VERSION="$(sed -n 's#^.*/operator:\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)$#\1#p' <<<"$OPERATOR_IMAGE")"
NAMESPACE="${OPERATOR_NAMESPACE:-${NAMESPACE:-strimzi-demo}}"

# Stops when an operator runs but its image has no plain version tag
# (a digest, a custom build): the commands need the version.
check_version() {
  [[ -z "$OPERATOR" || -n "$OPERATOR_VERSION" ]] ||
    die "can't read the Strimzi version from image ${OPERATOR_IMAGE} in ${OPERATOR_NAMESPACE}"
}

# Asks before a destructive step. YES=1 answers yes.
confirm() {
  [[ "${YES:-}" == 1 ]] && return
  [[ -t 0 ]] || die "no terminal to confirm: run with YES=1"
  local answer
  read -r -p "Continue? [y/N] " answer
  case "$answer" in
    y | Y | yes | YES) ;;
    *) die "cancelled" ;;
  esac
}

# The release's install file, set to install into NAMESPACE.
install_file() {
  command -v curl >/dev/null 2>&1 || die "curl not found"
  curl -fsSL "https://github.com/strimzi/strimzi-kafka-operator/releases/download/$1/strimzi-cluster-operator-$1.yaml" |
    sed "s/namespace: myproject/namespace: ${NAMESPACE}/"
}

install() {
  local version="${1:-$DEFAULT_VERSION}"
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version must look like ${DEFAULT_VERSION}"
  check_version
  if [[ "$OPERATOR_VERSION" == "$version" ]]; then
    echo "Strimzi ${version} is already installed in ${NAMESPACE}."
    return
  fi
  if [[ -n "$OPERATOR_VERSION" ]]; then
    die "Strimzi ${OPERATOR_VERSION} is installed. Its CRDs belong to the whole cluster: run '$0 uninstall' first."
  fi

  echo "==> Installing Strimzi ${version} in namespace ${NAMESPACE}"
  if ! kubectl get namespace "$NAMESPACE" >/dev/null 2>&1; then
    kubectl create namespace "$NAMESPACE"
    kubectl label namespace "$NAMESPACE" "app.kubernetes.io/managed-by=${CREATED_BY}"
  fi
  # Server-side apply: the CRDs are too large for the annotation client-side apply writes.
  install_file "$version" | kubectl apply --server-side -n "$NAMESPACE" -f -
  kubectl rollout status deployment/strimzi-cluster-operator -n "$NAMESPACE" --timeout=5m
}

deploy() {
  local use_case="${1:-kraft}" ready major minor dir
  # The resource that is ready once the use case is.
  case "$use_case" in
    kraft) ready=kafka/strimzi-demo-kraft ;;
    cruise-control) ready=kafka/strimzi-demo-cc ;;
    zookeeper) ready=kafka/strimzi-demo-zk ;;
    zookeeper-cruise-control) ready=kafka/strimzi-demo-zk-cc ;;
    mirror-maker-2) ready=kafkamirrormaker2/kraft-to-cc ;;
    *) die "unknown use case '${use_case}'. Use kraft, cruise-control, zookeeper, zookeeper-cruise-control or mirror-maker-2." ;;
  esac

  [[ -n "$OPERATOR" ]] || die "no Strimzi operator found. Run '$0 install' first."
  check_version
  major="${OPERATOR_VERSION%%.*}"
  minor="$(cut -d. -f2 <<<"$OPERATOR_VERSION")"
  if [[ "$use_case" == zookeeper* ]] && ((major >= 1 || minor > 45)); then
    die "ZooKeeper needs Strimzi 0.45 or earlier; ${OPERATOR_VERSION} is installed."
  fi
  if [[ "$use_case" != zookeeper* ]] && ((major == 0 && minor < 40)); then
    die "KRaft needs Strimzi 0.40 or later; ${OPERATOR_VERSION} is installed."
  fi
  if ((major >= 1)); then dir=strimzi-1; else dir=strimzi-0; fi
  if [[ "$use_case" == mirror-maker-2 ]] &&
    ! kubectl get kafka strimzi-demo-kraft strimzi-demo-cc -n "$NAMESPACE" >/dev/null 2>&1; then
    die "mirror-maker-2 copies strimzi-demo-kraft to strimzi-demo-cc: deploy kraft and cruise-control first."
  fi

  echo "==> Deploying ${dir}/${use_case} with Strimzi ${OPERATOR_VERSION} in ${NAMESPACE}"
  # Not recursive: the rebalances/ folder is applied by hand, when needed.
  kubectl apply -n "$NAMESPACE" -f "${HERE}/${dir}/${use_case}"

  echo "==> Waiting for ${ready} to be ready (up to ${WAIT_TIMEOUT})"
  kubectl wait "$ready" -n "$NAMESPACE" --for=condition=Ready --timeout="$WAIT_TIMEOUT" ||
    die "${ready} is not ready. See: kubectl describe ${ready} -n ${NAMESPACE}"
  echo "Done. Open Headlamp, Strimzi, on the same cluster."
}

uninstall() {
  local others
  [[ -n "$OPERATOR" ]] || die "no Strimzi operator found"
  check_version
  echo "This removes the Strimzi resources in ${NAMESPACE}, then Strimzi ${OPERATOR_VERSION} and its CRDs."
  echo "Without the CRDs, Kubernetes deletes the Strimzi resources in every namespace."
  others="$(kubectl get kafkas,kafkaconnects,kafkamirrormaker2s,kafkabridges --all-namespaces --no-headers 2>/dev/null |
    awk -v ns="$NAMESPACE" '$1 != ns { n = $2; sub("\\.[^/]*/", "/", n); print "  " n " in " $1 }' || true)"
  if [[ -n "$others" ]]; then
    echo "These are in other namespaces:"
    echo "$others"
  fi
  confirm

  echo "==> Removing the Strimzi resources in ${NAMESPACE}"
  # Clients of Kafka first: they use the users deleted next.
  kubectl delete kafkamirrormaker2s,kafkabridges,kafkaconnectors,kafkaconnects --all -n "$NAMESPACE" --wait --timeout=5m || true
  # Topics first: their finalizer needs the Topic Operator, which goes with the Kafka cluster.
  kubectl delete kafkatopics,kafkausers,kafkarebalances --all -n "$NAMESPACE" --wait --timeout=5m || true
  kubectl delete kafkas,kafkanodepools --all -n "$NAMESPACE" --wait --timeout=5m || true
  echo "==> Removing Strimzi ${OPERATOR_VERSION}"
  install_file "$OPERATOR_VERSION" | kubectl delete -n "$NAMESPACE" --ignore-not-found -f -
  if [[ "$(kubectl get namespace "$NAMESPACE" -o jsonpath='{.metadata.labels.app\.kubernetes\.io/managed-by}' 2>/dev/null)" == "$CREATED_BY" ]]; then
    kubectl delete namespace "$NAMESPACE"
  else
    echo "Kept namespace ${NAMESPACE}: this script did not create it."
  fi
}

case "${1:-}" in
  install) install "${2:-}" ;;
  deploy) deploy "${2:-}" ;;
  uninstall) uninstall ;;
  *)
    # The usage is the comment at the top of this file.
    sed -n '2,/^set /p' "$0" | grep '^#' | sed 's/^# \{0,1\}//' >&2
    exit 1
    ;;
esac
