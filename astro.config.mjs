import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  srcDir: './src/web',
  output: 'server',
  adapter: cloudflare(),
  devToolbar: { enabled: false },
});
