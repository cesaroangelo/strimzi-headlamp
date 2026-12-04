"""Writes the Kafka examples in examples/ from one description.

Strimzi 1.0 serves only the `kafka.strimzi.io/v1` API and Strimzi 0.x only
`v1beta2` (0.49 to 0.51 serve both), so each use case exists twice. Writing
both from here keeps them identical except for what really differs: the API
version and the annotations 0.45 and earlier need.

Usage: python3 scripts/generate-examples.py
Edit this script, not the files: pull request checks fail when they differ.
"""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'examples')

LISTENERS = """    listeners:
      - name: plain
        port: 9092
        type: internal
        tls: false
        authentication:
          type: scram-sha-512
      - name: tls
        port: 9093
        type: internal
        tls: true
        authentication:
          type: tls
    authorization:
      type: simple
"""

def config(rf, isr):
    return f"""    config:
      offsets.topic.replication.factor: {rf}
      transaction.state.log.replication.factor: {rf}
      transaction.state.log.min.isr: {isr}
      default.replication.factor: {rf}
      min.insync.replicas: {isr}
"""

ENTITY = """  entityOperator:
    topicOperator: {}
    userOperator: {}
"""

def kraft_annotations(gen):
    if gen == 1:
        return ""
    return """  annotations:
    # Needed by Strimzi 0.45 and earlier, ignored by later versions.
    strimzi.io/node-pools: enabled
    strimzi.io/kraft: enabled
"""

def prefix(cluster):
    """Prefix of a use case's topics, users and rebalances: strimzi-demo-zk-cc -> zk-cc.

    All use cases can share one namespace, so their resources need names of
    their own: a topic applied twice under one name moves to the last cluster.
    """
    return cluster.removeprefix("strimzi-demo-")


def api(gen):
    return "kafka.strimzi.io/v1" if gen == 1 else "kafka.strimzi.io/v1beta2"

def pool(gen, cluster, name, replicas, roles, ids=None):
    ann = ""
    if ids:
        ann = f"""  annotations:
    strimzi.io/next-node-ids: "{ids}"
"""
    roles_yaml = "".join(f"    - {r}\n" for r in roles)
    return f"""---
apiVersion: {api(gen)}
kind: KafkaNodePool
metadata:
  name: {name}
  labels:
    strimzi.io/cluster: {cluster}
{ann}spec:
  replicas: {replicas}
  roles:
{roles_yaml}  storage:
    type: ephemeral
"""

def topic(gen, cluster, name, partitions, replicas, cfg=None):
    cfg_yaml = ""
    if cfg:
        cfg_yaml = "  config:\n" + "".join(f"    {k}: {v}\n" for k, v in cfg.items())
    return f"""---
apiVersion: {api(gen)}
kind: KafkaTopic
metadata:
  name: {name}
  labels:
    strimzi.io/cluster: {cluster}
spec:
  partitions: {partitions}
  replicas: {replicas}
{cfg_yaml}"""

def users(gen, cluster):
    a = api(gen)
    return f"""# Users of {cluster}: SCRAM, TLS, and SCRAM with ACL rules.
---
apiVersion: {a}
kind: KafkaUser
metadata:
  name: {prefix(cluster)}-scram
  labels:
    strimzi.io/cluster: {cluster}
spec:
  authentication:
    type: scram-sha-512
---
apiVersion: {a}
kind: KafkaUser
metadata:
  name: {prefix(cluster)}-tls
  labels:
    strimzi.io/cluster: {cluster}
spec:
  authentication:
    type: tls
---
apiVersion: {a}
kind: KafkaUser
metadata:
  name: {prefix(cluster)}-acls
  labels:
    strimzi.io/cluster: {cluster}
spec:
  authentication:
    type: scram-sha-512
  authorization:
    type: simple
    acls:
      - resource:
          type: topic
          name: {prefix(cluster)}-basic
          patternType: literal
        operations:
          - Read
          - Write
          - Describe
      - resource:
          type: group
          name: {prefix(cluster)}-
          patternType: prefix
        operations:
          - Read
"""

def topics_small(gen, cluster):
    return (f"# Topics of {cluster}.\n"
            + topic(gen, cluster, f"{prefix(cluster)}-basic", 3, 1,
                    {"retention.ms": 7200000, "compression.type": "producer"})
            + topic(gen, cluster, f"{prefix(cluster)}-many-partitions", 12, 1,
                    {"min.insync.replicas": 1}))

def topic_cc(gen, cluster):
    return (f"# A topic with replicas on every broker, so a rebalance has partitions to move.\n"
            + topic(gen, cluster, f"{prefix(cluster)}-rebalance", 12, 3))

def rebalance(gen, cluster, name, comment, mode=None, brokers=None):
    spec = "spec: {}\n" if not mode else f"spec:\n  mode: {mode}\n  brokers: [{brokers}]\n"
    return f"""{comment}
apiVersion: {api(gen)}
kind: KafkaRebalance
metadata:
  name: {name}
  labels:
    strimzi.io/cluster: {cluster}
{spec}"""

def rebalances(gen, cluster, new_broker, scale_how):
    return {
        "full.yaml": rebalance(gen, cluster, f"{prefix(cluster)}-full",
            "# Balances the partitions across all brokers, with the default goals of\n"
            "# Cruise Control. Approve the proposal in the plugin once it is ready."),
        "add-brokers.yaml": rebalance(gen, cluster, f"{prefix(cluster)}-add-brokers",
            f"# Moves partitions to broker {new_broker}, once {scale_how} has added it.",
            "add-brokers", new_broker),
        "remove-brokers.yaml": rebalance(gen, cluster, f"{prefix(cluster)}-remove-brokers",
            f"# Moves partitions off broker {new_broker}, before it is removed again: the\n"
            "# operator refuses to remove a broker that still holds partitions.",
            "remove-brokers", new_broker),
    }

def header(gen):
    """First line of a Kafka file: the Strimzi versions it is for."""
    if gen == 1:
        return "# Strimzi 1.0 and later (API kafka.strimzi.io/v1).\n"
    return "# Strimzi 0.40 to 0.51 (API kafka.strimzi.io/v1beta2).\n"


def kraft_kafka(gen):
    c = "strimzi-demo-kraft"
    return (header(gen)
        + f"# KRaft cluster {c}: one node, both controller and broker.\n"
        + "#\n# The listeners use SCRAM-SHA-512 and mutual TLS, and simple authorization is\n"
          "# on, so the sample users and their ACL rules take effect. No Kafka version\n"
          "# is set: the operator uses its default.\n"
        + f"""---
apiVersion: {api(gen)}
kind: Kafka
metadata:
  name: {c}
{kraft_annotations(gen)}spec:
  kafka:
{LISTENERS}{config(1, 1)}{ENTITY}"""
        + pool(gen, c, "dual-role", 1, ["controller", "broker"]))

def cc_kafka(gen):
    c = "strimzi-demo-cc"
    return (header(gen)
        + f"# KRaft cluster {c}, with Cruise Control.\n"
        + "#\n# One controller and three brokers. The brokers take node IDs from 10\n"
          "# (`strimzi.io/next-node-ids`), so scaling their pool to 4 adds broker 13,\n"
          "# the one the add-brokers and remove-brokers rebalances name.\n"
        + f"""---
apiVersion: {api(gen)}
kind: Kafka
metadata:
  name: {c}
{kraft_annotations(gen)}spec:
  kafka:
{LISTENERS}{config(3, 2)}{ENTITY}  # Runs Cruise Control with its default goals.
  cruiseControl: {{}}
"""
        + pool(gen, c, "controllers", 1, ["controller"])
        + pool(gen, c, "brokers", 3, ["broker"], "[10-19]"))

def zk_kafka(cc):
    c = "strimzi-demo-zk-cc" if cc else "strimzi-demo-zk"
    brokers = 3 if cc else 1
    what = (f"ZooKeeper cluster {c} with Cruise Control: three brokers\n"
            "# (IDs 0 to 2) and one ZooKeeper node. Setting `spec.kafka.replicas` to 4 adds\n"
            "# broker 3, the one the add-brokers and remove-brokers rebalances name."
            if cc else f"ZooKeeper cluster {c}: one broker and one ZooKeeper node.")
    rf, isr = (3, 2) if cc else (1, 1)
    cc_yaml = "  # Runs Cruise Control with its default goals.\n  cruiseControl: {}\n" if cc else ""
    return ("# Strimzi 0.45 and earlier (API kafka.strimzi.io/v1beta2): later versions\n"
        "# have no ZooKeeper.\n"
        + f"# {what}\n"
        + "#\n# Like the KRaft samples, it uses authentication and simple authorization.\n"
        + f"""---
apiVersion: kafka.strimzi.io/v1beta2
kind: Kafka
metadata:
  name: {c}
spec:
  kafka:
    replicas: {brokers}
{LISTENERS}{config(rf, isr)}    storage:
      type: ephemeral
  zookeeper:
    replicas: 1
    storage:
      type: ephemeral
{ENTITY}{cc_yaml}""")

def write(path, text):
    path = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text if text.endswith("\n") else text + "\n")

for gen, d in ((1, "strimzi-1"), (0, "strimzi-0")):
    write(f"{d}/kraft/kafka.yaml", kraft_kafka(gen))
    write(f"{d}/kraft/topics.yaml", topics_small(gen, "strimzi-demo-kraft"))
    write(f"{d}/kraft/users.yaml", users(gen, "strimzi-demo-kraft"))
    write(f"{d}/cruise-control/kafka.yaml", cc_kafka(gen))
    write(f"{d}/cruise-control/topic.yaml", topic_cc(gen, "strimzi-demo-cc"))
    for name, text in rebalances(gen, "strimzi-demo-cc", 13, "a brokers pool of 4").items():
        write(f"{d}/cruise-control/rebalances/{name}", text)

write("strimzi-0/zookeeper/kafka.yaml", zk_kafka(False))
write("strimzi-0/zookeeper/topics.yaml", topics_small(0, "strimzi-demo-zk"))
write("strimzi-0/zookeeper/users.yaml", users(0, "strimzi-demo-zk"))
write("strimzi-0/zookeeper-cruise-control/kafka.yaml", zk_kafka(True))
write("strimzi-0/zookeeper-cruise-control/topic.yaml", topic_cc(0, "strimzi-demo-zk-cc"))
for name, text in rebalances(0, "strimzi-demo-zk-cc", 3, "`spec.kafka.replicas: 4`").items():
    write(f"strimzi-0/zookeeper-cruise-control/rebalances/{name}", text)
