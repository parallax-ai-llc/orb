import type { InfrastructureServiceHandler } from '../../../../src/generated/server/worldmonitor/infrastructure/v1/service_server';
import { listServiceStatuses } from './list-service-statuses';
import { reverseGeocode } from './reverse-geocode';

export const infrastructureHandler: InfrastructureServiceHandler = {
  listServiceStatuses,
  reverseGeocode,
};
