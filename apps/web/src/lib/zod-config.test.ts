import { expect, it } from 'vitest';
import { z } from 'zod';
import './zod-config';

it('turns off the eval probe that the page CSP would report as a violation', () => {
  expect(z.config().jitless).toBe(true);
});
