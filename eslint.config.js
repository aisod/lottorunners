import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] }, // apps/mobile: Expo app, own tsconfig
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    ignores: ["apps/mobile/**"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  { ...eslintPluginPrettier, ignores: ["apps/mobile/**"] },
  {
    files: ["apps/mobile/**/*.{js,jsx,ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "react-native", importNames: ["Alert", "ActionSheetIOS", "ToastAndroid"], message: "Use the in-app feedback components." }] }],
      "no-restricted-properties": ["error",
        { object: "Alert", property: "alert", message: "Use the in-app feedback components." },
        { object: "ActionSheetIOS", message: "Use the in-app feedback components." },
        { object: "ToastAndroid", message: "Use the in-app feedback components." },
      ],
    },
  },
);
