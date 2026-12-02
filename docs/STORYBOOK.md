# Storybook

Storybook shows the plugin's components with mock data. It needs no cluster
and no Headlamp, so it is the quick way to look at a dialog or a list while
you change it.

```bash
npm install
npm run storybook
```

It opens on http://localhost:6007. The toolbar switches between Headlamp's
light and dark themes.

## What is in it

A story lives next to its component, as `<Component>.stories.tsx`. The mock
resources are in `src/storybookMocks/`.

- **Dialogs and small components** are the real ones: the topic, user and
  rebalance forms, the credentials view, the toast.
- **The topology** is the real graph, drawn from mock resources for a cluster
  with node pools, a single node and a ZooKeeper cluster.
- **Lists and detail pages** are simplified copies. The real pages read live
  resources through Headlamp, which Storybook does not have.
- **The JSON editor** has a note in place of a preview. Try it in Headlamp:
  see [Local testing](LOCAL-TESTING.md).

## Adding a story

Give a component its data through props and it can have a real story: build
the props from `src/storybookMocks/` and render the component. A component
that reads from the cluster itself needs a copy that takes the data as props.
