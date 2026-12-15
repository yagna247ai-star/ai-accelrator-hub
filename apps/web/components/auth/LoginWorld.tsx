/**
 * Decorative dotted map on the login page (left column on wide screens): gold streaks travel from learners' cities into the Hub (Hyderabad).
 * Hidden from screen readers; motion only when the visitor has not asked for reduced motion (see core.css).
 */
import { landDots, CITIES, HUB, project, arcPath } from '@/lib/ui/worldDots';

const DOTS = landDots();
const ARCS = CITIES.map(c => ({ ...project(c.lon, c.lat), d: arcPath(c) }));
const HUB_AT = project(HUB.lon, HUB.lat);
const STEP = 0.45; // seconds between arcs; the cycle is CITIES.length × STEP

export function LoginWorld() {
  return (
    <svg className="login-world" viewBox="0 0 720 270" aria-hidden="true" focusable="false">
      <g className="login-dots">{DOTS.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={1.7} />)}</g>
      {ARCS.map((a, i) => <path key={`b${i}`} className="login-arc-base" d={a.d} />)}
      {ARCS.map((a, i) => <path key={`a${i}`} className="login-arc" d={a.d} pathLength={100} style={{ animationDelay: `${i * STEP}s` }} />)}
      {ARCS.map((a, i) => (
        <g key={`c${i}`}>
          <circle className="login-ping" cx={a.x} cy={a.y} r={3} style={{ animationDelay: `${i * STEP}s` }} />
          <circle className="login-city" cx={a.x} cy={a.y} r={2.2} />
        </g>
      ))}
      <circle className="login-hub-ring" cx={HUB_AT.x} cy={HUB_AT.y} r={5} />
      <circle className="login-hub-ring" cx={HUB_AT.x} cy={HUB_AT.y} r={5} style={{ animationDelay: '1.2s' }} />
      <circle className="login-hub" cx={HUB_AT.x} cy={HUB_AT.y} r={4.2} />
    </svg>
  );
}
