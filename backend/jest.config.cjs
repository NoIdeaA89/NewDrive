const { createDefaultPreset } = require('ts-jest');

module.exports = {
  ...createDefaultPreset({
    tsconfig: {
      ...require('./tsconfig.json').compilerOptions,
      module: 'CommonJS',
      moduleResolution: 'Node',
    },
  }),
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/src/tests/setup-env.ts'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  testMatch: ['<rootDir>/src/tests/**/*.test.ts'],
};
