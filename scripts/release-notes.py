"""Writes the GitHub release notes for a version.

The notes are the version's CHANGELOG.md section, followed by how to install
and the checksum of the archive. GitHub shows every line break in a release
body, so wrapped bullets are joined into one line each.

Usage: python3 scripts/release-notes.py <version> <sha256> [<output-file>]
Without an output file the notes go to standard output.
"""
import re
import sys

REPO_URL = 'https://github.com/cesaroangelo/strimzi-headlamp'


def section(version):
    with open('CHANGELOG.md') as f:
        text = f.read()
    m = re.search(rf'^## \[{re.escape(version)}\][^\n]*\n(.*?)(?=^## \[|\Z)', text, re.M | re.S)
    if not m:
        sys.exit(f'CHANGELOG.md has no section for {version}')
    return m.group(1)


def unwrap(text):
    """Joins the continuation lines of each bullet to the bullet."""
    out = []
    for line in text.strip().splitlines():
        if line.startswith('  ') and line.strip() and out and out[-1].startswith('- '):
            out[-1] += ' ' + line.strip()
        else:
            out.append(line.rstrip())
    return '\n'.join(out)


def notes(version, checksum):
    changes = unwrap(section(version))
    if not re.search(r'^- ', changes, re.M):
        sys.exit(f'CHANGELOG.md section for {version} has no entries')
    return '\n'.join([
        "## What's changed",
        '',
        changes,
        '',
        '## Install',
        '',
        'Install or update from the Headlamp plugin catalog. To install by hand, '
        'download the archive below and extract it into the Headlamp plugins '
        f'directory; the [README]({REPO_URL}#install) has the steps.',
        '',
        f'SHA-256 of the archive: `{checksum}`',
        '',
    ])


def main():
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    text = notes(sys.argv[1], sys.argv[2])
    if len(sys.argv) == 4:
        with open(sys.argv[3], 'w') as f:
            f.write(text)
        print(f'{sys.argv[3]}: release notes for {sys.argv[1]}')
    else:
        sys.stdout.write(text)


if __name__ == '__main__':
    main()
