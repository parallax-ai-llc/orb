import cryptoConfig from '../../../../shared/crypto.json';

export { parseStringArray } from '../../../_shared/parse-string-array';

export const CRYPTO_META: Record<string, { name: string; symbol: string }> = cryptoConfig.meta;
