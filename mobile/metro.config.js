// Metro deve vedere anche ../src/shared (codice condiviso con il worker e la PWA, da non copiare) e
// ../src/common (la logica dei client condivisa con la webapp, dalla 0.28.0).
// Le dipendenze di quei file (per esempio zod, React e React Query) si risolvono sempre da mobile/node_modules:
// così l'app usa le sue versioni, anche se nella radice node_modules manca.
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedRoots = ["../src/shared", "../src/common"].map((p) => path.resolve(projectRoot, p));

const config = getDefaultConfig(projectRoot);
config.watchFolders = [...(config.watchFolders ?? []), ...sharedRoots];

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromShared = sharedRoots.some((root) => context.originModulePath.startsWith(root + path.sep));
  const isPackage = !moduleName.startsWith(".") && !path.isAbsolute(moduleName);
  const ctx = fromShared && isPackage ? { ...context, originModulePath: path.join(projectRoot, "package.json") } : context;
  return defaultResolve ? defaultResolve(ctx, moduleName, platform) : ctx.resolveRequest(ctx, moduleName, platform);
};

module.exports = config;
