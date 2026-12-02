#!/usr/bin/env bash
# Installs the Strimzi operator and deploys the example Kafka clusters.
#
#   examples/strimzi.sh install [VERSION]   install the operator, 1.3.0 by default
#   examples/strimzi.sh deploy [USE_CASE]   kraft (default), cruise-control,
#                                           zookeeper, zookeeper-cruise-control
#   examples/strimzi.sh uninstall           remove the clusters and the operator
#
# The operator and the clusters run in one namespace: the operator's, when one
# is installed, else NAMESPACE (strimzi-demo by default). `deploy` picks the
# files for the operator it finds: strimzi-1/ for 1.0 and later, strimzi-0/
# for 0.x.
set -euo pipefail

DEFAULT_VERSION="1.3.0"
WAIT_TIMEOUT="${WAIT_TIMEOUT:-15m}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

die() {
  echo "error: $*" >&2
  exit 1
}

command -v kubectl >/dev/null 2>&1 || die "kubectl not found"

# "<namespace> <version>" of the running operator, or nothing.
find_operator() {
  kubectl get deployments --all-namespaces -l app=strimzi \
    -o jsonpath='{range .items[*]}{.metadata.namespace} {.spec.template.spec.containers[0].image}{"\n"}{end}' \
    2>/dev/null | sed -n 's#^\([^ ]*\) .*/operator:\([0-9][0-9.]*\)$#\1 \2#p' | head -1
}

OPERATOR="$(find_operator)"
OPERATOR_NAMESPACE="${OPERATOR%% *}"
OPERATOR_VERSION="${OPERATOR##* }"
NAMESPACE="${OPERATOR_NAMESPACE:-${NAMESPACE:-strimzi-demo}}"

# The release's install file, set to install into NAMESPACE.
install_file() {
  command -v curl >/dev/null 2>&1 || die "curl not found"
  curl -fsSL "https://github.com/strimzi/strimzi-kafka-operator/releases/download/$1/strimzi-cluster-operator-$1.yaml" |
    sed "s/namespace: myproject/namespace: ${NAMESPACE}/"
}

install() {
  local version="${1:-$DEFAULT_VERSION}"
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version must look like ${DEFAULT_VERSION}"
  if [[ "$OPERATOR_VERSION" == "$version" ]]; then
    echo "Strimzi ${version} is already installed in ${NAMESPACE}."
    return
  fi
  if [[ -n "$OPERATOR_VERSION" ]]; then
    die "Strimzi ${OPERATOR_VERSION} is installed. Its CRDs belong to the whole cluster: run '$0 uninstall' first."
  fi

  echo "==> Installing Strimzi ${version} in namespace ${NAMESPACE}"
  kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
  # Server-side apply: the CRDs are too large for the annotation client-side apply writes.
  install_file "$version" | kubectl apply --server-side -n "$NAMESPACE" -f -
  kubectl rollout status deployment/strimzi-cluster-operator -n "$NAMESPACE" --timeout=5m
}

deploy() {
  local use_case="${1:-kraft}" cluster major minor dir
  case "$use_case" in
    kraft) cluster=strimzi-demo-kraft ;;
    cruise-control) cluster=strimzi-demo-cc ;;
    zookeeper) cluster=strimzi-demo-zk ;;
    zookeeper-cruise-control) cluster=strimzi-demo-zk-cc ;;
    *) die "unknown use case '${use_case}'. Use kraft, cruise-control, zookeeper or zookeeper-cruise-control." ;;
  esac

  [[ -n "$OPERATOR_VERSION" ]] || die "no Strimzi operator found. Run '$0 install' first."
  major="${OPERATOR_VERSION%%.*}"
  minor="$(cut -d. -f2 <<<"$OPERATOR_VERSION")"
  if [[ "$use_case" == zookeeper* ]] && ((major >= 1 || minor > 45)); then
    die "ZooKeeper needs Strimzi 0.45 or earlier; ${OPERATOR_VERSION} is installed."
  fi
  if [[ "$use_case" != zookeeper* ]] && ((major == 0 && minor < 40)); then
    die "KRaft needs Strimzi 0.40 or later; ${OPERATOR_VERSION} is installed."
  fi
  if ((major >= 1)); then dir=strimzi-1; else dir=strimzi-0; fi

  echo "==> Deploying ${dir}/${use_case} with Strimzi ${OPERATOR_VERSION} in ${NAMESPACE}"
  # Not recursive: the rebalances/ folder is applied by hand, when needed.
  kubectl apply -n "$NAMESPACE" -f "${HERE}/${dir}/${use_case}"

  echo "==> Waiting for ${cluster} to be ready (up to ${WAIT_TIMEOUT})"
  kubectl wait "kafka/${cluster}" -n "$NAMESPACE" --for=condition=Ready --timeout="$WAIT_TIMEOUT" ||
    die "${cluster} is not ready. See: kubectl describe kafka ${cluster} -n ${NAMESPACE}"
  echo "Done. Open Headlamp, Strimzi, on the same cluster."
}

uninstall() {
  [[ -n "$OPERATOR_VERSION" ]] || die "no Strimzi operator found"
  echo "==> Removing the Strimzi resources in ${NAMESPACE}"
  # Topics first: their finalizer needs the Topic Operator, which goes with the Kafka cluster.
  kubectl delete kafkatopics,kafkausers,kafkarebalances --all -n "$NAMESPACE" --wait --timeout=5m || true
  kubectl delete kafkas,kafkanodepools --all -n "$NAMESPACE" --wait --timeout=5m || true
  echo "==> Removing Strimzi ${OPERATOR_VERSION}"
  install_file "$OPERATOR_VERSION" | kubectl delete -n "$NAMESPACE" --ignore-not-found -f -
  kubectl delete namespace "$NAMESPACE" --ignore-not-found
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
