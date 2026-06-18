export const parseArgs = (argv) => {
  const args = { _: [] };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      args._.push(token);
      continue;
    }

    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      args[key] = true;
      continue;
    }

    args[key] = next;
    index += 1;
  }

  for (const [envKey, value] of Object.entries(process.env)) {
    if (!envKey.startsWith('npm_config_') || value == null || value === '') {
      continue;
    }
    const key = envKey.slice('npm_config_'.length).replace(/_/g, '-');
    if (key && args[key] == null && !['cache', 'globalconfig', 'init-module', 'local-prefix', 'location', 'node-gyp', 'prefix', 'user-agent', 'userconfig'].includes(key)) {
      args[key] = value;
    }
  }

  return args;
};

export const requireArg = (args, name) => {
  const value = args[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required argument --${name}`);
  }
  return value.trim();
};

export const parseBoolean = (value) => {
  if (value === true) return true;
  if (value === false || value == null) return false;
  return ['1', 'true', 'yes', 'y'].includes(String(value).trim().toLowerCase());
};
