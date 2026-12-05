// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC & Phillip Gear

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('README.md hero image URLs', () => {
  it('uses absolute raw.githubusercontent.com URLs for hero images', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    expect(readme).toContain(
      'https://raw.githubusercontent.com/pocketgull-app/pocketgull/main/docs/images/social/square-1080x1080.png'
    );
    expect(readme).toContain(
      'https://raw.githubusercontent.com/pocketgull-app/pocketgull/main/docs/images/social/github-og-1280x640.jpg'
    );
    expect(readme).not.toContain('gull_squadron_brand_banner.svg');
  });
});
