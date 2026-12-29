import type { IntelligenceServiceHandler } from '../../../../src/generated/server/worldmonitor/intelligence/v1/service_server';
import { listSecurityAdvisories } from './list-security-advisories';
import { listSatellites } from './list-satellites';

export const intelligenceHandler: IntelligenceServiceHandler = {
  listSecurityAdvisories,
  listSatellites,
};
