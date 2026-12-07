import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const distPath = (file: string) => resolve('dist', file);
export const distUrl = (file: string) => pathToFileURL(distPath(file)).href;
