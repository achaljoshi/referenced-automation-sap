import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import { convertVbsToFeature } from '../../src';

/**
 * Drift guard for the converter's committed feature examples.
 *
 * Ported from the BDD suite's checks (features/steps/converter.ts) when sap's
 * features were removed in the feature relocation (2026-12-31): the converter
 * writes .feature files, and the two committed examples are the reference for
 * what it must keep writing. They live in tests/gui/generated/ as
 * NON-EXECUTED artefacts - no runner picks up .feature files under tests/ -
 * and the tests below regenerate each one from its committed recording, with
 * exactly the options the committed example was produced with, and compare
 * byte-for-byte. If the converter's feature output changes on purpose,
 * regenerate the artefacts with these options and commit the new text.
 */
const root = path.resolve(__dirname, '../..');
const artefact = (name: string) => fs.readFileSync(path.join(root, 'tests/gui/generated', name), 'utf8');
const recording = (name: string) => fs.readFileSync(path.join(root, 'examples', name), 'utf8');

test.describe('the committed generated feature examples (drift guard)', () => {
  test('the committed generated example is exactly what the converter writes (va01_logged_on)', () => {
    const regenerated = convertVbsToFeature(recording('va01_logged_on.vbs'), {
      testName: 'recorded: va01_logged_on',
      sourceName: 'examples/va01_logged_on.vbs',
      tag: '@sapgui-sample',
      expectStatus: 'has been saved',
      expectTitle: 'Standard Order: Overview',
    }).feature;
    expect(artefact('va01_logged_on.feature')).toBe(regenerated);
  });

  test('the committed feature is exactly what the converter produces from the committed recording (drift guard D3)', () => {
    const regenerated = convertVbsToFeature(recording('va01_create_order.vbs'), {
      testName: 'recorded: va01_create_order',
      sourceName: 'examples/va01_create_order.vbs',
      tag: '@sapgui-sample',
      expectStatus: 'has been saved',
    }).feature;
    expect(artefact('va01_create_order.feature')).toBe(regenerated);
  });
});
