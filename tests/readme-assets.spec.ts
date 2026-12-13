// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC & The PocketGull Project Authors

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('README.md hero image URLs', () => {
  it('uses absolute raw.githubusercontent.com URLs for optimized hero images', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    expect(readme).toContain(
      'https://raw.githubusercontent.com/pocketgull-app/pocketgull/main/docs/images/social/logo-320.png'
    );
    expect(readme).toContain(
      'https://raw.githubusercontent.com/pocketgull-app/pocketgull/main/docs/images/social/github-og-1280x640.jpg'
    );
    expect(fs.existsSync(path.resolve(process.cwd(), 'docs/images/social/logo-320.png'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'docs/images/social/github-og-1280x640.jpg'))).toBe(true);
    expect(readme).not.toContain('gull_squadron_brand_banner.svg');
  });
});
