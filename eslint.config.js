import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// 리플레이 결정성: 엔진·게임 로직에서는 Math.random과 실제 시각을 쓰지 않는다.
const determinism = {
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: '시드 난수(src/game/rng)를 쓰세요.' },
    { object: 'Date', property: 'now', message: '게임 틱 시간을 쓰세요.' },
    { object: 'performance', property: 'now', message: '게임 틱 시간을 쓰세요.' },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "NewExpression[callee.name='Date']",
      message: '게임 로직에서 실제 시각을 쓰지 마세요.',
    },
  ],
};

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'docs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/sim/**/*.ts', 'src/game/**/*.ts'],
    rules: determinism,
  },
);
