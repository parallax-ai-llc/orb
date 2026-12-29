import type { PanelConfig, MapLayers, DataSourceId } from '@/types';
import { SITE_VARIANT } from './variant';

// ============================================
// FULL VARIANT (Geopolitical)
// ============================================
// Panel order matters! First panels appear at top of grid.
// Desired order: live-news, AI Insights, AI Strategic Posture, cii, strategic-risk, then rest
const FULL_PANELS: Record<string, PanelConfig> = {
  map: { name: 'Global Map', enabled: true, priority: 1 },
  'live-news': { name: 'Live News', enabled: true, priority: 1 },
  'live-webcams': { name: 'Live Webcams', enabled: true, priority: 1 },
  pan: { name: 'PAN', enabled: true, priority: 1 },
  insights: { name: 'AI Insights', enabled: true, priority: 1 },
  'strategic-posture': { name: 'AI Strategic Posture', enabled: true, priority: 1 },
  cii: { name: 'Country Instability', enabled: true, priority: 1 },
  'strategic-risk': { name: 'Strategic Risk Overview', enabled: true, priority: 1 },
  intel: { name: 'Intel Feed', enabled: true, priority: 1 },
  'gdelt-intel': { name: 'Live Intelligence', enabled: true, priority: 1 },
  cascade: { name: 'Infrastructure Cascade', enabled: true, priority: 1 },
  'military-correlation': { name: 'Force Posture', enabled: true, priority: 2 },
  'escalation-correlation': { name: 'Escalation Monitor', enabled: true, priority: 2 },
  'economic-correlation': { name: 'Economic Warfare', enabled: true, priority: 2 },
  'disaster-correlation': { name: 'Disaster Cascade', enabled: true, priority: 2 },
  politics: { name: 'World News', enabled: true, priority: 1 },
  us: { name: 'United States', enabled: true, priority: 1 },
  europe: { name: 'Europe', enabled: true, priority: 1 },
  middleeast: { name: 'Middle East', enabled: true, priority: 1 },
  africa: { name: 'Africa', enabled: true, priority: 1 },
  latam: { name: 'Latin America', enabled: true, priority: 1 },
  asia: { name: 'Asia-Pacific', enabled: true, priority: 1 },
  energy: { name: 'Energy & Resources', enabled: true, priority: 1 },
  gov: { name: 'Government', enabled: true, priority: 1 },
  thinktanks: { name: 'Think Tanks', enabled: true, priority: 1 },
  finance: { name: 'Financial', enabled: true, priority: 1 },
  'pan-deals': { name: 'PAN Deals', enabled: true, priority: 2 },
  tech: { name: 'Technology', enabled: true, priority: 2 },
  crypto: { name: 'Crypto', enabled: true, priority: 2 },
  ai: { name: 'AI/ML', enabled: true, priority: 2 },
  layoffs: { name: 'Layoffs Tracker', enabled: true, priority: 2 },
  monitors: { name: 'My Monitors', enabled: true, priority: 2 },
  'satellite-fires': { name: 'Fires', enabled: true, priority: 2 },
  'yield-curve': { name: 'Yield Curve', enabled: false, priority: 2 },
  'cot-positioning': { name: 'COT Positioning', enabled: false, priority: 2 },
  'pipeline-status': { name: 'Oil & Gas Pipeline Status', enabled: true, priority: 2 },
  'storage-facility-map': { name: 'Strategic Storage Atlas', enabled: true, priority: 2 },
  'fao-food-price-index': { name: 'FAO Food Price Index', enabled: false, priority: 2 },
  stablecoins: { name: 'Stablecoins', enabled: true, priority: 2 },
  'ucdp-events': { name: 'UCDP Conflict Events', enabled: true, priority: 2 },
  'disease-outbreaks': { name: 'Disease Outbreaks', enabled: true, priority: 2 },
  displacement: { name: 'UNHCR Displacement', enabled: true, priority: 2 },
  climate: { name: 'Climate Anomalies', enabled: true, priority: 2 },
  'population-exposure': { name: 'Population Exposure', enabled: true, priority: 2 },
  'security-advisories': { name: 'Security Advisories', enabled: true, priority: 2 },
  'exploited-vulns': { name: 'Exploited Vulnerabilities', enabled: true, priority: 2 },
  'space-weather': { name: 'Space Weather', enabled: true, priority: 2 },
  'sanctions-pressure': { name: 'Sanctions Pressure', enabled: true, priority: 2 },
  'radiation-watch': { name: 'Radiation Watch', enabled: true, priority: 2 },
  'tech-readiness': { name: 'Tech Readiness Index', enabled: true, priority: 2 },
  'world-clock': { name: 'World Clock', enabled: true, priority: 2 },
  'national-debt': { name: 'Global Debt Clock', enabled: true, priority: 2 },
  'geo-hubs': { name: 'Geopolitical Hubs', enabled: false, priority: 2 },
  'tech-hubs': { name: 'Hot Tech Hubs', enabled: false, priority: 2 },
};

const FULL_MAP_LAYERS: MapLayers = {
  panNews: true,
  satellites: false,


  conflicts: true,
  bases: true,
  cables: false,
  pipelines: false,
  storageFacilities: false,
  hotspots: true,
  ais: false,
  nuclear: true,
  irradiators: false,
  radiationWatch: false,
  sanctions: true,
  weather: true,
  economic: true,
  waterways: true,
  datacenters: false,
  protests: false,
  flights: false,
  military: true,
  natural: true,
  spaceports: false,
  minerals: false,
  fires: false,
  // Data source layers
  ucdpEvents: false,
  displacement: false,
  climate: false,
  // Tech layers (disabled in full variant)
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  // Finance layers (disabled in full variant)
  stockExchanges: false,
  financialCenters: false,
  centralBanks: false,
  commodityHubs: false,
  gulfInvestments: false,
  tradeRoutes: false,
  ciiChoropleth: false,
  dayNight: false,
  // Commodity layers (disabled in full variant)
  miningSites: false,
  processingPlants: false,
  commodityPorts: false,
  diseaseOutbreaks: false,
};

const FULL_MOBILE_MAP_LAYERS: MapLayers = {
  panNews: true,
  satellites: false,


  conflicts: true,
  bases: false,
  cables: false,
  pipelines: false,
  storageFacilities: false,
  hotspots: true,
  ais: false,
  nuclear: false,
  irradiators: false,
  radiationWatch: false,
  sanctions: true,
  weather: true,
  economic: false,
  waterways: false,
  datacenters: false,
  protests: false,
  flights: false,
  military: false,
  natural: true,
  spaceports: false,
  minerals: false,
  fires: false,
  // Data source layers
  ucdpEvents: false,
  displacement: false,
  climate: false,
  // Tech layers (disabled in full variant)
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  // Finance layers (disabled in full variant)
  stockExchanges: false,
  financialCenters: false,
  centralBanks: false,
  commodityHubs: false,
  gulfInvestments: false,
  tradeRoutes: false,
  ciiChoropleth: false,
  dayNight: false,
  // Commodity layers (disabled in full variant)
  miningSites: false,
  processingPlants: false,
  commodityPorts: false,
  diseaseOutbreaks: false,
};

// ============================================
// TECH VARIANT (Tech/AI/Startups)
// ============================================
const TECH_PANELS: Record<string, PanelConfig> = {
  map: { name: 'Global Tech Map', enabled: true, priority: 1 },
  'live-news': { name: 'Tech Headlines', enabled: true, priority: 1 },
  'live-webcams': { name: 'Live Webcams', enabled: true, priority: 2 },
  pan: { name: 'PAN', enabled: true, priority: 1 },
  insights: { name: 'AI Insights', enabled: true, priority: 1 },
  ai: { name: 'AI/ML News', enabled: true, priority: 1 },
  tech: { name: 'Technology', enabled: true, priority: 1 },
  startups: { name: 'Startups & VC', enabled: true, priority: 1 },
  vcblogs: { name: 'VC Insights & Essays', enabled: true, priority: 1 },
  regionalStartups: { name: 'Global Startup News', enabled: true, priority: 1 },
  unicorns: { name: 'Unicorn Tracker', enabled: true, priority: 1 },
  accelerators: { name: 'Accelerators & Demo Days', enabled: true, priority: 1 },
  security: { name: 'Cybersecurity', enabled: true, priority: 1 },
  'exploited-vulns': { name: 'Exploited Vulnerabilities', enabled: true, priority: 2 },
  policy: { name: 'AI Policy & Regulation', enabled: true, priority: 1 },
  layoffs: { name: 'Layoffs Tracker', enabled: true, priority: 1 },
  finance: { name: 'Financial News', enabled: true, priority: 2 },
  crypto: { name: 'Crypto', enabled: true, priority: 2 },
  hardware: { name: 'Semiconductors & Hardware', enabled: true, priority: 2 },
  cloud: { name: 'Cloud & Infrastructure', enabled: true, priority: 2 },
  dev: { name: 'Developer Community', enabled: true, priority: 2 },
  github: { name: 'GitHub Trending', enabled: true, priority: 1 },
  ipo: { name: 'IPO & SPAC', enabled: true, priority: 2 },
  funding: { name: 'Funding & VC', enabled: true, priority: 1 },
  'pan-deals': { name: 'PAN Deals', enabled: true, priority: 2 },
  producthunt: { name: 'Product Hunt', enabled: true, priority: 1 },
  events: { name: 'Tech Events', enabled: true, priority: 1 },
  'service-status': { name: 'Service Status', enabled: true, priority: 2 },
  'tech-readiness': { name: 'Tech Readiness Index', enabled: true, priority: 1 },
  stablecoins: { name: 'Stablecoins', enabled: true, priority: 2 },
  'world-clock': { name: 'World Clock', enabled: true, priority: 2 },
  monitors: { name: 'My Monitors', enabled: true, priority: 2 },
  'tech-hubs': { name: 'Hot Tech Hubs', enabled: false, priority: 2 },
  'ai-regulation': { name: 'AI Regulation Dashboard', enabled: false, priority: 2 },
};

const TECH_MAP_LAYERS: MapLayers = {
  panNews: false, satellites: false,
  conflicts: false, bases: false, cables: true, pipelines: false, hotspots: false,
  ais: false, nuclear: false, irradiators: false, sanctions: false, weather: false,
  economic: false, waterways: false,
  datacenters: true, protests: false, flights: false, military: false,
  natural: false, spaceports: false, minerals: false, fires: false,
  ucdpEvents: false, displacement: false, climate: false,
  // Tech variant defaults — 4 layers on
  startupHubs: true, cloudRegions: false, accelerators: false, techHQs: true, techEvents: false,
  stockExchanges: false, financialCenters: false, centralBanks: false, commodityHubs: false, gulfInvestments: false,
  tradeRoutes: false, ciiChoropleth: false, dayNight: false,
  miningSites: false, processingPlants: false, commodityPorts: false, diseaseOutbreaks: false,
};

const TECH_MOBILE_MAP_LAYERS: MapLayers = {
  panNews: false,
  satellites: false,


  conflicts: false,
  bases: false,
  cables: false,
  pipelines: false,
  hotspots: false,
  ais: false,
  nuclear: false,
  irradiators: false,
  sanctions: false,
  weather: false,
  economic: false,
  waterways: false,
  datacenters: true,
  protests: false,
  flights: false,
  military: false,
  natural: true,
  spaceports: false,
  minerals: false,
  fires: false,
  // Data source layers
  ucdpEvents: false,
  displacement: false,
  climate: false,
  // Tech layers (limited on mobile)
  startupHubs: true,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: true,
  // Finance layers (disabled in tech variant)
  stockExchanges: false,
  financialCenters: false,
  centralBanks: false,
  commodityHubs: false,
  gulfInvestments: false,
  tradeRoutes: false,
  ciiChoropleth: false,
  dayNight: false,
  // Commodity layers (disabled in tech variant)
  miningSites: false,
  processingPlants: false,
  commodityPorts: false,
  diseaseOutbreaks: false,
};

// ============================================
// FINANCE VARIANT (Markets/Trading)
// ============================================
const FINANCE_PANELS: Record<string, PanelConfig> = {
  map: { name: 'Global Markets Map', enabled: true, priority: 1 },
  'live-news': { name: 'Market Headlines', enabled: true, priority: 1 },
  'live-webcams': { name: 'Live Webcams', enabled: true, priority: 2 },
  pan: { name: 'PAN', enabled: true, priority: 1 },
  insights: { name: 'AI Market Insights', enabled: true, priority: 1 },
  'markets-news': { name: 'Markets News', enabled: true, priority: 2 },
  forex: { name: 'Forex & Currencies', enabled: true, priority: 1 },
  bonds: { name: 'Fixed Income', enabled: true, priority: 1 },
  'fx-rates': { name: 'Euro Exchange Rates', enabled: true, priority: 2 },
  // Required for finance variant's pipeline-click path. FINANCE_MAP_LAYERS
  // has `pipelines: true`, and PR #3366 unified all variants on
  // createEnergyPipelinesLayer which dispatches energy:open-pipeline-detail
  // on click. The listener lives in PipelineStatusPanel — if the key is
  // absent from this panel set, panel-layout never instantiates it and
  // the click is a silent no-op. Default disabled so the panel slot
  // doesn't auto-open; users invoke it by clicking a pipeline on the map
  // (or via CMD+K). Codex P1.
  'pipeline-status': { name: 'Oil & Gas Pipeline Status', enabled: false, priority: 2 },
  'commodities-news': { name: 'Commodities News', enabled: true, priority: 2 },
  crypto: { name: 'Crypto & Digital Assets', enabled: true, priority: 1 },
  'crypto-news': { name: 'Crypto News', enabled: true, priority: 2 },
  'crypto-heatmap': { name: 'Crypto Sectors', enabled: true, priority: 1 },
  'defi-tokens': { name: 'DeFi Tokens', enabled: true, priority: 2 },
  'ai-tokens': { name: 'AI Tokens', enabled: true, priority: 2 },
  'other-tokens': { name: 'Alt Tokens', enabled: true, priority: 2 },
  centralbanks: { name: 'Central Bank Watch', enabled: true, priority: 1 },
  'sanctions-pressure': { name: 'Sanctions Pressure', enabled: true, priority: 1 },
  'economic-news': { name: 'Economic News', enabled: true, priority: 2 },
  ipo: { name: 'IPOs, Earnings & M&A', enabled: true, priority: 1 },
  'pan-deals': { name: 'PAN Deals', enabled: true, priority: 2 },
  'yield-curve': { name: 'Yield Curve', enabled: true, priority: 1 },
  'cot-positioning': { name: 'COT Positioning', enabled: true, priority: 2 },
  derivatives: { name: 'Derivatives & Options', enabled: true, priority: 2 },
  fintech: { name: 'Fintech & Trading Tech', enabled: true, priority: 2 },
  'fin-regulation': { name: 'Financial Regulation', enabled: true, priority: 2 },
  institutional: { name: 'Hedge Funds & PE', enabled: true, priority: 2 },
  analysis: { name: 'Market Analysis', enabled: true, priority: 2 },
  stablecoins: { name: 'Stablecoins', enabled: true, priority: 2 },
  'gcc-investments': { name: 'GCC Investments', enabled: true, priority: 2 },
  gccNews: { name: 'GCC Business News', enabled: true, priority: 2 },
  'world-clock': { name: 'World Clock', enabled: true, priority: 2 },
  monitors: { name: 'My Monitors', enabled: true, priority: 2 },
};

const FINANCE_MAP_LAYERS: MapLayers = {
  panNews: false,
  satellites: false,
  conflicts: false,
  bases: false,
  cables: false,
  pipelines: false,
  hotspots: false,
  ais: false,
  nuclear: false,
  irradiators: false,
  sanctions: false,
  weather: false,
  economic: false,
  waterways: false,
  datacenters: false,
  protests: false,
  flights: false,
  military: false,
  natural: false,
  spaceports: false,
  minerals: false,
  fires: false,
  ucdpEvents: false,
  displacement: false,
  climate: false,
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  // Finance variant defaults — only these four are on
  stockExchanges: true,
  financialCenters: true,
  centralBanks: false,
  commodityHubs: true,
  gulfInvestments: false,  tradeRoutes: true,
  ciiChoropleth: false,
  dayNight: false,
  miningSites: false,
  processingPlants: false,
  commodityPorts: false,
  diseaseOutbreaks: false,
};

const FINANCE_MOBILE_MAP_LAYERS: MapLayers = {
  panNews: false,
  satellites: false,


  conflicts: false,
  bases: false,
  cables: false,
  pipelines: false,
  hotspots: false,
  ais: false,
  nuclear: false,
  irradiators: false,
  sanctions: false,
  weather: false,
  economic: false,
  waterways: false,
  datacenters: false,
  protests: false,
  flights: false,
  military: false,
  natural: false,
  spaceports: false,
  minerals: false,
  fires: false,
  ucdpEvents: false,
  displacement: false,
  climate: false,
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  // Finance variant mobile defaults — same four as desktop
  stockExchanges: true,
  financialCenters: true,
  centralBanks: false,
  commodityHubs: true,
  gulfInvestments: false,  tradeRoutes: true,
  ciiChoropleth: false,
  dayNight: false,
  miningSites: false,
  processingPlants: false,
  commodityPorts: false,
  diseaseOutbreaks: false,
};

// ============================================
// COMMODITY VARIANT (Mining, Metals, Energy)
// ============================================
const COMMODITY_PANELS: Record<string, PanelConfig> = {
  map: { name: 'Commodity Map', enabled: true, priority: 1 },
  'live-news': { name: 'Commodity Headlines', enabled: true, priority: 1 },
  pan: { name: 'PAN', enabled: true, priority: 1 },
  insights: { name: 'AI Commodity Insights', enabled: true, priority: 1 },
  'commodity-news': { name: 'Commodity News', enabled: true, priority: 1 },
  'gold-silver': { name: 'Gold & Silver', enabled: true, priority: 1 },
  energy: { name: 'Energy Markets', enabled: true, priority: 1 },
  'mining-news': { name: 'Mining News', enabled: true, priority: 1 },
  'critical-minerals': { name: 'Critical Minerals', enabled: true, priority: 1 },
  'fx-rates': { name: 'Euro Exchange Rates', enabled: true, priority: 2 },
  'gas-storage': { name: 'US Gas Storage', enabled: true, priority: 2 },
  'fao-food-price-index': { name: 'FAO Food Price Index', enabled: true, priority: 2 },
  'base-metals': { name: 'Base Metals', enabled: true, priority: 1 },
  'mining-companies': { name: 'Mining Companies', enabled: true, priority: 1 },
  'commodity-regulation': { name: 'Regulation & Policy', enabled: true, priority: 1 },
  // Required for commodity variant's pipeline-click path — see FINANCE_PANELS
  // for the same rationale: `pipelines: true` + unified Redis-backed layer +
  // energy:open-pipeline-detail dispatch means the listener must be present
  // for the click to do anything. Codex P1.
  'pipeline-status': { name: 'Oil & Gas Pipeline Status', enabled: false, priority: 2 },
  'sanctions-pressure': { name: 'Sanctions Pressure', enabled: true, priority: 1 },
  'gcc-investments': { name: 'GCC Resource Investments', enabled: true, priority: 2 },
  'world-clock': { name: 'World Clock', enabled: true, priority: 2 },
  monitors: { name: 'My Monitors', enabled: true, priority: 2 },
};

const COMMODITY_MAP_LAYERS: MapLayers = {
  panNews: false, satellites: false,
  conflicts: false, bases: false, cables: false, pipelines: false, hotspots: false,
  ais: false, nuclear: false, irradiators: false, sanctions: false, weather: false,
  economic: false, waterways: false,
  datacenters: false, protests: false, flights: false, military: false,
  natural: false, spaceports: false, minerals: false, fires: false,
  ucdpEvents: false, displacement: false, climate: false,
  startupHubs: false, cloudRegions: false, accelerators: false, techHQs: false, techEvents: false,
  stockExchanges: false, financialCenters: false, centralBanks: false, commodityHubs: true, gulfInvestments: false,
  // Commodity variant defaults — 4 layers on
  tradeRoutes: true, ciiChoropleth: false, dayNight: false,
  miningSites: true, processingPlants: true, commodityPorts: false, diseaseOutbreaks: false,
};

const COMMODITY_MOBILE_MAP_LAYERS: MapLayers = {
  panNews: false,
  satellites: false,


  conflicts: false,
  bases: false,
  cables: false,
  pipelines: false,
  hotspots: false,
  ais: false,
  nuclear: false,
  irradiators: false,
  sanctions: false,
  weather: false,
  economic: true,
  waterways: false,
  datacenters: false,
  protests: false,
  flights: false,
  military: false,
  natural: true,
  spaceports: false,
  minerals: true,
  fires: false,
  // Data source layers
  ucdpEvents: false,
  displacement: false,
  climate: false,
  // Tech layers (disabled)
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  // Finance layers (limited on mobile)
  stockExchanges: false,
  financialCenters: false,
  centralBanks: false,
  commodityHubs: true,
  gulfInvestments: false,
  tradeRoutes: false,
  ciiChoropleth: false,
  dayNight: false,
  // Commodity layers (limited on mobile)
  miningSites: true,
  processingPlants: false,
  commodityPorts: true,
  diseaseOutbreaks: false,
};

// ============================================
// ENERGY variant
// Pipelines, storage, chokepoints, fuel shortages, disruption timeline.
// See docs/internal/global-energy-flow-parity-and-surpass.md (not committed).
// ============================================
const ENERGY_PANELS: Record<string, PanelConfig> = {
  map: { name: 'Energy Atlas Map', enabled: true, priority: 1 },
  'pipeline-status': { name: 'Oil & Gas Pipeline Status', enabled: true, priority: 1 },
  'storage-facility-map': { name: 'Strategic Storage Atlas', enabled: true, priority: 1 },
  'gas-storage': { name: 'US Gas Storage', enabled: true, priority: 2 },
  'live-news': { name: 'Energy Headlines', enabled: true, priority: 1 },
  pan: { name: 'PAN', enabled: true, priority: 1 },
  insights: { name: 'AI Energy Insights', enabled: true, priority: 1 },
  renewable: { name: 'Renewable Energy', enabled: true, priority: 2 },
  energy: { name: 'Energy Markets News', enabled: true, priority: 1 },
  'sanctions-pressure': { name: 'Sanctions Pressure', enabled: true, priority: 2 },
  'gcc-investments': { name: 'GCC Energy Investments', enabled: true, priority: 2 },
  // Climate — demand driver (HDD / CDD future use)
  climate: { name: 'Climate & Weather Impact', enabled: true, priority: 2 },
  'space-weather': { name: 'Space Weather', enabled: true, priority: 2 },
  // Tracking
  monitors: { name: 'My Monitors', enabled: true, priority: 3 },
  'world-clock': { name: 'World Clock', enabled: true, priority: 3 },
};

const ENERGY_MAP_LAYERS: MapLayers = {
  panNews: false, satellites: false,
  conflicts: false, bases: false, cables: false, pipelines: true, hotspots: false,
  ais: false, nuclear: false, irradiators: false, sanctions: false, weather: false,
  economic: false, waterways: false,
  datacenters: false, protests: false, flights: false, military: false,
  natural: false, spaceports: false, minerals: false, fires: false,
  ucdpEvents: false, displacement: false, climate: false,
  startupHubs: false, cloudRegions: false, accelerators: false, techHQs: false, techEvents: false,
  stockExchanges: false, financialCenters: false, centralBanks: false, commodityHubs: false, gulfInvestments: false,
  // Energy variant defaults — 4 layers on
  tradeRoutes: false, ciiChoropleth: false, dayNight: false,
  miningSites: false, processingPlants: false, commodityPorts: true, diseaseOutbreaks: false,
  storageFacilities: true,
};

const ENERGY_MOBILE_MAP_LAYERS: MapLayers = {
  panNews: false,
  satellites: false,
  conflicts: false,
  bases: false,
  cables: false,
  pipelines: true,
  hotspots: false,
  ais: false,
  nuclear: false,
  irradiators: false,
  sanctions: false,
  weather: false,
  economic: false,
  waterways: true,
  datacenters: false,
  protests: false,
  flights: false,
  military: false,
  natural: true,
  spaceports: false,
  minerals: false,
  fires: false,
  ucdpEvents: false,
  displacement: false,
  climate: false,
  startupHubs: false,
  cloudRegions: false,
  accelerators: false,
  techHQs: false,
  techEvents: false,
  stockExchanges: false,
  financialCenters: false,
  centralBanks: false,
  commodityHubs: false,
  gulfInvestments: false,  tradeRoutes: false,
  ciiChoropleth: false,
  dayNight: false,
  miningSites: false,
  processingPlants: false,
  commodityPorts: true,
  diseaseOutbreaks: false,
  storageFacilities: true,
};

// ============================================
// UNIFIED PANEL REGISTRY
// ============================================

/** All panels from all variants — union with FULL taking precedence for duplicate keys. */
export const ALL_PANELS: Record<string, PanelConfig> = {

  ...COMMODITY_PANELS,
  ...ENERGY_PANELS,
  ...TECH_PANELS,
  ...FINANCE_PANELS,
  ...FULL_PANELS,
};

/** Per-variant canonical panel order (keys = which panels are enabled by default). */
export const VARIANT_DEFAULTS: Record<string, string[]> = {
  full:      Object.keys(FULL_PANELS),
  tech:      Object.keys(TECH_PANELS),
  finance:   Object.keys(FINANCE_PANELS),
  commodity: Object.keys(COMMODITY_PANELS),
  energy:    Object.keys(ENERGY_PANELS),
};

/**
 * Variant-specific label overrides for panels shared across variants.
 * Applied at render time, not just at seed time.
 */
export const VARIANT_PANEL_OVERRIDES: Partial<Record<string, Partial<Record<string, Partial<PanelConfig>>>>> = {
  finance: {
    map:         { name: 'Global Markets Map' },
    'live-news': { name: 'Market Headlines' },
    insights:    { name: 'AI Market Insights' },
  },
  tech: {
    map:         { name: 'Global Tech Map' },
    'live-news': { name: 'Tech Headlines' },
    insights:    { name: 'AI Insights' },
  },
  commodity: {
    map:         { name: 'Commodity Map' },
    'live-news': { name: 'Commodity Headlines' },
    insights:    { name: 'AI Commodity Insights' },
  },
  energy: {
    map:         { name: 'Energy Atlas Map' },
    'live-news': { name: 'Energy Headlines' },
    insights:    { name: 'AI Energy Insights' },
  },
};

/**
 * Returns the effective panel config for a given key and variant,
 * applying variant-specific display overrides (such as the name).
 */
export function getEffectivePanelConfig(key: string, variant: string): PanelConfig {
  const base = ALL_PANELS[key];
  if (!base) return { name: key, enabled: false, priority: 2 };
  const override = VARIANT_PANEL_OVERRIDES[variant]?.[key] ?? {};
  return { ...base, ...override };
}

/**
 * Returns true if `key` is in the current variant's default panel set.
 *
 * App.ts:577-583 merges ALL_PANELS into panelSettings on every variant so
 * users can cross-enable panels, which makes `shouldCreatePanel(key)`
 * (which just checks `key in panelSettings`) true everywhere. Auto-refresh
 * paths that fan out a fetch must instead gate on the variant defaults —
 * otherwise variants whose backend doesn't seed the panel's bootstrap key
 * (e.g. tech-readiness on commodity/finance/energy) blow their 5s fetch
 * budget on a key that will never populate.
 */
export function isPanelInVariantDefaults(key: string): boolean {
  return (VARIANT_DEFAULTS[SITE_VARIANT] ?? []).includes(key);
}

// ============================================
// VARIANT-AWARE EXPORTS
// ============================================
export const DEFAULT_PANELS: Record<string, PanelConfig> = Object.fromEntries(
  (VARIANT_DEFAULTS[SITE_VARIANT] ?? VARIANT_DEFAULTS['full'] ?? []).map(key =>
    [key, getEffectivePanelConfig(key, SITE_VARIANT)]
  )
);

export const DEFAULT_MAP_LAYERS = SITE_VARIANT === 'tech'
    ? TECH_MAP_LAYERS
    : SITE_VARIANT === 'finance'
      ? FINANCE_MAP_LAYERS
      : SITE_VARIANT === 'commodity'
        ? COMMODITY_MAP_LAYERS
        : SITE_VARIANT === 'energy'
          ? ENERGY_MAP_LAYERS
          : FULL_MAP_LAYERS;

export const MOBILE_DEFAULT_MAP_LAYERS = SITE_VARIANT === 'tech'
    ? TECH_MOBILE_MAP_LAYERS
    : SITE_VARIANT === 'finance'
      ? FINANCE_MOBILE_MAP_LAYERS
      : SITE_VARIANT === 'commodity'
        ? COMMODITY_MOBILE_MAP_LAYERS
        : SITE_VARIANT === 'energy'
          ? ENERGY_MOBILE_MAP_LAYERS
          : FULL_MOBILE_MAP_LAYERS;

/** Maps map-layer toggle keys to their data-freshness source IDs (single source of truth). */
export const LAYER_TO_SOURCE: Partial<Record<keyof MapLayers, DataSourceId[]>> = {
  military: ['adsb'],
  ais: ['ais'],
  natural: ['usgs'],
  weather: ['weather'],
  protests: ['gdelt_doc'],
  ucdpEvents: ['ucdp_events'],
  displacement: ['unhcr'],
  climate: ['climate'],
  sanctions: ['sanctions_pressure'],
  radiationWatch: ['radiation'],
};

// ============================================
// PANEL CATEGORY MAP
// ============================================
// Maps category keys to panel keys. Only categories with at least one
// matching panel in the user's active panel settings are shown.
export const PANEL_CATEGORY_MAP: Record<string, { labelKey: string; panelKeys: string[]; variants?: string[] }> = {
  // All variants — essential panels
  core: {
    labelKey: 'header.panelCatCore',
    panelKeys: ['map', 'live-news', 'live-webcams', 'pan', 'pan-deals', 'insights', 'strategic-posture'],
  },

  // Full (geopolitical) variant
  intelligence: {
    labelKey: 'header.panelCatIntelligence',
    panelKeys: ['cii', 'strategic-risk', 'intel', 'gdelt-intel', 'cascade',],
  },
  correlation: {
    labelKey: 'header.panelCatCorrelation',
    panelKeys: ['military-correlation', 'escalation-correlation', 'economic-correlation', 'disaster-correlation'],
  },
  regionalNews: {
    labelKey: 'header.panelCatRegionalNews',
    panelKeys: ['politics', 'us', 'europe', 'middleeast', 'africa', 'latam', 'asia'],
  },
  marketsFinance: {
    labelKey: 'header.panelCatMarketsFinance',
    panelKeys: [ 'pipeline-status', 'storage-facility-map', 'sanctions-pressure', 'finance', 'stablecoins', 'crypto',],
  },
  topical: {
    labelKey: 'header.panelCatTopical',
    panelKeys: ['energy', 'gov', 'thinktanks', 'tech', 'ai', 'layoffs'],
  },
  dataTracking: {
    labelKey: 'header.panelCatDataTracking',
    panelKeys: ['monitors', 'satellite-fires', 'ucdp-events', 'displacement', 'climate', 'population-exposure', 'security-advisories', 'exploited-vulns', 'space-weather', 'disease-outbreaks', 'radiation-watch', 'world-clock', 'tech-readiness'],
  },

  // Tech variant
  techAi: {
    labelKey: 'header.panelCatTechAi',
    panelKeys: ['ai', 'tech', 'hardware', 'cloud', 'dev', 'github', 'producthunt', 'events', 'service-status', 'tech-readiness'],
  },
  startupsVc: {
    labelKey: 'header.panelCatStartupsVc',
    panelKeys: ['startups', 'vcblogs', 'regionalStartups', 'unicorns', 'accelerators', 'funding', 'ipo'],
  },
  securityPolicy: {
    labelKey: 'header.panelCatSecurityPolicy',
    panelKeys: ['security', 'exploited-vulns', 'policy', 'ai-regulation'],
  },
  techMarkets: {
    labelKey: 'header.panelCatMarkets',
    panelKeys: [ 'finance', 'crypto', 'sanctions-pressure', 'stablecoins', 'layoffs', 'monitors', 'world-clock'],
  },

  // Finance variant
  finMarkets: {
    labelKey: 'header.panelCatMarkets',
    panelKeys: [ 'markets-news', 'analysis',],
  },
  fixedIncomeFx: {
    labelKey: 'header.panelCatFixedIncomeFx',
    panelKeys: ['forex', 'fx-rates', 'bonds', 'yield-curve', 'cot-positioning'],
  },
  finCommodities: {
    labelKey: 'header.panelCatCommodities',
    panelKeys: [ 'commodities-news'],
  },
  cryptoDigital: {
    labelKey: 'header.panelCatCryptoDigital',
    panelKeys: ['crypto', 'crypto-heatmap', 'defi-tokens', 'ai-tokens', 'other-tokens', 'crypto-news', 'stablecoins', 'fintech'],
  },
  centralBanksEcon: {
    labelKey: 'header.panelCatCentralBanks',
    panelKeys: ['centralbanks', 'sanctions-pressure', 'economic-news'],
  },
  dealsInstitutional: {
    labelKey: 'header.panelCatDeals',
    panelKeys: ['ipo', 'derivatives', 'institutional', 'fin-regulation'],
  },
  gulfMena: {
    labelKey: 'header.panelCatGulfMena',
    panelKeys: [ 'gcc-investments', 'gccNews', 'monitors', 'world-clock'],
    variants: ['finance'],
  },

  // Commodity variant
  commodityPrices: {
    labelKey: 'header.panelCatCommodityPrices',
    panelKeys: [ 'gold-silver', 'energy', 'base-metals', 'critical-minerals', 'fx-rates', 'gas-storage', 'fao-food-price-index',],
  },
  miningIndustry: {
    labelKey: 'header.panelCatMining',
    panelKeys: ['commodity-news', 'mining-news', 'mining-companies', 'commodity-regulation'],
  },
  commodityEcon: {
    labelKey: 'header.panelCatCommodityEcon',
    panelKeys: [ 'sanctions-pressure', 'gcc-investments', 'finance', 'world-clock', 'monitors'],
    variants: ['commodity'],
  },
};

// Monitor palette — fixed category colors persisted to localStorage (not theme-dependent)
export const MONITOR_COLORS = [
  '#44ff88',
  '#ff8844',
  '#4488ff',
  '#ff44ff',
  '#ffff44',
  '#ff4444',
  '#44ffff',
  '#88ff44',
  '#ff88ff',
  '#88ffff',
];

export const STORAGE_KEYS = {
  panels: 'worldmonitor-panels',
  monitors: 'worldmonitor-monitors',
  mapLayers: 'worldmonitor-layers',
  disabledFeeds: 'worldmonitor-disabled-feeds',
} as const;
