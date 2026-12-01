"""Fills the `readme` of an Artifact Hub metadata file from README.md.

The release workflow copies the previous release's artifacthub-pkg.yml, so
without this the package page would keep describing an older version. The
page gets a short readme: the title, the introduction, and the Features and
Requirements sections, with a link to the full README for the rest.

Usage: python3 scripts/readme-to-artifacthub.py <artifacthub-pkg.yml>
"""
import re
import sys

import yaml

README_URL = 'https://github.com/cesaroangelo/strimzi-headlamp#readme'
SECTIONS = ['Features', 'Requirements']


def short_readme():
    with open('README.md') as f:
        text = f.read()
    head, *rest = re.split(r'^## ', text, flags=re.M)
    sections = {part.split('\n', 1)[0].strip(): part for part in rest}

    # Keep the introduction, drop the status badges. The demo image stays.
    intro = [line for line in head.splitlines() if not re.match(r'\[!\[(?!Demo\])', line)]
    out = ['\n'.join(intro).strip()]
    for name in SECTIONS:
        if name not in sections:
            sys.exit(f'README.md has no "{name}" section')
        out.append('## ' + sections[name].strip())
    out.append(
        '## Documentation\n\n'
        'Install steps, supported resources and guides are in the\n'
        f'[project README]({README_URL}).'
    )
    return re.sub(r'\n{3,}', '\n\n', '\n\n'.join(out)) + '\n'


def render(readme):
    lines = ['readme: |']
    lines += ['  ' + line if line else '' for line in readme.splitlines()]
    return '\n'.join(lines) + '\n'


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    path = sys.argv[1]
    readme = short_readme()
    with open(path) as f:
        text = f.read()
    # The block runs until the next top-level key.
    pattern = r'^readme: \|\n(?:[ \t]+.*\n|\n)*'
    if not re.search(pattern, text, re.M):
        sys.exit(f'{path} has no readme block')
    text = re.sub(pattern, lambda _: render(readme), text, count=1, flags=re.M)
    with open(path, 'w') as f:
        f.write(text)

    with open(path) as f:
        written = yaml.safe_load(f)['readme']
    if written.strip() != readme.strip():
        sys.exit(f'{path}: the readme did not survive the round trip')
    print(f'{path}: readme from README.md, {len(readme.splitlines())} lines')


if __name__ == '__main__':
    main()
