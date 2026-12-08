import assert from 'node:assert/strict';
import { test } from 'node:test';
import unlinkedDevices from './unlinkedDevices.js';

test('select all adds each available device once and preserves existing links', () => {
  const available = [{ id: 3 }, { id: 1 }, { id: 3 }, { id: 2 }];
  const linked = [{ id: 1 }, { id: 99 }];
  assert.deepEqual(unlinkedDevices(available, linked), [{ id: 3 }, { id: 2 }]);
  assert.deepEqual(unlinkedDevices(available, [...linked, { id: 2 }, { id: 3 }]), []);
  assert.deepEqual(unlinkedDevices([], linked), []);
});
