import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // react-three-fiber does not follow React-DOM semantics.
    //
    // `useFrame` is a render-loop callback that runs ~60x a second OUTSIDE
    // React's render phase, and the Three.js scene graph it drives is a mutable
    // object tree by design. Imperatively writing `camera.position.x` there is
    // the documented way to animate a camera.
    //
    // `react-hooks/immutability` assumes mutating a hook's return value is a
    // bug. Satisfying it here would mean pushing camera coordinates through
    // useState sixty times a second — a re-render per frame, which is precisely
    // what r3f exists to avoid. The rule is wrong for this directory, so it is
    // switched off here and nowhere else.
    files: ['src/three/**/*.{ts,tsx}'],
    rules: {
      'react-hooks/immutability': 'off',
    },
  },
  {
    // The server is Node, not a browser: `process`, `Buffer`, `console`.
    files: ['server/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },
  globalIgnores(['dist', 'dist-server']),
])
