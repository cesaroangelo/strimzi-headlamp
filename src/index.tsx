import {
  registerKindIcon,
  registerMapSource,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import { Icon } from '@iconify/react';
import React from 'react';
import { useLocation } from 'react-router-dom';
import { KafkaDetail } from './components/kafkas/Detail';
import { KafkaList } from './components/KafkaList';
import { KafkaNodePoolDetail } from './components/nodepools/Detail';
import { KafkaNodePoolList } from './components/KafkaNodePoolList';
import { KafkaRebalanceDetail } from './components/rebalances/Detail';
import { KafkaRebalanceList } from './components/KafkaRebalanceList';
import { KafkaTopicDetail } from './components/topics/Detail';
import { KafkaTopicList } from './components/KafkaTopicList';
import { KafkaUserDetail } from './components/users/Detail';
import { KafkaUserList } from './components/KafkaUserList';
import { KafkaConnectDetail } from './components/connects/Detail';
import { KafkaConnectList } from './components/KafkaConnectList';
import { KafkaConnectorDetail } from './components/connectors/Detail';
import { KafkaConnectorList } from './components/KafkaConnectorList';
import { KafkaMirrorMaker2Detail } from './components/mirrormaker2s/Detail';
import { KafkaMirrorMaker2List } from './components/KafkaMirrorMaker2List';
import { KafkaBridgeDetail } from './components/bridges/Detail';
import { KafkaBridgeList } from './components/KafkaBridgeList';
import { StrimziErrorBoundary } from './components/StrimziErrorBoundary';
import { strimziSource } from './mapView';
import {
  Kafka,
  KafkaNodePool,
  KafkaRebalance,
  KafkaTopic,
  KafkaUser,
  KafkaConnect,
  KafkaConnector,
  KafkaMirrorMaker2,
  KafkaBridge,
} from './resources';
import { registerIcons } from './icons';

// Bundled icons: Headlamp would otherwise fetch them from the Iconify API.
registerIcons();

/**
 * Wraps a component in StrimziErrorBoundary so that any uncaught render
 * error inside the plugin is contained here and never propagates up to
 * Headlamp's root React tree.
 */
function safe(Component: React.ComponentType): () => React.ReactElement {
  function SafeWrapper(): React.ReactElement {
    // Keyed by path, so an error on one page does not stick to the next one.
    const { pathname } = useLocation();
    return (
      <StrimziErrorBoundary key={pathname}>
        <Component />
      </StrimziErrorBoundary>
    );
  }
  SafeWrapper.displayName = `Safe(${Component.displayName ?? Component.name})`;
  return SafeWrapper;
}

// List routes
registerRoute({
  path: '/strimzi/kafkas',
  sidebar: 'kafkas',
  name: 'Kafka Clusters',
  exact: true,
  component: safe(KafkaList),
});

registerRoute({
  path: '/strimzi/nodepools',
  sidebar: 'nodepools',
  name: 'Kafka Node Pools',
  exact: true,
  component: safe(KafkaNodePoolList),
});

registerRoute({
  path: '/strimzi/rebalances',
  sidebar: 'rebalances',
  name: 'Kafka Rebalances',
  exact: true,
  component: safe(KafkaRebalanceList),
});

registerRoute({
  path: '/strimzi/topics',
  sidebar: 'topics',
  name: 'Kafka Topics',
  exact: true,
  component: safe(KafkaTopicList),
});

registerRoute({
  path: '/strimzi/users',
  sidebar: 'users',
  name: 'Kafka Users',
  exact: true,
  component: safe(KafkaUserList),
});

registerRoute({
  path: '/strimzi/connects',
  sidebar: 'connects',
  name: 'Kafka Connect Clusters',
  exact: true,
  component: safe(KafkaConnectList),
});

registerRoute({
  path: '/strimzi/connectors',
  sidebar: 'connectors',
  name: 'Kafka Connectors',
  exact: true,
  component: safe(KafkaConnectorList),
});

registerRoute({
  path: '/strimzi/mirrormaker2s',
  sidebar: 'mirrormaker2s',
  name: 'Kafka MirrorMaker 2',
  exact: true,
  component: safe(KafkaMirrorMaker2List),
});

registerRoute({
  path: '/strimzi/bridges',
  sidebar: 'bridges',
  name: 'Kafka Bridges',
  exact: true,
  component: safe(KafkaBridgeList),
});

// Detail pages. Links find them by name, so the name comes from the class.
registerRoute({
  path: '/strimzi/kafkas/:namespace/:name',
  sidebar: 'kafkas',
  name: Kafka.detailsRoute,
  exact: true,
  component: safe(KafkaDetail),
});

registerRoute({
  path: '/strimzi/nodepools/:namespace/:name',
  sidebar: 'nodepools',
  name: KafkaNodePool.detailsRoute,
  exact: true,
  component: safe(KafkaNodePoolDetail),
});

registerRoute({
  path: '/strimzi/rebalances/:namespace/:name',
  sidebar: 'rebalances',
  name: KafkaRebalance.detailsRoute,
  exact: true,
  component: safe(KafkaRebalanceDetail),
});

registerRoute({
  path: '/strimzi/topics/:namespace/:name',
  sidebar: 'topics',
  name: KafkaTopic.detailsRoute,
  exact: true,
  component: safe(KafkaTopicDetail),
});

registerRoute({
  path: '/strimzi/users/:namespace/:name',
  sidebar: 'users',
  name: KafkaUser.detailsRoute,
  exact: true,
  component: safe(KafkaUserDetail),
});

registerRoute({
  path: '/strimzi/connects/:namespace/:name',
  sidebar: 'connects',
  name: KafkaConnect.detailsRoute,
  exact: true,
  component: safe(KafkaConnectDetail),
});

registerRoute({
  path: '/strimzi/connectors/:namespace/:name',
  sidebar: 'connectors',
  name: KafkaConnector.detailsRoute,
  exact: true,
  component: safe(KafkaConnectorDetail),
});

registerRoute({
  path: '/strimzi/mirrormaker2s/:namespace/:name',
  sidebar: 'mirrormaker2s',
  name: KafkaMirrorMaker2.detailsRoute,
  exact: true,
  component: safe(KafkaMirrorMaker2Detail),
});

registerRoute({
  path: '/strimzi/bridges/:namespace/:name',
  sidebar: 'bridges',
  name: KafkaBridge.detailsRoute,
  exact: true,
  component: safe(KafkaBridgeDetail),
});

// Register sidebar entries
registerSidebarEntry({
  parent: null,
  name: 'strimzi',
  label: 'Strimzi',
  url: '/strimzi/kafkas',
  icon: 'streamline-ultimate:share',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'kafkas',
  label: 'Kafka Clusters',
  url: '/strimzi/kafkas',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'nodepools',
  label: 'Kafka Node Pools',
  url: '/strimzi/nodepools',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'rebalances',
  label: 'Kafka Rebalances',
  url: '/strimzi/rebalances',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'topics',
  label: 'Kafka Topics',
  url: '/strimzi/topics',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'users',
  label: 'Kafka Users',
  url: '/strimzi/users',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'connects',
  label: 'Kafka Connect',
  url: '/strimzi/connects',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'connectors',
  label: 'Kafka Connectors',
  url: '/strimzi/connectors',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'mirrormaker2s',
  label: 'Kafka MirrorMaker 2',
  url: '/strimzi/mirrormaker2s',
});

registerSidebarEntry({
  parent: 'strimzi',
  name: 'bridges',
  label: 'Kafka Bridges',
  url: '/strimzi/bridges',
});

// Register Strimzi resources as nodes on Headlamp's Map view, with edges
// connecting topics/users/connectors to the Kafka cluster they target.
registerMapSource(strimziSource);

const STRIMZI_BLUE = 'rgb(0, 132, 255)';

registerKindIcon('Kafka', {
  icon: <Icon icon="mdi:server-network" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaNodePool', {
  icon: <Icon icon="mdi:server" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaTopic', {
  icon: <Icon icon="mdi:file-tree" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaUser', {
  icon: <Icon icon="mdi:account-key" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaConnect', {
  icon: <Icon icon="mdi:transit-connection-variant" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaRebalance', {
  icon: <Icon icon="mdi:scale-balance" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaConnector', {
  icon: <Icon icon="mdi:swap-horizontal" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaMirrorMaker2', {
  icon: <Icon icon="mdi:mirror-variant" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});

registerKindIcon('KafkaBridge', {
  icon: <Icon icon="mdi:bridge" width="70%" height="70%" />,
  color: STRIMZI_BLUE,
});
