/**
 * Test doubles for the Headlamp SDK. The SDK only works inside Headlamp, so
 * component tests replace the parts they touch with these.
 */
import React from 'react';
import { vi } from 'vitest';

export interface FakeJson {
  kind?: string;
  metadata: {
    name: string;
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
    resourceVersion?: string;
  };
  spec?: Record<string, unknown>;
  status?: Record<string, unknown>;
}

/** Stands in for a KubeObject: knows its cluster and records what is done to it. */
export class FakeResource {
  delete = vi.fn().mockResolvedValue({});
  patch = vi.fn().mockResolvedValue({});
  update = vi.fn().mockResolvedValue({});

  constructor(
    public jsonData: FakeJson,
    public cluster: string,
    extra: Record<string, unknown> = {}
  ) {
    Object.assign(this, extra);
  }

  get metadata() {
    return this.jsonData.metadata;
  }

  get kind() {
    return this.jsonData.kind ?? '';
  }

  get spec() {
    return this.jsonData.spec;
  }
}

type Column = string | { id: string; render?: (item: unknown) => React.ReactNode };

interface ListViewProps {
  title: string;
  columns: Column[];
  headerProps?: { titleSideActions?: React.ReactNode[] };
}

/**
 * Builds a stand-in for ResourceListView that renders the given items, one
 * labelled row each, with whatever the columns render.
 */
export function fakeListView(getItems: () => FakeResource[]) {
  return function FakeListView({ title, columns, headerProps }: ListViewProps) {
    return (
      <div>
        <h1>{title}</h1>
        {headerProps?.titleSideActions}
        {getItems().map(item => (
          <div
            key={`${item.cluster}/${item.metadata.name}`}
            role="row"
            aria-label={`${item.metadata.name} on ${item.cluster}`}
          >
            {columns.map(column =>
              typeof column !== 'string' && column.render ? (
                <span key={column.id}>{column.render(item)}</span>
              ) : null
            )}
          </div>
        ))}
      </div>
    );
  };
}

interface SimpleTableProps<T> {
  columns: Array<{ label: string; getter: (row: T) => React.ReactNode }>;
  data: T[] | null;
  emptyMessage?: string;
}

/** Stand-in for SimpleTable: one row per item, one cell per column. */
export function FakeSimpleTable<T>({ columns, data, emptyMessage }: SimpleTableProps<T>) {
  if (!data || data.length === 0) return <div>{emptyMessage}</div>;
  return (
    <table>
      <tbody>
        {data.map((row, index) => (
          <tr key={index}>
            {columns.map(column => (
              <td key={column.label}>{column.getter(row)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Stand-in for SectionBox: a titled block. */
export function FakeSectionBox({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/**
 * Stand-in for useCreatableTargets. The user may create next to every Kafka
 * cluster whose Kubernetes cluster is not in `denied`.
 */
export function creatableExcept(denied: string[]) {
  return function useCreatableTargets<T extends { cluster?: string }>(
    _resourceClass: unknown,
    clusters: T[] | null
  ) {
    if (clusters === null) return { targets: [] as T[], canCreate: false };
    const targets = clusters.filter(c => !denied.includes(c.cluster ?? ''));
    return { targets, canCreate: clusters.length === 0 || targets.length > 0 };
  };
}

interface FakeLinkProps {
  routeName?: string;
  params?: { name?: string; namespace?: string };
  activeCluster?: string;
  children?: React.ReactNode;
}

/** Stand-in for Link. The address says where a link by route name goes. */
export function FakeLink({ routeName, params, activeCluster, children }: FakeLinkProps) {
  const target = routeName && [activeCluster, routeName, params?.namespace, params?.name].join('/');
  return <a href={target ?? '#object'}>{children}</a>;
}

/** Stand-in for Authorized that always shows its children. */
export function AlwaysVisible({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}
