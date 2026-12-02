#!/usr/bin/env bash
# Applies the sample stack from test-files/: a KRaft Kafka cluster, a topic
# and two users. With the argument `cruise-control`, applies instead the
# cluster with Cruise Control and a topic to rebalance.
# Run it from anywhere; paths are relative to this script.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_FILES="${SCRIPT_DIR}/../test-files"
NS="strimzi-headlamp-test"
STACK="${1:-basic}"
case "${STACK}" in
  basic) KAFKA_NAME="strimzi-demo-kraft"; KAFKA_FILE="kraft-ephemeral.yaml" ;;
  cruise-control) KAFKA_NAME="strimzi-demo-cc"; KAFKA_FILE="kraft-cruise-control.yaml" ;;
  *)
    echo "usage: $0 [basic|cruise-control]" >&2
    exit 1
    ;;
esac
WAIT_TIMEOUT="${WAIT_TIMEOUT:-15m}"

if ! command -v kubectl >/dev/null 2>&1; then
  echo "error: kubectl not found in PATH" >&2
  exit 1
fi

if [[ ! -d "${TEST_FILES}" ]]; then
  echo "error: test-files not found at ${TEST_FILES}" >&2
  exit 1
fi

# The samples use kafka.strimzi.io/v1beta2. Strimzi 1.0 and later serve only
# v1, so convert them when the cluster does not serve v1beta2.
if kubectl api-versions | grep -qx "kafka.strimzi.io/v1beta2"; then
  apply() { kubectl apply -f "$1"; }
else
  apply() { sed 's#kafka.strimzi.io/v1beta2#kafka.strimzi.io/v1#' "$1" | kubectl apply -f -; }
fi

echo "==> Applying namespace"
apply "${TEST_FILES}/namespace.yaml"

echo "==> Applying Kafka: ${KAFKA_NAME}"
apply "${TEST_FILES}/kafka/${KAFKA_FILE}"

echo "==> Waiting for Kafka to be Ready (timeout ${WAIT_TIMEOUT}) ..."
if kubectl wait "kafka/${KAFKA_NAME}" -n "${NS}" --for=condition=Ready --timeout="${WAIT_TIMEOUT}"; then
  echo "    Kafka is Ready."
else
  echo "error: Kafka did not become Ready in time." >&2
  echo "    kubectl get kafka,kafkanodepool,pods -n ${NS}" >&2
  echo "    kubectl describe kafka ${KAFKA_NAME} -n ${NS}" >&2
  exit 1
fi

if [[ "${STACK}" == "cruise-control" ]]; then
  echo "==> Applying a topic to rebalance"
  apply "${TEST_FILES}/topics/topic-cruise-control.yaml"
else
  echo "==> Applying a topic and two users"
  apply "${TEST_FILES}/topics/topic-basic-kraft.yaml"
  apply "${TEST_FILES}/users/user-scram-kraft.yaml"
  apply "${TEST_FILES}/users/user-with-acls-kraft.yaml"
fi

echo ""
echo "Done. Next steps:"
echo "  - kubectl get kafka,kafkanodepool,kafkatopic,kafkauser,kafkarebalance -n ${NS}"
echo "  - Open Headlamp → Strimzi → Kafka Clusters (same kube context)"
echo "  - Clean up: kubectl delete namespace ${NS}"
