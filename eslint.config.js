import tseslint from 'typescript-eslint';
export default tseslint.config(
  { ignores: ['dist', '.astro', '.wrangler', 'node_modules', 'tmp', 'shots', 'test-results'] },
  ...tseslint.configs.recommended,
  { files: ['**/*.{ts,tsx,mjs}'], rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
);
