/**
 * The picture at the top of a challenge card.
 *
 * A host's own cover image (Microsite → Cover image URL) wins. Without one, the card gets
 * an illustration chosen from the challenge's sector, so a wall of cards reads at a glance
 * — mobility looks like a road, agriculture like a field — instead of six red rectangles.
 * Pure SVG: no network, no layout shift, crisp at any width.
 */

export type ThumbTheme =
  | 'mobility'
  | 'climate'
  | 'agri'
  | 'ai'
  | 'finance'
  | 'health'
  | 'circular'
  | 'social'
  | 'idea'

const RULES: Array<[RegExp, ThumbTheme]> = [
  [/insur|\bai\b|artificial|data|intelligence|cyber|software|digital/i, 'ai'],
  [/mobility|automotive|vehicle|\bev\b|transport|aero|space/i, 'mobility'],
  [/agri|farm|crop|food|dairy/i, 'agri'],
  [/health|clinic|medic|pharma|hospital/i, 'health'],
  [/sustainab|circular|waste|consumption|recycl/i, 'circular'],
  [/climate|clean|energy|power|solar|grid|transco|genco/i, 'climate'],
  [/fintech|bank|financ|payment|insur/i, 'finance'],
  [/social|impact|inclusi|community|ngo/i, 'social'],
  [/educat|universit|campus|open innovation|hackathon/i, 'idea'],
]

/**
 * Sources in priority order (the challenge's own name and sector before its host's):
 * the first source that says anything recognisable decides.
 */
export function thumbTheme(...sources: Array<string | null | undefined>): ThumbTheme {
  for (const text of sources) {
    if (!text) continue
    const hit = RULES.find(([re]) => re.test(text))
    if (hit) return hit[1]
  }
  return 'idea'
}

/** Cheap stable hash, so two cards of the same theme need not look identical. */
export function thumbVariant(key: string): 0 | 1 {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0
  return (Math.abs(h) % 2) as 0 | 1
}

/** Background per theme: [deep, mid, glow]. Warm T-Hub tones, with a hint of the sector. */
const PALETTE: Record<ThumbTheme, [string, string, string]> = {
  mobility: ['#1a0b0a', '#b3261e', '#ff6a3d'],
  climate: ['#06201a', '#0f766e', '#ffb347'],
  agri: ['#0f1f08', '#4d7c0f', '#fbbf24'],
  ai: ['#0d0b1f', '#3730a3', '#f03430'],
  finance: ['#1a1205', '#a16207', '#ff6a3d'],
  health: ['#1f0710', '#be123c', '#fda4af'],
  circular: ['#04211c', '#047857', '#ef4823'],
  social: ['#1f0a05', '#c2410c', '#fde68a'],
  idea: ['#111111', '#f03430', '#ffb347'],
}

const W = 'rgba(255,255,255,'

function Scene({ theme }: { theme: ThumbTheme }) {
  switch (theme) {
    case 'mobility':
      return (
        <g>
          <path d="M150 160 L188 70 L212 70 L250 160 Z" fill={`${W}0.14)`} />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={198 - i * 0.6} y={80 + i * 20} width={4 + i * 1.2} height={8 + i * 3} rx="1.5" fill={`${W}0.75)`} />
          ))}
          <circle cx="200" cy="62" r="20" fill={`${W}0.18)`} />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={36 + i * 18} y={92 + i * 14} width={70 - i * 12} height="3" rx="1.5" fill={`${W}0.35)`} />
          ))}
          {/* car */}
          <g transform="translate(262 104)">
            <path d="M6 22 Q10 6 30 4 L58 4 Q74 6 82 22 L90 24 Q94 26 94 32 L94 38 L0 38 L0 30 Q0 24 6 22 Z" fill={`${W}0.92)`} />
            <path d="M24 10 L56 10 Q66 12 70 22 L18 22 Q20 12 24 10 Z" fill="rgba(0,0,0,0.28)" />
            <circle cx="22" cy="40" r="9" fill="#111" stroke={`${W}0.9)`} strokeWidth="3" />
            <circle cx="72" cy="40" r="9" fill="#111" stroke={`${W}0.9)`} strokeWidth="3" />
          </g>
          {/* pin */}
          <g transform="translate(96 28)">
            <path d="M16 0 C26 0 32 8 32 16 C32 28 16 44 16 44 C16 44 0 28 0 16 C0 8 6 0 16 0 Z" fill={`${W}0.9)`} />
            <circle cx="16" cy="16" r="6" fill="rgba(0,0,0,0.35)" />
          </g>
        </g>
      )
    case 'climate':
      return (
        <g>
          <circle cx="318" cy="46" r="24" fill={`${W}0.85)`} />
          <circle cx="318" cy="46" r="36" fill={`${W}0.12)`} />
          <path d="M0 132 Q90 92 190 126 T400 112 L400 160 L0 160 Z" fill={`${W}0.16)`} />
          <path d="M0 146 Q120 118 240 142 T400 134 L400 160 L0 160 Z" fill={`${W}0.24)`} />
          {[
            [120, 58, 1],
            [196, 74, 0.8],
          ].map(([x, y, s]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <rect x="-2.5" y="0" width="5" height="72" rx="2" fill={`${W}0.9)`} />
              {[0, 120, 240].map((a) => (
                <path key={a} d="M0 0 L-4 -36 Q0 -42 4 -36 Z" fill={`${W}0.9)`} transform={`rotate(${a + 15})`} />
              ))}
              <circle r="4.5" fill={`${W}1)`} />
            </g>
          ))}
          <path d="M40 70 q14 -22 34 -18 q-4 24 -34 18 Z" fill={`${W}0.7)`} />
          <path d="M40 70 L62 56" stroke="rgba(0,0,0,0.25)" strokeWidth="1.5" />
        </g>
      )
    case 'agri':
      return (
        <g>
          <circle cx="76" cy="44" r="20" fill={`${W}0.8)`} />
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              d={`M${-40 + i * 70} 160 Q${160 + i * 10} ${96 + i * 2} 420 ${92 + i * 9}`}
              stroke={`${W}${0.12 + i * 0.04})`}
              strokeWidth="5"
              fill="none"
            />
          ))}
          <g transform="translate(262 40)">
            <rect x="-2" y="18" width="4" height="62" rx="2" fill={`${W}0.95)`} />
            <path d="M0 40 Q-34 30 -38 4 Q-8 6 0 36 Z" fill={`${W}0.9)`} />
            <path d="M0 26 Q30 16 34 -10 Q6 -6 0 22 Z" fill={`${W}0.75)`} />
          </g>
          {[
            [330, 60],
            [350, 90],
            [310, 104],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill={`${W}0.7)`} />
          ))}
        </g>
      )
    case 'ai': {
      const nodes: Array<[number, number]> = [
        [60, 40], [60, 80], [60, 120],
        [140, 30], [140, 70], [140, 110], [140, 140],
        [220, 50], [220, 95], [220, 130],
      ]
      const edges: Array<[number, number]> = [
        [0, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6], [3, 7], [4, 7], [4, 8], [5, 8], [5, 9], [6, 9], [1, 3], [2, 4],
      ]
      return (
        <g>
          {edges.map(([a, b]) => (
            <line key={`${a}-${b}`} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke={`${W}0.3)`} strokeWidth="1.5" />
          ))}
          {nodes.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 6 : 4.5} fill={`${W}${i % 4 === 0 ? 1 : 0.7})`} />
          ))}
          <g transform="translate(286 30)">
            <path d="M40 0 L80 14 L80 50 Q80 86 40 104 Q0 86 0 50 L0 14 Z" fill={`${W}0.9)`} />
            <path d="M24 52 L36 64 L58 40" stroke="rgba(0,0,0,0.45)" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      )
    }
    case 'finance':
      return (
        <g>
          {[34, 56, 48, 78, 70, 100].map((h, i) => (
            <rect key={i} x={46 + i * 34} y={150 - h} width="22" height={h} rx="4" fill={`${W}${0.25 + i * 0.12})`} />
          ))}
          <path d="M44 112 L112 80 L160 92 L250 44" stroke={`${W}0.95)`} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M236 40 L254 42 L250 60" stroke={`${W}0.95)`} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {[
            [316, 60],
            [342, 84],
            [304, 104],
          ].map(([x, y], i) => (
            <g key={i}>
              <ellipse cx={x} cy={y} rx="22" ry="22" fill={`${W}0.88)`} />
              <ellipse cx={x} cy={y} rx="14" ry="14" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="2" />
              <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight="700" fill="rgba(0,0,0,0.45)">₹</text>
            </g>
          ))}
        </g>
      )
    case 'health':
      return (
        <g>
          <path
            d="M0 96 L96 96 L112 72 L128 122 L148 40 L168 132 L184 96 L400 96"
            stroke={`${W}0.95)`}
            strokeWidth="4"
            fill="none"
            strokeLinejoin="round"
          />
          <path d="M0 96 L400 96" stroke={`${W}0.12)`} strokeWidth="18" />
          <g transform="translate(278 34)">
            <rect x="0" y="0" width="76" height="76" rx="20" fill={`${W}0.9)`} />
            <path d="M38 18 L38 58 M18 38 L58 38" stroke="rgba(0,0,0,0.4)" strokeWidth="11" strokeLinecap="round" />
          </g>
        </g>
      )
    case 'circular':
      return (
        <g transform="translate(200 82)">
          <circle r="62" fill={`${W}0.08)`} />
          {[0, 120, 240].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <path d="M-14 -48 A50 50 0 0 1 42 -26" stroke={`${W}0.92)`} strokeWidth="10" fill="none" strokeLinecap="round" />
              <path d="M34 -42 L50 -22 L26 -16 Z" fill={`${W}0.92)`} />
            </g>
          ))}
          <path d="M-10 10 q8 -26 30 -24 q-2 26 -30 24 Z" fill={`${W}0.85)`} />
          <circle cx="-150" cy="-40" r="5" fill={`${W}0.5)`} />
          <circle cx="150" cy="40" r="7" fill={`${W}0.4)`} />
          <circle cx="132" cy="-46" r="4" fill={`${W}0.6)`} />
        </g>
      )
    case 'social':
      return (
        <g>
          {[
            [110, 92, 1],
            [200, 74, 1.25],
            [290, 92, 1],
          ].map(([x, y, s], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
              <circle cy="-26" r="14" fill={`${W}${i === 1 ? 0.95 : 0.7})`} />
              <path d="M-24 22 Q-24 -6 0 -6 Q24 -6 24 22 Z" fill={`${W}${i === 1 ? 0.95 : 0.7})`} />
            </g>
          ))}
          <path d="M132 120 Q200 150 268 120" stroke={`${W}0.5)`} strokeWidth="3" fill="none" strokeDasharray="2 7" strokeLinecap="round" />
          <g transform="translate(330 28) scale(0.9)">
            <path d="M18 32 C-6 16 2 -4 18 6 C34 -4 42 16 18 32 Z" fill={`${W}0.9)`} />
          </g>
        </g>
      )
    default:
      return (
        <g>
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d={`M${20 + i * 24} 160 L${20 + i * 24} ${120 - i * 6} L${130 + i * 10} ${120 - i * 6}`} stroke={`${W}0.22)`} strokeWidth="2" fill="none" />
          ))}
          <g transform="translate(200 24)">
            <path d="M0 0 C-30 0 -44 24 -36 46 C-31 60 -20 66 -18 80 L18 80 C20 66 31 60 36 46 C44 24 30 0 0 0 Z" fill={`${W}0.92)`} />
            <rect x="-16" y="86" width="32" height="8" rx="4" fill={`${W}0.8)`} />
            <rect x="-11" y="98" width="22" height="7" rx="3.5" fill={`${W}0.65)`} />
            <path d="M-8 60 L0 40 L8 60" stroke="rgba(0,0,0,0.3)" strokeWidth="3" fill="none" />
          </g>
          {[
            [140, 34],
            [262, 30],
            [120, 82],
            [282, 80],
          ].map(([x, y], i) => (
            <path key={i} d={`M${x} ${y - 8} L${x + 2} ${y - 2} L${x + 8} ${y} L${x + 2} ${y + 2} L${x} ${y + 8} L${x - 2} ${y + 2} L${x - 8} ${y} L${x - 2} ${y - 2} Z`} fill={`${W}0.8)`} />
          ))}
        </g>
      )
  }
}

export function ChallengeThumb({
  theme,
  cover,
  variant = 0,
  className = '',
}: {
  theme: ThumbTheme
  cover?: string | null
  variant?: 0 | 1
  className?: string
}) {
  if (cover) {
    return (
      <div className={`absolute inset-0 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-black/30" />
      </div>
    )
  }
  const [deep, mid, glow] = PALETTE[theme]
  const id = `th-${theme}-${variant}`
  return (
    <svg
      viewBox="0 0 400 160"
      preserveAspectRatio="xMidYMid slice"
      className={`absolute inset-0 size-full transition-transform duration-700 group-hover:scale-105 ${className}`}
      aria-hidden
    >
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={deep} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx={variant ? 0.15 : 0.85} cy="0.1" r="0.7">
          <stop offset="0" stopColor={glow} stopOpacity="0.75" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <pattern id={`${id}-dots`} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="rgba(255,255,255,0.12)" />
        </pattern>
      </defs>
      <rect width="400" height="160" fill={`url(#${id}-bg)`} />
      <rect width="400" height="160" fill={`url(#${id}-glow)`} />
      <rect width="400" height="160" fill={`url(#${id}-dots)`} />
      {/* Mirrored for variety — except scenes with a symbol (₹, ✓) that would read backwards. */}
      <g transform={variant && theme !== 'finance' && theme !== 'ai' ? 'translate(400 0) scale(-1 1)' : undefined}>
        <Scene theme={theme} />
      </g>
    </svg>
  )
}
