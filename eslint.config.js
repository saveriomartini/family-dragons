// Controllo statico del codice, ripreso da tb-maturite-ia.
// `pluginVue.configs['flat/recommended']` applica lo Style Guide ufficiale di
// Vue (priorità A, B e C).

import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'node_modules/**'] },

  js.configs.recommended,
  ...pluginVue.configs['flat/recommended'],

  {
    files: ['**/*.{js,vue}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.browser
    },
    rules: {
      'vue/multi-word-component-names': ['error', { ignores: ['App'] }],
      'vue/component-name-in-template-casing': ['error', 'PascalCase'],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // La formattazione la gestisce Prettier: evitiamo che i due strumenti
      // si contraddicano.
      'vue/singleline-html-element-content-newline': 'off',
      'vue/max-attributes-per-line': 'off'
    }
  },

  {
    // File di configurazione e test: eseguiti da Node, non dal browser.
    files: ['*.config.js', 'eslint.config.js', 'tests/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
]
