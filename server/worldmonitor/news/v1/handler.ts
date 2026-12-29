import type { NewsServiceHandler } from '../../../../src/generated/server/worldmonitor/news/v1/service_server';
import { listFeedDigest } from './list-feed-digest';

export const newsHandler: NewsServiceHandler = {
  listFeedDigest,
};
