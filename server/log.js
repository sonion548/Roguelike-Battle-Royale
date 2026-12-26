// One JSON object per line in production (searchable in the host's log view), readable text locally.
export function makeLogger({ production = false, quiet = false } = {}) {
  const write = (level, msg, extra) => {
    if (quiet && level !== 'error') return;
    const fields = {};
    for (const [k, v] of Object.entries(extra || {})) {
      fields[k] = v instanceof Error ? v.stack || v.message : v;
    }
    const line = production
      ? JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields })
      : `[${level}] ${msg}${Object.keys(fields).length ? ' ' + JSON.stringify(fields) : ''}`;
    (level === 'info' ? console.log : console.error)(line);
  };
  return {
    info: (msg, extra) => write('info', msg, extra),
    warn: (msg, extra) => write('warn', msg, extra),
    error: (msg, extra) => write('error', msg, extra),
  };
}
