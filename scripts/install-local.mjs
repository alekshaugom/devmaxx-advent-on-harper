// Harper 5.4.3's installer treats an existing global boot file as an existing
// install even when ROOTPATH selects a new directory. Limit the workaround to
// this repository's empty instance; never overwrite an existing database.
import { resolve } from 'node:path';
import { readdir } from 'node:fs/promises';
const root = resolve(import.meta.dirname, '../.harper');
if (process.env.ROOTPATH !== root) throw new Error('Local installer requires the repository-specific ROOTPATH.');
const entries = await readdir(resolve(root, 'database'));
if (entries.length) throw new Error('Refusing initialization: the local database directory is not empty.');
const installer = await import('../node_modules/harper/dist/utility/install/installer.js');
installer.setIgnoreExisting(true);
