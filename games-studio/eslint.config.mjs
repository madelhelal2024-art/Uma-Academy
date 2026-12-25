import ts from "typescript-eslint";
export default [
  { files: ["**/*.{ts,tsx}"] },
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "prefer-const": "off",
      "no-empty": "off",
      "no-control-regex": "off",
    },
  },
];
