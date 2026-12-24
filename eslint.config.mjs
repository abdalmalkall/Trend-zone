export default [
  {
    files: ["**/*.{jsx,js,mjs}"],
    languageOptions: {
      globals: Object.fromEntries(
        "console process Buffer window document location navigator localStorage sessionStorage fetch AbortController URL URLSearchParams setTimeout clearTimeout Event FormData TextEncoder crypto confirm innerWidth"
          .split(" ")
          .map((k) => [k, "readonly"]),
      ),
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-undef": "error",
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-const-assign": "error",
      "no-dupe-args": "error",
      "no-async-promise-executor": "error",
      "no-unsafe-finally": "error",
      "valid-typeof": "error",
    },
  },
];
