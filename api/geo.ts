export const config = { runtime: 'edge' };

import { json, publicGet } from '../server/http';

/** Viewer country, used to pick the first map region. */
export default publicGet((request) => {
  const country = request.headers.get('cf-ipcountry');
  return json(request, { country: country && country !== 'T1' ? country : 'XX' }, 200, 'private, max-age=300');
});
