const { getConfig } = require('expo/config');
const { resolve } = require('node:path');

// In Node, read the public config the same way expo-constants does at build time.
exports.appName = () =>
  getConfig(resolve(__dirname, '..'), { isPublicConfig: true }).exp.name;
