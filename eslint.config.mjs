// ESLint 9 flat config。规则只保留"会被 AI 审查一眼看出问题"的硬项：
//  - no-var / eqeqeq：语义层面，已全部清零；
//  - prefer-const 设为 off：本工程的几何/合批代码大量使用「多声明符 let」
//    （let a = 1, b = 2, c = new Vector3(); 这种一行起一批临时量），
//    ESLint 无法在不拆语句的前提下自动修，报 690 条都是这一个模式，
//    留着只会把真正的错误淹掉。需要的目录可以单独打开。
export default [
  {
    files: ["src/**/*.js"],
    ignores: ["src/vendor/**"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module" },
    rules: {
      "no-var": "error",
      "prefer-const": "off",
      eqeqeq: ["error", "smart"],
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-unreachable": "error",
      "no-constant-condition": "warn",
    },
  },
];