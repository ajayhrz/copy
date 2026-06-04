/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '**/tests/ai-engine.test.js',
  ],
  verbose: true,
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'text-summary'],
  coveragePathIgnorePatterns: ['/node_modules/', '/tests/'],
  // Separate projects for different environments
  projects: [
    {
      displayName: 'unit-node',
      testEnvironment: 'node',
      testMatch: ['**/tests/ai-engine.test.js'],
    },
    {
      displayName: 'unit-jsdom',
      testEnvironment: 'jsdom',
      testMatch: ['**/tests/markdown.test.js'],
    }
  ]
};
