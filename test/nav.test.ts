import assert from 'node:assert';
import { test } from 'vitest';
import * as nav from '../src/screen/nav';

function screen(view: string, log: string[], state?: () => number) {
  return {
    view,
    show: () => log.push(`show ${view}`),
    key: () => true,
    save: state,
    restore: (saved: number | undefined) => log.push(`restore ${view} ${saved}`),
    leave: () => log.push(`leave ${view}`),
  };
}

const rootLog: string[] = [];
let tile = 7;

test('back pops the top command and restores the saved state beneath it', () => {
  const log = rootLog;
  nav.push(screen('browse', log, () => tile));
  nav.push(screen('detail', log, () => 3));
  tile = 0;
  nav.push(screen('player', log));
  assert.strictEqual(nav.top()?.view, 'player');
  assert.strictEqual(nav.back(), true);
  assert.strictEqual(nav.back(), true);
  assert.deepStrictEqual(log, [
    'show browse',
    'leave browse',
    'show detail',
    'leave detail',
    'show player',
    'leave player',
    'restore detail 3',
    'leave detail',
    'restore browse 7',
  ]);
  assert.strictEqual(nav.top()?.view, 'browse');
});

test('back at the root does nothing', () => {
  const log = rootLog;
  log.length = 0;
  assert.strictEqual(nav.back(), false);
  assert.strictEqual(nav.top()?.view, 'browse');
  nav.home();
  assert.deepStrictEqual(log, []);
});

test('home leaves everything above the root and restores it once', () => {
  const log: string[] = [];
  rootLog.length = 0;
  nav.push(screen('show', log));
  nav.push(screen('recap', log));
  nav.home();
  assert.deepStrictEqual(rootLog, ['leave browse', 'restore browse 0']);
  assert.deepStrictEqual(log, [
    'show show',
    'leave show',
    'show recap',
    'leave recap',
    'leave show',
  ]);
  assert.strictEqual(nav.top()?.view, 'browse');
});
