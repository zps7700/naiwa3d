export default [
  {
    files: ["src/**/*.js"],
    ignores: ["src/vendor/**"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module" },
    rules: {
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: ["warn", "smart"],
    },
  },
];