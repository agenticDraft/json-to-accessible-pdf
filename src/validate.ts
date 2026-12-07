import { readFile } from 'node:fs/promises';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import schema from '../schema/resume.schema.json' with { type: 'json' };
import type { Resume } from './types.js';

export class ResumeValidationError extends Error {
  constructor(public readonly errors: string[]) {
    super(`Invalid resume content:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
    this.name = 'ResumeValidationError';
  }
}

const ajv = new Ajv2020({ allErrors: true });
addFormats.default(ajv);
const validate = ajv.compile(schema);

export function validateResume(data: unknown): Resume {
  if (!validate(data)) {
    throw new ResumeValidationError(
      (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`.trim()),
    );
  }
  return data as unknown as Resume;
}

export async function loadResume(path: string): Promise<Resume> {
  return validateResume(JSON.parse(await readFile(path, 'utf8')));
}
