/** The 1080 x 1080 "level complete" picture (docs/MILESTONE_FEED_SPEC.md AC-8): first name, level, title and journey only. */
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const latin = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, ''); // the built-in image font is Latin only

export type CardData = { firstName: string; levelIdx: number; levelTitle: string; journey: string; title: string | null };

export function cardElement(card: CardData) {
  const name = latin(card.firstName).trim() || 'Learner';
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 80, background: 'linear-gradient(135deg,#1e3a8a 0%,#2563eb 60%,#7c3aed 100%)', color: '#fff' }}>
      <div style={{ display: 'flex', fontSize: 34, letterSpacing: 6, color: '#bfdbfe' }}>LEVEL COMPLETE</div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 200, fontWeight: 800, lineHeight: 1 }}>{`Level ${card.levelIdx}`}</div>
        <div style={{ display: 'flex', fontSize: 66, fontWeight: 700, marginTop: 24, lineHeight: 1.15 }}>{clip(latin(card.levelTitle), 70)}</div>
        <div style={{ display: 'flex', fontSize: 38, color: '#bfdbfe', marginTop: 18 }}>{clip(latin(card.journey), 60)}</div>
        {card.title && <div style={{ display: 'flex', marginTop: 36, fontSize: 40, background: 'rgba(255,255,255,0.18)', padding: '14px 30px', borderRadius: 40, alignSelf: 'flex-start' }}>{`Title unlocked: ${clip(latin(card.title), 40)}`}</div>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', fontSize: 52, fontWeight: 700 }}>{clip(name, 24)}</div>
        <div style={{ display: 'flex', fontSize: 30, color: '#bfdbfe' }}>AI Accelerator Hub</div>
      </div>
    </div>
  );
}
