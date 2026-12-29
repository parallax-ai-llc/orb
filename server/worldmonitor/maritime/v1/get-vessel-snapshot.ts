import type {
  GetVesselSnapshotRequest,
  GetVesselSnapshotResponse,
  ServerContext,
} from '../../../../src/generated/server/worldmonitor/maritime/v1/service_server';
import { getCachedJson } from '../../../_shared/cache';

/** Ship density in the Baltic Sea, from Fintraffic's open AIS feed. */
export async function getVesselSnapshot(
  _ctx: ServerContext,
  _req: GetVesselSnapshotRequest,
): Promise<GetVesselSnapshotResponse> {
  return ((await getCachedJson('maritime:snapshot:v1')) as GetVesselSnapshotResponse | null) ?? { snapshot: undefined };
}
