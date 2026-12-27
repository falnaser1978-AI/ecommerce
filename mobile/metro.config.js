// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// The design tokens live outside this folder (../design/tokens.json), shared with the web app.
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../design")];

module.exports = config;
