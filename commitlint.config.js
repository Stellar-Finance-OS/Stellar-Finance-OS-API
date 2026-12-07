// Enforces Conventional Commits (https://www.conventionalcommits.org) on every commit message.
// Run by the Husky commit-msg hook; see CONTRIBUTING.md.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Warn (don't fail) on scopes outside the packages and apps in this repo.
    'scope-enum': [
      1,
      'always',
      [
        'api',
        'indexer',
        'worker',
        'db',
        'stellar',
        'matching',
        'trust',
        'shared',
        'config',
        'github',
        'deps',
        'adr',
        'docs',
      ],
    ],
  },
};
