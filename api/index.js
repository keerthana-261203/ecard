import app from '../backend/src/server.js';
import {restoreRewrittenApiPath} from '../backend/src/services/vercelRoute.js';
export default function handler(req,res){restoreRewrittenApiPath(req);return app(req,res);}
