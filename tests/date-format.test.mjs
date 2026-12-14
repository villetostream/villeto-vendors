import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Resolve the application's TypeScript alias for Node's built-in test runner.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/types') {
      return { url: new URL('../lib/types/index.ts', import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { formatDate, formatDateTime } = await import('../lib/utils/format.ts');

for (const timezone of ['America/Chicago', 'UTC', 'Asia/Tokyo']) {
  test(`calendar dates retain their day in ${timezone}`, () => {
    const previous = process.env.TZ;
    process.env.TZ = timezone;
    try {
      assert.equal(formatDate('2026-12-14'), '14/12/2026');
      assert.equal(formatDate('2027-01-01'), '01/01/2027');
      assert.equal(formatDate('2028-02-29'), '29/02/2028');
      assert.equal(formatDate('2026-03-08'), '08/03/2026');
      assert.equal(formatDate('invalid'), '—');
      assert.equal(formatDate(null), '—');
      const timestamp = '2026-12-14T00:30:00Z';
      const local = new Date(timestamp).toLocaleDateString('en-GB', {
        day: '2-digit', month: '2-digit', year: 'numeric',
      });
      assert.equal(formatDate(timestamp), local);
      assert.ok(formatDateTime(timestamp).startsWith(local));
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
}
