# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- MirrorMaker 2: a list and a page with the sources, the target, the topics
  and groups each mirror copies, and the state, tasks and errors of its
  connectors. Both shapes of the API work: `clusters` with aliases, and the
  `target` and `source` of `v1`
- Bridges: a list and a page with the replicas, bootstrap servers and URL,
  and the HTTP, producer and consumer settings
- Map: MirrorMaker 2 and Bridges, and lines from them and from Connect
  clusters to the Kafka clusters their bootstrap servers name
- Kafka cluster page: a Clients section with the Connect clusters, MirrorMaker
  2 and Bridges that use the cluster, and whether each reads from it, writes
  to it, or both: a MirrorMaker 2 by its sources and target, a Connect
  cluster by its source and sink connectors, a Bridge by its producer and
  consumer. A user who may not list them in every namespace sees those of
  the cluster's namespace
- Connect, MirrorMaker 2 and Bridges link to the Kafka clusters they use, in
  their lists and pages. MirrorMaker 2 shows the clusters it reads from and
  the one it writes to. The page of a Connect cluster lists its connectors
- Connectors: their type, source or sink, in the list and on their page,
  with the Kafka cluster their Connect cluster uses
- A resource that is not ready says why: its page shows the operator's message
  next to the status, and a list shows it when you hover the status. The list
  search finds it too
- Topics, users, node pools and rebalances link to their Kafka cluster, and
  connectors to their Connect cluster, in the lists and on the pages
- Connectors: pause, resume and start on the connector page, not only in the
  list
- Kafka cluster page: a button opens the topology
- Lists remember the columns you show or hide
- Examples: an HTTP Bridge in the `kraft` use case, and a `mirror-maker-2`
  use case that copies `strimzi-demo-kraft` to `strimzi-demo-cc`

### Fixed
- Connect clusters: with the `v1beta2` API and no replicas in the spec, the
  replicas showed 0. Strimzi's default is 3
- Resources that failed or were still being created showed the status
  Unknown instead of Not ready. Strimzi reports them with a `NotReady`
  condition, not `Ready: False`
- `examples/strimzi.sh uninstall` asks before it removes the operator and
  its CRDs, lists the Strimzi resources in other namespaces that go with
  them, and deletes only a namespace that `install` created
- `examples/strimzi.sh` stops when it can't read the operator version, for
  example from an image with a digest, instead of installing a second
  operator
- Action buttons could follow the permissions of another resource with the
  same name in a different namespace, as Headlamp caches its permission
  check by name. The plugin now checks each resource on its own
- Create Topic, Create User and Create Rebalance showed for users who may
  not create them. They now show only when the user may create one in the
  namespace of a Kafka cluster, and the form lists only those clusters. They
  do not show when the Kafka clusters cannot be read
- The Map waited 15 seconds, or forever before Headlamp 0.45, for a user
  who may not list a Strimzi kind. It now shows the rest at once
- The user form accepted quotas of 0, which Kafka refuses, so the user never
  became ready. Quotas now start at 1
- Paused topics, users, Connect clusters, connectors, MirrorMaker 2 and
  Bridges showed the status Unknown. They now show Paused, as Kafka clusters
  do, and so does the Kafka cluster in the topology
- The user form warns when the Kafka cluster's authorization does not take
  ACL rules from the User Operator: `custom` without `supportsAdminApi`, or
  `keycloak` without `delegateToKafkaAcls`
- The topic and user forms warn when the Topic or User Operator watches
  another namespace, where it never sees what the form creates
- Editing a topic the operator does not manage warns that the change never
  reaches Kafka, and the topic page says the topic is not managed
- A bootstrap Service of a listener linked to the wrong Kafka cluster when
  one cluster name is the start of another, such as `a` and `a-kafka-b`
- A cleared goal list no longer leaves the hard goal check in a new rebalance
- Lists cut off long states, such as "Not ready" and "Proposal ready", and the
  number of failed tasks. The state columns are now as wide as their text
- The topology offered to edit the Kafka cluster and its node pools to users
  who may not update them. It now does only to those who may, and works with
  the keyboard too
- Error messages closed after four seconds. They now stay until you close them
- Delete dialogs had the focus on Delete, so Enter deleted at once. The focus
  is now on Cancel
- States were hard to read in the dark theme, and blue ones in the light theme
- `deploy/headlamp-minimal.yaml` lets Headlamp only get Secrets by name, not
  list them: listing would expose the content of every Secret

### Changed
- Lists show the status next to the name. In a narrow window Headlamp hides
  the columns on the right first, and the status was one of them
- The connector list hides the desired state and the maximum number of tasks
  at first, so it fits a laptop screen. The column menu of the table shows
  them. The class shows without its package; hover it for the full name
- A Connect cluster or MirrorMaker 2 with no version in its spec shows
  "Operator default" instead of "N/A"
- Tested with Headlamp 0.47. The plugin needed no change, and still asks for
  Headlamp 0.30 or later
- `deploy/` runs Headlamp 0.47.0
- The README and the Artifact Hub page link the new demo video, which
  shows the 0.7.0 features

## [0.7.0] - 2026-12-11

### Added
- Kafka rebalances with Cruise Control. A list and a page show the state,
  the proposal and the progress of a running rebalance. Create one in
  `full`, `add-brokers` or `remove-brokers` mode, then approve, refresh or
  stop it
- Rolling restart of a node pool or of a single pod. The plugin sets the
  annotation the operator reads, and the operator restarts the pods one at a
  time
- Pause and resume reconciliation of a Kafka cluster. A paused cluster shows
  the status Paused, and scaling or restarting it warns that the change
  waits until it resumes
- The topic and user forms warn when the resource would never become ready:
  the Kafka cluster runs no Topic or User Operator, or has no authorization
  for ACL rules
- Kafka examples for every use case in `examples/`: Strimzi 1.0 and later
  and 0.x, with and without Cruise Control, and ZooKeeper for 0.45 and
  earlier. `examples/strimzi.sh` installs the operator at a chosen version
  and deploys a use case

### Fixed
- Map: a dialog open in the side panel of a node closed at each update of
  the list. A render error in the panel now stays in the panel
- Map: with several clusters in view, a topic, user, node pool or connector
  could be linked to a Kafka or Connect cluster of the same name on another
  cluster
- Kafka Clusters: the Replicas column showed no count before the node pools
  had loaded, or to a user who may list them only in some namespaces
- Lists: the buttons of a row followed the object as it was first shown, so
  Edit could open a form with old values
- Lists: the Actions column is as wide as its buttons. In Kafka Users, View
  Secret no longer wraps and Delete is no longer cut off
- Icons work without internet access. The plugin bundles them, where
  Headlamp would fetch them from the Iconify API
- Topology: the ZooKeeper pods of a cluster with node pools are shown, and
  the status chip of a pod is no longer cut off. Its styles no longer change
  Headlamp's own map
- User page: ACL rules in the `v1beta2` form, with a single `operation`,
  showed no operation. The controller mutation rate quota is shown
- Deleting a topic the operator does not manage now says that the topic
  stays in Kafka
- Names such as `a..b` passed the form check and failed on the API server
- Dialogs no longer show, for one frame, the state of their previous opening
- `deploy/headlamp-minimal.yaml` did not grant access to node pools, Connect
  clusters, connectors, pod sets, pods and events, so half of the plugin
  showed permission errors. It also covers the new restart and rebalance
  actions
- The local testing guide pointed the Headlamp server at `dist`, which it
  cannot load. It now uses the unpacked release archive

### Changed
- `examples/` replaces `test-files/` and the demo script. The old samples
  had a user that never became ready, a Kafka version Strimzi no longer
  supports, and a script that failed on Strimzi 1.0
- `deploy/` runs Headlamp 0.46.0
- Notifications use MUI's Snackbar and Alert, like the rest of Headlamp
- Shorter README, with a section on what the plugin changes in your
  resources. Development guides moved to `CONTRIBUTING.md` and
  `docs/STORYBOOK.md`
- The topology code is split into layout, drawing and data, with tests and
  a Storybook story
- Development tools: Vitest 5, Prettier 3.10.2, React Hooks lint rules 7 and
  CI actions on Node.js 24. `@xyflow/react` stays on 12, the version Headlamp
  itself uses
- Project checks: the linter fails on any warning, pull requests need a
  `type/topic` branch and commits by their author, and a monthly workflow
  updates the dependencies

### Security
- Connectors: `sasl.jaas.config`, `ssl.keystore.key` and passwords inside
  values, such as `mongodb://user:password@host`, were shown in clear text.
  They are now masked; a value that only references a Secret, such as
  `${secrets:ns/db:password}`, is shown
- View Secret keeps the Secret only while the dialog is open. Before, it
  stayed in Headlamp's cache, and was watched, after the dialog closed
- View Secret checks the permission on the user's own cluster. With several
  clusters in view, it used the first one
- Build tools only: the critical Vitest and Tinypool advisories are fixed,
  and `tar` 8 and `webpack-dev-middleware` 7.4.6 replace versions with
  high-severity flaws. No high or critical advisory is left; the published
  plugin has none

## [0.6.0] - 2026-12-01

### Added
- Restart a connector or one of its tasks, from the list and from the
  connector page
- The error of a failed connector or task, shown on request, and the number
  of failed tasks and automatic restarts
- Node pools as a resource of their own: a list, a page with roles, storage,
  node IDs, resources and pods, and a place on the resource map
- Scale a node pool, with a warning before scaling down
- Edit a user: authorization, ACL rules and quotas. Only the changed fields
  are sent, and an untouched ACL rule is sent back exactly as stored
- Deny ACL rules and quotas when creating a user
- Node pool names on the Kafka cluster page link to the node pool

### Fixed
- A page opened from the resource map with several clusters in view could
  load the resource of another cluster. It now reads the cluster of the node

### Changed
- Storage of a node pool shows every volume of a `jbod` storage
- The description on Artifact Hub is taken from the README at each release,
  so it no longer stays at an older version's text

### Security
- Development dependencies refreshed: `cross-spawn` and the
  `typescript-eslint` packages. Advisories in the build tools drop from 36 to
  30. None of them is in the shipped plugin; the rest need a newer Headlamp
  SDK

## [0.5.3] - 2026-11-29

### Fixed
- Actions went to the wrong cluster with several clusters in view. Delete,
  edit, pause and "View Secret" always used the first selected cluster, so
  they could hit a resource with the same name on another cluster. Every
  action now goes through the resource and reaches its own cluster
- "Strimzi not detected" could show on a cluster that has Strimzi. The check
  ran once per page and was reused after switching cluster; it now runs per
  cluster
- Kafka clusters with node pools showed "N/A" replicas. The count now comes
  from the node pools, and the version falls back to the one the operator
  reports
- Saving a topic no longer writes values the user did not set. A topic
  without partitions or replicas got 3 and 3 on save; an edit now sends only
  the changed fields
- Retention, compression and min in-sync replicas can be cleared again
- A topic or user can no longer be created without a Kafka cluster
- "View Secret" reads the Secret the operator names in the status, so it
  works with a User Operator secret prefix. It no longer appears for users
  without a Secret
- The topology needs access to the Kafka cluster's namespace only, and says
  so when a list is forbidden instead of showing an empty graph
- An error on one page no longer stays on screen after moving to another
- Local testing guide: copy the project's `package.json`, and turn on "Load
  development plugins" on recent Headlamp desktop versions. Without them
  Headlamp does not load the plugin

### Security
- The credentials of a user are read from the cluster only after the warning
  is confirmed, not before it is shown

### Added
- Kafka cluster page: node pools and listener addresses
- Topic page: Kafka cluster, topic name in Kafka, and configuration
- User page: username, Secret name, ACL rules and quotas
- A cluster column on every list when several clusters are in view
- ACL rules for transactional IDs, and a pick list for the operations
- Form validation: resource names, whole numbers, and required fields, with
  the reason shown next to the field
- `npm publish` guard: `prepublishOnly` checks for Node 22 or 24, builds, and
  refuses to publish without `dist/main.js`. 0.5.0 reached npm without the
  plugin because it was published on Node 26, where the build fails
- `.nvmrc` pinning Node 24, and `publishConfig.access` so a plain
  `npm publish` works
- README: downloads chart. The badges workflow records the total once a
  day, as GitHub keeps no history
- Component tests for the forms and for every action, and a weekly audit of
  the shipped dependencies

### Changed
- Headlamp 0.30 or later is required. Earlier versions lack the map and
  kind icon APIs the plugin registers; the metadata said 0.22
- Topic and user dialogs, the credentials view, the topology and the JSON
  editor use standard dialogs: Esc closes them, focus stays inside, and every
  field has a label
- Edit, delete and other actions show only when the user may run them
- New topics leave partitions and replicas empty, which means the broker
  default, instead of 3 and 3
- The topology follows the cluster live instead of loading once
- The JSON editor in the topology covers the Kafka cluster and node pools.
  Pod sets are read-only: the operator owns them
- Pull request checks add the type check, a formatting check and Node 22.
  The release also runs the linter and the type check, and refuses a tag
  that is not on `main`
- GitHub Actions are pinned to commit hashes
- The GitHub release notes list the changes of the version, taken from this
  file, instead of only linking to it

- Supported Node versions move from 20 and 22 to 22 and 24. Node 20 reached
  end of life in April 2026; 24 is the current LTS and passes lint, type
  check, tests, build, package and Storybook. Node 26 still cannot run the
  Headlamp SDK's build tools. CI tests on 22 and 24 and builds on 24
- README: add an npm version badge and rename the npm downloads badge to
  "npm pulls". It counts registry mirrors and scanners, not users; Headlamp
  installs from GitHub releases

## [0.5.2] - 2026-11-14

### Security
- Development dependencies refreshed with `npm audit fix`, and `vitest` with its
  coverage plugin pinned to `^3.2.6` through `overrides`. Advisories drop from
  42 to 36, critical from 5 to 2. The two left need vitest 4, which the
  Headlamp SDK does not support yet; both affect the local test runner only.
  The shipped bundle had and has no advisories

### Changed
- `@xyflow/react` 12.11.6 to 12.12.1 and Prettier 3.9.8 to 3.10.1. The bundled
  licence notices are regenerated for the new d3 versions xyflow brings

### Fixed
- npm download badge rendered empty. Shields.io moved the total-downloads
  badge to an 18-month count and redirects the old path, which GitHub's image
  proxy does not follow
- The release workflow reported a failure after merging the Artifact Hub
  metadata pull request, and left its branch behind

### Added
- Artifact Hub change list generated from this CHANGELOG at release time.
  Each release previously inherited the previous release's list
- README badges for CI status, latest release, license, and Headlamp and
  Strimzi API compatibility. The two compatibility badges are computed from
  the code on every push to `main`, so they cannot drift from it

## [0.5.1] - 2026-11-02

No code changes. This release exists to make Artifact Hub re-read the package
metadata.

### Fixed
- The plugin catalog installed 0.3.9 while showing 0.5.0. Artifact Hub indexed
  `artifacthub-pkg.yml` during a window where `version` already said 0.5.0 but
  `archive-url` still pointed at the 0.3.9 archive, and it never re-read the
  file because the version string had not changed since. A new version forces
  a fresh record.

### Changed
- Artifact Hub metadata moves to one directory per release,
  `<version>/artifacthub-pkg.yml`, written by the release workflow after the
  build and never rewritten afterwards. The previous single file was edited in
  place on every release, which is what let a half-updated version reach
  `main`. Artifact Hub also regains the version history this way.

### Added
- Download counter badges in the README, for the release archives and npm
- PR check rejecting Artifact Hub metadata whose version, directory and
  archive URL disagree
- Daily job comparing what Artifact Hub serves against the latest release,
  opening an issue when they differ

## [0.5.0] - 2026-09-20

### Added
- Kafka Connect: list and detail views for `KafkaConnect` clusters, including
  the connector plugins discovered by the operator and the Connect REST URL
- Kafka Connectors: list and detail views for `KafkaConnector`, with pause,
  resume and start applied as a JSON merge-patch on `spec.state` so the action
  is safe on GitOps-managed resources; credential-like config keys are masked
  behind an explicit reveal step
- Detail pages for Kafka, KafkaTopic, KafkaUser, KafkaConnect and KafkaConnector
- Resource Map integration, with edges from topics, users and connectors to the
  Kafka cluster named in their `strimzi.io/cluster` label
- Kind icons for all five Strimzi resource types
- Support for Strimzi 1.x: the resource classes declare both `v1` and `v1beta2`,
  and a runtime probe of `/apis` picks the version the cluster actually serves
- A friendly empty state when the Strimzi CRDs are not installed, and an error
  boundary so a plugin error can never take down Headlamp's root React tree
- Storybook with MSW mocks, and sample manifests under `test-files/`
- `react-hooks` lint rules, enabled as errors
- `THIRD-PARTY-LICENSES.md`, generated by `npm run licenses` and shipped inside
  every release archive, covering the dependencies bundled into `dist/main.js`

### Changed
- Lists are built on Headlamp's `ResourceListView` and the resources on
  `KubeObject` classes, which cut the list components by about two thirds
- The `Ready` condition renders through one shared `ReadyChip` everywhere,
  and the status columns sort and search on the label they display
- headlamp-plugin 0.13.0 to 0.14.0
- Dependencies refreshed: `@xyflow/react` to 12.11.6, `typescript-eslint` to 8,
  `eslint-plugin-react-hooks` to 5, plus Prettier, React and Node type updates
- CI now tests on Node 20 and 22, and builds on Node 22; Node 18 is end of life
- Documentation rewritten and shortened. Local testing and release steps moved
  out of the README into `docs/LOCAL-TESTING.md` and `docs/RELEASING.md`
- Copyright year updated to 2025-2026

### Fixed
- Crash on the Kafka Topics and Users pages when the Kafka cluster list was
  still loading
- Crash on the Kafka Clusters and Kafka Connectors pages on a cluster without
  Strimzi installed, caused by hooks called after an early return
- Topology edit buttons pointing at `v1beta2` URLs on Strimzi 1.x clusters
- A `Ready` condition reported as `Unknown` shown as "Not Ready" on the Topics
  and Users lists
- Toast leaking its fade-out timer when unmounted mid-animation
- Wasted re-renders on the Topics and Users lists from an unmemoised fallback

### Fixed (tooling)
- `npm run format` failed because the `prettier` key in `package.json` pointed
  at a package that is not installed. That key and the equally dead
  `eslintConfig` key are gone; `.prettierrc.json` and `.eslintrc.json` are now
  the only configuration, and the source is formatted to match

### Removed
- The `SearchFilter` component, superseded by `ResourceListView`'s own search
- The `main` field from `package.json`, which Headlamp does not use

## [0.3.9] - 2026-03-07

### Added
- Edit buttons on topology nodes (Kafka, KafkaNodePool, StrimziPodSet)
- Monaco editor for viewing/editing resources as JSON
- Support for all topology modes: KRaft with NodePools, KRaft legacy, ZooKeeper

### Fixed
- Topology going blank after closing editor (event bubbling fix)
- Memory leak on setTimeout cleanup
- Unsafe non-null assertion in node pool lookup

## [0.3.8] - 2026-02-24

### Changed
- Automated Artifact Hub metadata update on release (version, date, archive URL, checksum)

## [0.3.7] - 2026-02-16

### Added
- Artifact Hub badge in README
- Demo video in README

### Changed
- Cleaned up repository documentation

## [0.3.1 - 0.3.6] - 2026-02-16

### Fixed
- Release workflow fixes (package name, npm publish configuration)

## [0.3.0] - 2025-01-30

### Added
- Namespace filter dropdown on all resource lists
- Cluster selection dropdown in Create Topic and Create User dialogs
- Minimal RBAC deployment configuration for production environments

### Changed
- Improved sidebar icon (streamline-ultimate:share)
- Updated deployment documentation

## [0.2.8] - 2025-01-28

### Fixed
- Namespace filter functionality across all components

## [0.2.7] - 2025-01-28

### Changed
- Replaced HTML buttons with Material-UI Button components for consistency

## [0.2.6] - 2025-01-28

### Changed
- Updated headlamp-plugin SDK to stable 0.13.0
- Fixed cluster link styling

## [0.2.5] - 2025-01-28

### Fixed
- ReactFlow attribution badge now theme-aware

## [0.2.4] - 2025-01-28

### Fixed
- Icon colors and badge text contrast in dark mode
- Replaced hardcoded colors with theme-aware palette

## [0.2.3] - 2025-01-28

### Fixed
- Kafka Replicas column display in cluster list
- Toast notifications now consistent across all components

## [0.2.2] - 2025-01-28

### Fixed
- Topology visualization in light mode
- Grid dots visibility in light mode
- Pod blocks visibility in light mode

## [0.2.1] - 2025-01-28

### Added
- Progressive background opacity for nested topology blocks
- Replica counts and ready status in topology view

### Fixed
- KafkaNodePool positioning for consistent layout
- ESLint warnings (removed unused variables)

## [0.2.0] - 2025-01-27

### Added
- Headlamp theme system integration with Kafka topology visualization
- Dynamic pod sizing in topology visualization
- Namespace wrapper in topology view
- Custom ReactFlow controls

### Fixed
- Topology centered at 1:1 scale without auto-zoom
- Improved ReactFlow controls and attribution visibility
- Removed MiniMap (incompatible with group nodes)

### Changed
- Refactored topology view to use modal instead of dedicated page
- Updated topology labels to show type and name on two lines

## [0.1.0] - 2025-01-27

Initial release.

### Features
- Kafka cluster visualization (KRaft/ZooKeeper detection)
- KafkaTopic CRUD operations
- KafkaUser management (SCRAM-SHA-512, TLS, ACLs)
- Search and filtering
- Secure credential display with warnings
- Topology visualization
