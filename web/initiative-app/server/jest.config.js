module.exports = {
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: "server/tsconfig.json"
      }
    ],
    "^.+\\.md?$": "markdown-loader-jest"
  },
  testEnvironment: "node",
  // The first MongoDB test run may need to download its temporary binary.
  testTimeout: 60000,
  testRegex: "(/__tests__/.*|(\\.|/)(test|spec))\\.(jsx?|tsx?)$",
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"]
};
