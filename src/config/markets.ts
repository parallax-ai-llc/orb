import type { Sector, Commodity, MarketSymbol } from '@/types';
import sectorConfig from '../../shared/sectors.json';
import commodityConfig from '../../shared/commodities.json';
import stocksConfig from '../../shared/stocks.json';

export const SECTORS: Sector[] = sectorConfig.sectors as Sector[];

export const COMMODITIES: Commodity[] = commodityConfig.commodities as Commodity[];

export const MARKET_SYMBOLS: MarketSymbol[] = stocksConfig.symbols as MarketSymbol[];

