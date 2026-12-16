import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KafkaClusterLink } from './KafkaClusterLink';

interface Query {
  cluster?: string;
  namespace?: string;
}

const state = vi.hoisted(() => ({
  allowedEverywhere: true,
  queries: [] as Array<{ cluster?: string; namespace?: string }>,
}));

vi.mock('../resources/kafka', () => ({
  Kafka: {
    useList: (query: Query) => {
      state.queries.push(query);
      const kafkas = [{ cluster: 'east', metadata: { name: 'main', namespace: 'prod' } }];
      if (query.namespace === undefined && !state.allowedEverywhere) {
        return [null, { status: 403 }];
      }
      return [
        kafkas.filter(k => !query.namespace || k.metadata.namespace === query.namespace),
        null,
      ];
    },
  },
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#kafka">{children}</a>,
}));

const client = { cluster: 'east', metadata: { name: 'etl', namespace: 'prod' } };

beforeEach(() => {
  state.allowedEverywhere = true;
  state.queries = [];
});

describe('KafkaClusterLink', () => {
  it('links to the Kafka cluster its bootstrap servers name', () => {
    render(<KafkaClusterLink client={client} servers="main-kafka-bootstrap:9092" />);
    expect(screen.getByRole('link', { name: 'main' })).toBeTruthy();
  });

  it('shows the fallback for a cluster that is not in view', () => {
    render(
      <KafkaClusterLink client={client} servers="kafka.example.com:9092" fallback="external" />
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('external')).toBeTruthy();
  });

  it("reads the client's namespace when the user may not list every one", () => {
    state.allowedEverywhere = false;
    render(<KafkaClusterLink client={client} servers="main-kafka-bootstrap:9092" />);

    expect(state.queries).toContainEqual({ cluster: 'east', namespace: 'prod' });
    expect(screen.getByRole('link', { name: 'main' })).toBeTruthy();
  });
});
