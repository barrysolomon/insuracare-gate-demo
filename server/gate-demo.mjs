// The two changes the visual-gate demo ships (demo/VISUAL-GATE-DEMO.md), in one place so the
// committed path (scripts/demo/gate.mjs writes them into apps/web/v1/overrides.css on a branch)
// and the fast local path (DEMO_VISUAL_BUG=1 / DEMO_VISUAL_CHANGE=1 make the server append them
// to that file as it is served) can never drift apart.
//
//   bug     unintended: the quote form's action buttons lose their padding and drop shadow,
//           the kind of thing a "compact buttons" refactor ships by accident. Quote pages only.
//   change  intended: a "Paid up" badge on the dashboard's Active policies card. The one a
//           reviewer accepts as the new baseline. Dashboard only.

export const OVERRIDES_PATH = '/v1/overrides.css';

export const GATE_CHANGES = {
  bug: {
    env: 'DEMO_VISUAL_BUG',
    css: '.actions .btn{padding:7px 12px;box-shadow:none}',
  },
  change: {
    env: 'DEMO_VISUAL_CHANGE',
    css: '.stat:first-child .v::after{content:"Paid up";display:inline-block;margin-left:12px;vertical-align:5px;padding:4px 9px;font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;line-height:normal;background:var(--ok-bg);color:var(--ok);border:1.5px solid var(--ok)}',
  },
};

// One line per change, tagged so scripts/demo/gate.mjs can find and remove it again.
export const gateLine = (name) => `${GATE_CHANGES[name].css} /* gate-demo:${name} */`;

/** Names of the changes switched on through the environment. */
export function envChanges(env = process.env) {
  return Object.keys(GATE_CHANGES).filter((name) => /^(1|true|yes|on)$/i.test(env[GATE_CHANGES[name].env] || ''));
}

/** The overrides file as served: its own text plus any change switched on by env and not already in it. */
export function withEnvChanges(css, env = process.env) {
  const extra = envChanges(env).filter((name) => !css.includes(`gate-demo:${name}`)).map(gateLine);
  return extra.length ? `${css.replace(/\n?$/, '\n')}${extra.join('\n')}\n` : css;
}
