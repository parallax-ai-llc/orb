import type { EconomicServiceHandler } from '../../../../src/generated/server/worldmonitor/economic/v1/service_server';
import { getFredSeriesBatch } from './get-fred-series-batch';
import { getNationalDebt } from './get-national-debt';
import { getEcbFxRates } from './get-ecb-fx-rates';
import { getEuYieldCurve } from './get-eu-yield-curve';
import { getFaoFoodPriceIndex } from './get-fao-food-price-index';

export const economicHandler: EconomicServiceHandler = {
  getFredSeriesBatch,
  getNationalDebt,
  getEcbFxRates,
  getEuYieldCurve,
  getFaoFoodPriceIndex,
};
