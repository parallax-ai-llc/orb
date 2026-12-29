import type { MarketServiceHandler } from '../../../../src/generated/server/worldmonitor/market/v1/service_server';
import { getCotPositioning } from './get-cot-positioning';

export const marketHandler: MarketServiceHandler = {
  getCotPositioning,
};
