import type { MilitaryServiceHandler } from '../../../../src/generated/server/worldmonitor/military/v1/service_server';

import { listMilitaryFlights } from './list-military-flights';
import { getTheaterPosture } from './get-theater-posture';

export const militaryHandler: MilitaryServiceHandler = {
  listMilitaryFlights,
  getTheaterPosture,
};
