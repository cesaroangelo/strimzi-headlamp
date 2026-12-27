"""Validates the Kafka examples against the CRDs of real Strimzi releases.

Checks what the API server checks: that each resource's API version is
served, and that its fields exist, have the right type and allowed values,
and include the required ones.

Usage: python3 scripts/validate-examples.py
Downloads the install file of each release below from GitHub.
"""
import glob
import os
import sys
import urllib.request

import yaml

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'examples')

# Release, and the examples it must accept.
RELEASES = [
    ('1.3.0', ['strimzi-1/**/*.yaml']),
    ('0.51.0', ['strimzi-0/kraft/**/*.yaml', 'strimzi-0/cruise-control/**/*.yaml',
                'strimzi-0/mirror-maker-2/**/*.yaml']),
    ('0.45.1', ['strimzi-0/**/*.yaml']),
]


def load_crds(version):
    url = ('https://github.com/strimzi/strimzi-kafka-operator/releases/download/'
           f'{version}/strimzi-cluster-operator-{version}.yaml')
    with urllib.request.urlopen(url, timeout=60) as response:
        docs = yaml.safe_load_all(response.read())
    crds = {}
    for d in docs:
        if d and d['kind'] == 'CustomResourceDefinition':
            for v in d['spec']['versions']:
                if v.get('served'):
                    key = (d['spec']['group'] + '/' + v['name'], d['spec']['names']['kind'])
                    crds[key] = v['schema']['openAPIV3Schema']
    return crds


PY_TYPES = {'string': str, 'boolean': bool, 'object': dict, 'array': list}


def type_error(value, schema):
    """Why the value does not have the schema's type, or None."""
    if schema.get('x-kubernetes-int-or-string'):
        ok = isinstance(value, (int, str)) and not isinstance(value, bool)
        return None if ok else 'int or string expected'
    expected = schema.get('type')
    if expected == 'integer':
        ok = isinstance(value, int) and not isinstance(value, bool)
    elif expected == 'number':
        ok = isinstance(value, (int, float)) and not isinstance(value, bool)
    elif expected in PY_TYPES:
        ok = isinstance(value, PY_TYPES[expected])
    else:
        ok = True
    return None if ok else f'{expected} expected, got {value!r}'


def check(value, schema, path, errors):
    """Appends to errors what the API server would reject in value."""
    problem = type_error(value, schema)
    if problem:
        errors.append(f'{path}: {problem}')
        return
    if 'enum' in schema and value not in schema['enum']:
        errors.append(f'{path}: {value!r} is not one of {schema["enum"]}')
    if isinstance(value, dict):
        props = schema.get('properties')
        extra = schema.get('additionalProperties')
        free = schema.get('x-kubernetes-preserve-unknown-fields') or extra is True
        for name in schema.get('required', []):
            if name not in value:
                errors.append(f'{path}: {name} is required')
        for name, item in value.items():
            if props is not None and name in props:
                check(item, props[name], f'{path}.{name}', errors)
            elif isinstance(extra, dict):
                check(item, extra, f'{path}.{name}', errors)
            elif props is not None and not free:
                errors.append(f'{path}: unknown field {name}')
    if isinstance(value, list) and 'items' in schema:
        for i, item in enumerate(value):
            check(item, schema['items'], f'{path}[{i}]', errors)


def validate(crds, path):
    """Problems found in one file, as printable lines."""
    problems = []
    with open(path) as f:
        docs = list(yaml.safe_load_all(f))
    for doc in docs:
        if not doc:
            continue
        key = (doc['apiVersion'], doc['kind'])
        if key not in crds:
            problems.append(f'{doc["kind"]} {doc["metadata"]["name"]}: {key[0]} is not served')
            continue
        schema = crds[key]
        # metadata follows the Kubernetes schema, not the CRD's.
        schema = {**schema, 'properties': {k: v for k, v in schema['properties'].items() if k != 'metadata'}}
        errors = []
        check({k: v for k, v in doc.items() if k != 'metadata'}, schema, doc['kind'], errors)
        problems += [f'{doc["metadata"]["name"]}: {e}' for e in errors]
    return problems


def main():
    failed = False
    for version, patterns in RELEASES:
        crds = load_crds(version)
        files = sorted({f for p in patterns for f in glob.glob(os.path.join(ROOT, p), recursive=True)})
        for path in files:
            for problem in validate(crds, path):
                print(f'Strimzi {version}: {os.path.relpath(path, ROOT)}: {problem}')
                failed = True
        print(f'Strimzi {version}: {len(files)} files checked')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
