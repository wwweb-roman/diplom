import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // В проекте компонент и его styled-обёртка экспортируются из одного файла (styled-components).
    // Для таких файлов правило Fast Refresh про «только компоненты» не применяется.
    files: ['src/components/**/*.jsx', 'src/pages/**/*.jsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
