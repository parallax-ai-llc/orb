/**
 * Market service handler -- thin composition of per-RPC modules.
 *
 * RPCs:
 *   - ListMarketQuotes      (Finnhub + Yahoo Finance for stocks/indices)
 *   - ListCryptoQuotes      (CoinGecko markets API)
 *   - ListCommodityQuotes   (Yahoo Finance for commodity futures)
 *   - GetSectorSummary      (Finnhub for sector ETFs)
 *   - ListStablecoinMarkets (CoinGecko stablecoin peg health)
 *   - ListEtfFlows          (Yahoo Finance BTC spot ETF flow estimates)
 *   - GetCountryStockIndex  (Yahoo Finance national stock indices)
 *   - ListGulfQuotes        (Yahoo Finance GCC indices, currencies, oil)
 */

import type { MarketServiceHandler } from '../../../../src/generated/server/worldmonitor/market/v1/service_server';
import { listCryptoQuotes } from './list-crypto-quotes';
import { listStablecoinMarkets } from './list-stablecoin-markets';
import { listCryptoSectors } from './list-crypto-sectors';
import { listDefiTokens } from './list-defi-tokens';
import { listAiTokens } from './list-ai-tokens';
import { listOtherTokens } from './list-other-tokens';
import { getCotPositioning } from './get-cot-positioning';

export const marketHandler: MarketServiceHandler = {
  listCryptoQuotes,
  listStablecoinMarkets,
  listCryptoSectors,
  listDefiTokens,
  listAiTokens,
  listOtherTokens,
  getCotPositioning,
};
