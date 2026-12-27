// Development only: the server with the characters that nobody can pick yet (COMING_IDS) allowed.  PORT=3200 node tools/dev/coming.mjs
//   then: PORT=3200 CHAR=beastcaller node tools/dev/play.cjs <prefix> 120 0 30
import * as data from '../../shared/data/index.js';
import { makeCatalog } from '../../server/catalog.js';
import { startServer } from '../../server/index.js';

await startServer(undefined, { catalog: makeCatalog({ ...data, CHAR_IDS: [...data.CHAR_IDS, ...data.COMING_IDS] }) });
