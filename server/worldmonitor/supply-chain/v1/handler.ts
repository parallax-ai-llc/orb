import type { SupplyChainServiceHandler } from '../../../../src/generated/server/worldmonitor/supply_chain/v1/service_server';
import { listPipelines } from './list-pipelines';
import { getPipelineDetail } from './get-pipeline-detail';
import { listStorageFacilities } from './list-storage-facilities';
import { getStorageFacilityDetail } from './get-storage-facility-detail';

export const supplyChainHandler: SupplyChainServiceHandler = {
  listPipelines,
  getPipelineDetail,
  listStorageFacilities,
  getStorageFacilityDetail,
};
