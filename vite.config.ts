import adapter from '@sveltejs/adapter-vercel';
import devtoolsJson from 'vite-plugin-devtools-json';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [tailwindcss(), sveltekit({ adapter: adapter() }), devtoolsJson()],
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}', 'tests/integration/**/*.{test,spec}.{js,ts}'],
        globals: true,
        environment: 'jsdom'
    }
});
