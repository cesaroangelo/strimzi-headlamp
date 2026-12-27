import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { FakeResource } from '../testing/fakes';
import { createResource } from '../utils/strimziApi';
import { KafkaUserList } from './KafkaUserList';

const state = vi.hoisted(() => ({
  /** Kubernetes clusters where the user may not create. */
  denied: [] as string[],
  kafkasError: null as { status: number } | null,
  users: [] as unknown[],
  kafkas: [] as unknown[],
  /** ApiProxy.clusterRequest: the only way the credentials dialog reads a Secret. */
  request: null as unknown as Mock<(...args: unknown[]) => Promise<unknown>>,
  /** What each permission check was asked. */
  checks: [] as Array<{ item: unknown; authVerb: string }>,
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Link: fakes.FakeLink,
    ResourceListView: fakes.fakeListView(() => state.users as FakeResource[]),
    SectionBox: ({ title }: { title: string }) => <div>{title}</div>,
  };
});

vi.mock('./Authorized', async () => {
  const fakes = await vi.importActual<typeof import('../testing/fakes')>('../testing/fakes');
  return {
    Authorized: (props: { item: unknown; authVerb: string; children?: React.ReactNode }) => {
      state.checks.push({ item: props.item, authVerb: props.authVerb });
      return fakes.AlwaysVisible(props);
    },
    useCreatableTargets: (resourceClass: unknown, clusters: Array<{ cluster?: string }> | null) =>
      fakes.creatableExcept(state.denied)(resourceClass, clusters),
  };
});

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  ApiProxy: { clusterRequest: (...args: unknown[]) => state.request(...args) },
  K8s: {
    ResourceClasses: {
      Secret: class {
        constructor(
          public jsonData: unknown,
          public cluster?: string
        ) {}
      },
    },
  },
}));

vi.mock('../resources', () => ({
  Kafka: { useList: () => ({ items: state.kafkas, error: state.kafkasError }) },
  KafkaUser: { apiName: 'kafkausers', apiVersion: ['kafka.strimzi.io/v1'] },
}));

vi.mock('../resources/kafka', () => ({ Kafka: { detailsRoute: 'Kafka Cluster' } }));

vi.mock('../hooks/useStrimziInstalled', () => ({
  useStrimziInstalled: () => ({ ready: true, installed: true }),
}));

vi.mock('../utils/strimziApi', () => ({ createResource: vi.fn().mockResolvedValue({}) }));

function user(name: string, cluster: string, authenticationType: string, secretName = name) {
  return new FakeResource({ kind: 'KafkaUser', metadata: { name, namespace: 'prod' } }, cluster, {
    kafkaClusterName: 'main',
    authenticationType,
    authorizationType: 'simple',
    hasCredentialsSecret: ['tls', 'scram-sha-512'].includes(authenticationType),
    secretName,
  });
}

const password = (text: string) => ({ data: { password: btoa(text) } });
const SECRET_PATH = '/api/v1/namespaces/prod/secrets/kafka-user-alice';

beforeEach(() => {
  state.denied = [];
  state.kafkasError = null;
  vi.clearAllMocks();
  // Pending until a test says otherwise: the dialog shows a spinner.
  state.request = vi.fn(() => new Promise<unknown>(() => undefined));
  state.checks = [];
  state.kafkas = [new FakeResource({ metadata: { name: 'main', namespace: 'prod' } }, 'east')];
});

const row = (name: string, cluster: string) =>
  screen.getByRole('row', { name: `${name} on ${cluster}` });

describe('KafkaUserList', () => {
  it('deletes the user on the cluster of the row', async () => {
    const east = user('alice', 'east', 'tls');
    const west = user('alice', 'west', 'tls');
    state.users = [east, west];
    render(<KafkaUserList />);

    fireEvent.click(within(row('alice', 'west')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete user' })).getByRole('button', {
        name: 'Delete',
      })
    );

    await waitFor(() => expect(west.delete).toHaveBeenCalledTimes(1));
    expect(east.delete).not.toHaveBeenCalled();
  });

  it('checks the permission to read the Secret on the cluster of the row', () => {
    state.users = [user('alice', 'west', 'scram-sha-512', 'kafka-user-alice')];
    render(<KafkaUserList />);

    const secretChecks = state.checks.filter(
      check => (check.item as { jsonData?: { kind?: string } }).jsonData?.kind === 'Secret'
    );
    expect(secretChecks.length).toBeGreaterThan(0);
    for (const check of secretChecks) {
      expect(check).toMatchObject({
        authVerb: 'get',
        item: {
          cluster: 'west',
          jsonData: { metadata: { name: 'kafka-user-alice', namespace: 'prod' } },
        },
      });
    }
  });

  it('does not read the Secret until the user confirms', () => {
    state.users = [user('alice', 'west', 'scram-sha-512')];
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));

    expect(screen.getByRole('dialog', { name: 'Credentials of alice' })).toBeTruthy();
    expect(state.request).not.toHaveBeenCalled();
  });

  it('reads the Secret the operator names, on the cluster of the row', async () => {
    state.users = [user('alice', 'west', 'scram-sha-512', 'kafka-user-alice')];
    state.request.mockResolvedValue(password('s3cret'));
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show credentials' }));

    expect(state.request).toHaveBeenCalledWith(SECRET_PATH, { cluster: 'west' });
    expect(((await screen.findByLabelText('Password')) as HTMLTextAreaElement).value).toBe(
      's3cret'
    );
  });

  it('shows a readable error when the Secret cannot be read', async () => {
    state.users = [user('alice', 'west', 'scram-sha-512')];
    state.request.mockRejectedValue({ status: 403, message: 'secrets is forbidden' });
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show credentials' }));

    expect(await screen.findByText('Could not read the Secret: secrets is forbidden')).toBeTruthy();
  });

  it('asks for confirmation again each time the dialog opens', async () => {
    state.users = [user('alice', 'west', 'scram-sha-512')];
    state.request.mockResolvedValue(password('s3cret'));
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show credentials' }));
    await screen.findByLabelText('Password');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    // The dialog fades out; until it is gone the page behind it is hidden.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    state.request.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));

    expect(screen.getByRole('button', { name: 'Show credentials' })).toBeTruthy();
    expect(state.request).not.toHaveBeenCalled();
  });

  it('keeps no copy of the Secret once the dialog closes', async () => {
    state.users = [user('alice', 'west', 'scram-sha-512', 'kafka-user-alice')];
    state.request.mockResolvedValue(password('s3cret'));
    render(<KafkaUserList />);
    const show = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'View Secret' }));
      fireEvent.click(screen.getByRole('button', { name: 'Show credentials' }));
      return ((await screen.findByLabelText('Password')) as HTMLTextAreaElement).value;
    };

    expect(await show()).toBe('s3cret');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Read again, not served from a cache: a rotated password shows at once.
    state.request.mockResolvedValue(password('rotated'));
    expect(await show()).toBe('rotated');
    expect(state.request).toHaveBeenCalledTimes(2);
  });

  it('offers no Secret for users that have none', () => {
    state.users = [user('external', 'east', 'tls-external'), user('acl-only', 'east', '')];
    render(<KafkaUserList />);

    expect(screen.queryByRole('button', { name: 'View Secret' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2);
  });

  it('creates the user on the Kubernetes cluster of the chosen Kafka cluster', async () => {
    state.users = [];
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create User' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'bob' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createResource).toHaveBeenCalledTimes(1));
    const [resourceClass, resource, cluster] = vi.mocked(createResource).mock.calls[0];
    expect(resourceClass.apiName).toBe('kafkausers');
    expect(resource.metadata.name).toBe('bob');
    expect(cluster).toBe('east');
  });

  it('offers no Create when the user may create users next to no Kafka cluster', () => {
    state.denied = ['east'];
    render(<KafkaUserList />);

    expect(screen.queryByRole('button', { name: '+ Create User' })).toBeNull();
  });

  it('offers no Create when the Kafka clusters could not be read', () => {
    state.kafkas = [];
    state.kafkasError = { status: 403 };
    render(<KafkaUserList />);

    expect(screen.queryByRole('button', { name: '+ Create User' })).toBeNull();
  });

  it('warns that ACL rules need authorization on the Kafka cluster', () => {
    state.users = [];
    state.kafkas = [
      new FakeResource(
        {
          metadata: { name: 'main', namespace: 'prod' },
          spec: { kafka: {}, entityOperator: { topicOperator: {}, userOperator: {} } },
        },
        'east'
      ),
    ];
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create User' }));
    expect(screen.getByRole('alert').textContent).toMatch(/"main" has no authorization/);

    fireEvent.change(screen.getByLabelText('Authorization'), { target: { value: 'none' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('editing', () => {
    function storedUser(cluster: string) {
      const fake = user('alice', cluster, 'scram-sha-512');
      fake.jsonData = {
        kind: 'KafkaUser',
        metadata: { name: 'alice', namespace: 'prod', labels: { 'strimzi.io/cluster': 'main' } },
        spec: {
          authentication: { type: 'scram-sha-512' },
          authorization: {
            type: 'simple',
            acls: [{ resource: { type: 'topic', name: 'orders' }, operations: ['Read'] }],
          },
          quotas: { producerByteRate: 1048576 },
        },
      };
      return fake;
    }

    it('patches only the changed quota, on the cluster of the row', async () => {
      const east = storedUser('east');
      const west = storedUser('west');
      state.users = [east, west];
      render(<KafkaUserList />);

      fireEvent.click(within(row('alice', 'west')).getByRole('button', { name: 'Edit' }));
      expect(screen.getByRole('dialog', { name: 'Edit user' })).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Producer byte rate'), {
        target: { value: '2097152' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));

      await waitFor(() =>
        expect(west.patch).toHaveBeenCalledWith({ spec: { quotas: { producerByteRate: 2097152 } } })
      );
      expect(east.patch).not.toHaveBeenCalled();
    });

    it('removes the authorization when it is set to none', async () => {
      const alice = storedUser('west');
      state.users = [alice];
      render(<KafkaUserList />);

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.change(screen.getByLabelText('Authorization'), { target: { value: 'none' } });
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));

      await waitFor(() =>
        expect(alice.patch).toHaveBeenCalledWith({ spec: { authorization: null } })
      );
    });

    it('sends nothing when the form is saved unchanged', async () => {
      const alice = storedUser('west');
      state.users = [alice];
      render(<KafkaUserList />);

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));

      expect(await screen.findByText('User "alice" has no changes')).toBeTruthy();
      expect(alice.patch).not.toHaveBeenCalled();
    });

    it('locks the name and the authentication', () => {
      state.users = [storedUser('west')];
      render(<KafkaUserList />);

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

      expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).disabled).toBe(
        true
      );
      expect((screen.getByLabelText('Authentication') as HTMLInputElement).disabled).toBe(true);
    });

    it('does not save an invalid quota', () => {
      const alice = storedUser('west');
      state.users = [alice];
      render(<KafkaUserList />);

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      // Kafka refuses a quota of 0, though Strimzi accepts it.
      fireEvent.change(screen.getByLabelText('Producer byte rate'), { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: 'Update' }));

      expect(alice.patch).not.toHaveBeenCalled();
      expect(screen.getByText('Must be at least 1')).toBeTruthy();
    });
  });

  it('does not create a user with an invalid ACL rule', () => {
    state.users = [];
    render(<KafkaUserList />);

    fireEvent.click(screen.getByRole('button', { name: '+ Create User' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'bob' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    fireEvent.change(screen.getByLabelText('Resource name'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(createResource).not.toHaveBeenCalled();
    expect(screen.getByText('Required')).toBeTruthy();
  });
});
