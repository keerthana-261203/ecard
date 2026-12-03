import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
const workspaceEnvPath=fileURLToPath(new URL('../../../.env',import.meta.url));
dotenv.config({path:workspaceEnvPath});
export {workspaceEnvPath};
