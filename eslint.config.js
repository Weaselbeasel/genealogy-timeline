/* Lint rules for the app (src/js), the tests and the service worker. Run with `npm run lint`; CI runs it too.

   The files in src/js are joined into one scope by tools/build.py, so a name declared at the top of one file is
   visible in the others. ESLint lints them one at a time, so the top-level names of every file are collected here
   and declared as shared globals. That keeps no-undef useful: a misspelt or deleted name is still caught. */
const fs = require('fs');
const path = require('path');
const espree = require('espree');
const js = require('@eslint/js');
const globals = require('globals');

const SCRIPT_DIR = path.join(__dirname, 'src', 'js');
const PARSER_OPTIONS = { ecmaVersion: 2022, sourceType: 'script' };

/** Every name declared at the top level of a src/js file. */
function sharedNames() {
  const names = {};
  for (const file of fs.readdirSync(SCRIPT_DIR).filter(name => name.endsWith('.js'))) {
    const ast = espree.parse(fs.readFileSync(path.join(SCRIPT_DIR, file), 'utf8'), PARSER_OPTIONS);
    for (const node of ast.body) {
      if ((node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id)
        names[node.id.name] = 'writable';
      if (node.type === 'VariableDeclaration')
        node.declarations.forEach(d => {
          if (d.id.type === 'Identifier') names[d.id.name] = 'writable';
        });
    }
  }
  return names;
}

/** Short names allowed at the top level: the DOM query helpers and the view-settings object. */
const SHORT_NAMES_ALLOWED = new Set(['$', '$$', 'UI']);
const MIN_TOP_LEVEL_NAME = 3;
const MIN_PARAMETER_NAME = 2;

/* A local rule: names that the rest of the app sees (top-level declarations, and the parameters of top-level
   functions) must say what they are. Short names are fine inside small callbacks such as `n => n.id`. */
const localPlugin = {
  rules: {
    'descriptive-names': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        const report = (node, name, what, min) => {
          if (!SHORT_NAMES_ALLOWED.has(name) && name.length < min)
            context.report({ node, message: `${what} '${name}' is too short to say what it is.` });
        };
        const checkParams = fn =>
          fn.params.forEach(param => {
            const id = param.type === 'AssignmentPattern' ? param.left : param;
            if (id.type === 'Identifier') report(id, id.name, 'Parameter', MIN_PARAMETER_NAME);
          });
        return {
          'Program > FunctionDeclaration'(node) {
            report(node.id, node.id.name, 'Function', MIN_TOP_LEVEL_NAME);
            checkParams(node);
          },
          'Program > VariableDeclaration > VariableDeclarator'(node) {
            if (node.id.type !== 'Identifier') return;
            report(node.id, node.id.name, 'Name', MIN_TOP_LEVEL_NAME);
            if (node.init && /FunctionExpression$/.test(node.init.type)) checkParams(node.init);
          },
        };
      },
    },
  },
};

module.exports = [
  { ignores: ['index.html', 'dist/**', 'node_modules/**', 'tests/fixtures/**'] },
  js.configs.recommended,
  {
    files: ['src/js/**/*.js'],
    plugins: { local: localPlugin },
    languageOptions: { ...PARSER_OPTIONS, globals: { ...globals.browser, ...sharedNames() } },
    rules: {
      'local/descriptive-names': 'error',
      /* Name numbers that mean something; 0, 1, -1 and 2 (halves, pairs) are clear on their own. Numbers in a
         const declaration or an object of settings are already named. */
      'no-magic-numbers': ['error', { ignore: [-1, 0, 1, 2], ignoreArrayIndexes: true, ignoreDefaultValues: true }],
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-redeclare': ['error', { builtinGlobals: false }],
      'no-self-assign': 'error',
      'no-constant-condition': ['error', { checkLoops: false }],
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      complexity: ['warn', 20],
      'max-statements-per-line': ['error', { max: 1 }],
    },
  },
  {
    files: ['tests/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } },
    rules: { 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] },
  },
  {
    files: ['sw.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: globals.serviceworker },
  },
];
