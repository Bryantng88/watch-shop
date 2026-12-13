const shared = require('../../tailwind.config.js');
module.exports = {
  ...shared,
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}', './ops/database/operator-ui.tsx'],
};
