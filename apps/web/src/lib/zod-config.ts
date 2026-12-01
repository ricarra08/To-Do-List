import { z } from 'zod';

// Zod checks whether it may compile parsers by calling `new Function`. The page's CSP forbids
// that and reports the attempt as a violation, so the check is switched off before any parse.
z.config({ jitless: true });
