import type { ReactElement } from 'react'

const C = {
  sun: '#FFF4D2',
  core: '#FBCF63',
  sage: '#B9C27F',
  sageLt: '#D3D895',
  olive: '#7F8D45',
  forest: '#3F5C3A',
  deep: '#2B422E',
  orange: '#D8742C',
  orangeLt: '#F0A04A',
  ochre: '#D9A64F',
  brick: '#B6553A',
  brickDk: '#8C3D2A',
  brickLt: '#C96749',
  win: '#F7DFAB',
  wood: '#7A4E2D',
  woodLt: '#A8703F',
  shade: '#3A3320',
  cream: '#FBEBD0',
  red: '#D94F2B',
}

const LEAVES = [
  [-0.55, 0.32, -40],
  [-0.25, 0.58, -20],
  [0.1, 0.62, 5],
  [0.45, 0.5, 30],
  [0.7, 0.26, 50],
  [0.2, 0.3, 15],
  [-0.2, 0.25, -15],
]
const BLOOMS = [
  [-0.6, 0.22],
  [-0.3, 0.5],
  [0.05, 0.4],
  [0.4, 0.55],
  [0.7, 0.18],
  [0.2, 0.7],
  [-0.05, 0.15],
]
const PINKS = ['#E0485E', '#F38FA8', '#C8304A', '#FAC3CF']

type Tree = { x: number; y: number; c?: string; hi?: string }

const Sky = ({ a, b, c }: { a: string; b: string; c: string }) => (
  <>
    <rect width="96" height="84" fill={a} />
    <rect y="20" width="96" height="64" fill={b} />
    <rect y="33" width="96" height="51" fill={c} />
  </>
)

const Sun = ({ x = 78, y = 15 }: { x?: number; y?: number }) => (
  <g>
    <circle cx={x} cy={y} r="13" fill={C.sun} opacity=".4" />
    <circle cx={x} cy={y} r="8.5" fill={C.sun} opacity=".7" />
    <circle cx={x} cy={y} r="5.2" fill={C.core} />
  </g>
)

const Cloud = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M0 4h16a3 3 0 0 0-3-3 4 4 0 0 0-7-.5A3 3 0 0 0 0 4z"
    fill="#FFF8E8"
    opacity=".85"
  />
)

const Shadow = ({ x, y, len, w = 1 }: { x: number; y: number; len: number; w?: number }) => (
  <ellipse cx={x - len / 2} cy={y + w * 0.4} rx={len / 2 + 1} ry={w} fill={C.shade} opacity=".18" />
)

const Cypress = ({ x, y, h, c = C.forest, hi = C.olive }: Tree & { h: number }) => {
  const w = h * 0.2
  return (
    <g>
      <Shadow x={x} y={y} len={h * 0.85} w={0.8} />
      <path
        d={`M${x} ${y - h}C${x + w * 1.1} ${y - h * 0.6} ${x + w} ${y - h * 0.15} ${x + w * 0.55} ${y}H${x - w * 0.55}C${x - w} ${y - h * 0.15} ${x - w * 1.1} ${y - h * 0.6} ${x} ${y - h}Z`}
        fill={c}
      />
      <path
        d={`M${x} ${y - h}C${x + w * 1.1} ${y - h * 0.6} ${x + w} ${y - h * 0.15} ${x + w * 0.55} ${y}H${x + w * 0.1}C${x + w * 0.4} ${y - h * 0.3} ${x + w * 0.4} ${y - h * 0.6} ${x} ${y - h}Z`}
        fill={hi}
      />
    </g>
  )
}

const Leafy = ({ x, y, r, c = C.forest, hi = C.olive }: Tree & { r: number }) => {
  const cy = y - r * 1.55
  return (
    <g>
      <Shadow x={x} y={y} len={r * 3} w={r * 0.22} />
      <rect x={x - r * 0.09} y={y - r * 1.2} width={r * 0.18} height={r * 1.2} fill={C.wood} />
      <circle cx={x - r * 0.55} cy={cy + r * 0.2} r={r * 0.68} fill={c} />
      <circle cx={x + r * 0.55} cy={cy + r * 0.25} r={r * 0.65} fill={c} />
      <circle cx={x} cy={cy - r * 0.3} r={r * 0.78} fill={c} />
      <circle cx={x} cy={cy + r * 0.35} r={r * 0.7} fill={c} />
      <circle cx={x + r * 0.35} cy={cy - r * 0.4} r={r * 0.4} fill={hi} />
      <circle cx={x + r * 0.75} cy={cy + r * 0.15} r={r * 0.28} fill={hi} />
      <circle cx={x - r * 0.65} cy={cy + r * 0.45} r={r * 0.38} fill={C.deep} opacity=".35" />
    </g>
  )
}

const Shrub = ({
  x,
  y,
  r,
  c = C.olive,
  hi = C.sageLt,
  flowers = false,
}: Tree & { r: number; flowers?: boolean }) => (
  <g>
    <Shadow x={x} y={y} len={r * 2.2} w={r * 0.18} />
    <path d={`M${x - r} ${y}a${r} ${r * 0.9} 0 0 1 ${r * 2} 0z`} fill={c} />
    {LEAVES.map(([dx, dy, a], i) => (
      <ellipse
        key={i}
        cx={x + dx * r}
        cy={y - dy * r}
        rx={r * 0.08}
        ry={r * 0.2}
        transform={`rotate(${a} ${x + dx * r} ${y - dy * r})`}
        fill={hi}
      />
    ))}
    {flowers &&
      BLOOMS.map(([dx, dy], i) => (
        <circle
          key={i}
          cx={x + dx * r}
          cy={y - dy * r}
          r={Math.max(0.6, r * 0.09)}
          fill={PINKS[i % 4]}
        />
      ))}
  </g>
)

const Hedge = ({ x, y, w, h, n }: { x: number; y: number; w: number; h: number; n: number }) => (
  <g>
    <Shadow x={x + 2} y={y + h} len={w * 0.5} w={h * 0.2} />
    <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={C.forest} />
    <rect
      x={x + h * 0.3}
      y={y + h * 0.12}
      width={w - h * 0.6}
      height={h * 0.35}
      rx={h * 0.17}
      fill={C.olive}
    />
    {Array.from({ length: n }, (_, i) => (
      <circle
        key={i}
        cx={x + (i + 0.5) * (w / n)}
        cy={y + h * (0.25 + ((i * 5) % 4) * 0.15)}
        r={Math.max(0.55, h * 0.11)}
        fill={PINKS[i % 4]}
      />
    ))}
  </g>
)

const Building = ({
  x,
  y,
  w,
  h,
  rows,
  cols,
  c = C.brick,
  dk = C.brickDk,
  win = C.win,
}: {
  x: number
  y: number
  w: number
  h: number
  rows: number
  cols: number
  c?: string
  dk?: string
  win?: string
}) => {
  const gx = w / cols,
    gy = (h - 4) / rows
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={c} />
      <rect x={x} y={y} width={Math.min(2, w * 0.1)} height={h} fill={dk} opacity=".45" />
      <rect x={x - 0.6} y={y - 1.4} width={w + 1.2} height="1.4" fill={dk} />
      {Array.from({ length: rows * cols }, (_, i) => (
        <rect
          key={i}
          x={x + gx * (i % cols) + gx * 0.3}
          y={y + 2 + gy * Math.floor(i / cols) + gy * 0.2}
          width={gx * 0.42}
          height={gy * 0.5}
          fill={win}
        />
      ))}
    </g>
  )
}

const Lawn = () => (
  <>
    <Sky a="#F9DFA6" b="#FBE8BE" c="#FDF1D6" />
    <Sun />
    <Cloud x={12} y={13} />
    <Building x={20} y={37} w={22} h={13} rows={2} cols={5} c="#E1A784" dk="#C98D6A" win="#FAE7C4" />
    <Building x={44} y={31} w={7} h={19} rows={3} cols={1} c="#D99A76" dk="#C98D6A" win="#FAE7C4" />
    <Building x={53} y={39} w={24} h={11} rows={2} cols={6} c="#E1A784" dk="#C98D6A" win="#FAE7C4" />
    <path d="M0 50Q24 45 48 49T96 47V84H0Z" fill={C.sage} />
    <Cypress x={18} y={51} h={16} />
    <Cypress x={80} y={50} h={14} />
    <Leafy x={68} y={51} r={4} c={C.orange} hi={C.orangeLt} />
    <path d="M0 54Q48 49 96 53V84H0Z" fill="#D9DE93" />
    <path d="M30 53L16 84H32L40 52ZM56 52L62 84H78L64 52Z" fill="#E6E9AA" opacity=".7" />
    <path d="M62 84C60 72 46 66 51 54H54C52 66 68 72 76 84Z" fill="#F1DDA8" />
    <ellipse cx="40" cy="66.6" rx="10" ry="1.3" fill={C.shade} opacity=".2" />
    <rect x="41" y="57.5" width="1" height="9" fill={C.wood} />
    <rect x="52" y="57.5" width="1" height="9" fill={C.wood} />
    <rect x="40" y="58" width="14" height="1.3" fill={C.wood} />
    <rect x="40" y="60.2" width="14" height="1.3" fill={C.wood} />
    <rect x="39.5" y="62.4" width="15" height="1.5" fill={C.woodLt} />
    <Leafy x={9} y={62} r={11} />
    <Leafy x={88} y={63} r={11} c={C.olive} hi={C.sageLt} />
    <Shrub x={6} y={84} r={9} c={C.forest} hi={C.olive} />
    <Shrub x={92} y={84} r={8} />
    <Shrub x={30} y={84} r={4.5} c={C.ochre} hi="#EBC777" />
  </>
)

const Square = () => (
  <>
    <Sky a="#F6CFA0" b="#F9DDB5" c="#FBEACB" />
    <Sun />
    <Cloud x={8} y={10} s={0.9} />
    <Cypress x={4} y={54} h={24} />
    <Building x={6} y={33} w={84} h={21} rows={3} cols={12} />
    <Building x={37} y={23} w={22} h={31} rows={4} cols={3} c={C.brickLt} />
    <path d="M35.4 21.6L48 15.5L60.6 21.6Z" fill={C.brickDk} />
    <path d="M44 54V48.5a4 4 0 0 1 8 0V54Z" fill="#5A2A1E" />
    <rect y="54" width="96" height="30" fill="#C4634A" />
    <path d="M44 54H52L66 84H30Z" fill="#D27A5C" />
    <g stroke="#A64E39" strokeWidth=".5">
      {[57, 61, 66, 72, 79].map((y) => (
        <line key={y} x1="0" y1={y} x2="96" y2={y} />
      ))}
      {[-90, -54, -24, 24, 54, 90].map((d) => (
        <line key={d} x1={48 + d * 0.25} y1="54" x2={48 + d} y2="84" />
      ))}
    </g>
    {[14, 26, 66, 78].map((x) => (
      <Shrub key={x} x={x} y={55.5} r={2.6} c={C.forest} hi={C.olive} />
    ))}
    <Cypress x={92} y={56} h={22} />
    <Leafy x={78} y={72} r={9.5} c={C.orange} hi={C.orangeLt} />
    <Leafy x={14} y={66} r={5} c={C.ochre} hi="#EBC777" />
    <Shrub x={6} y={84} r={7} c={C.forest} hi={C.olive} />
  </>
)

const Library = () => (
  <>
    <Sky a="#9FC7DA" b="#BBD8E0" c="#EAE3C9" />
    <Sun />
    <Cloud x={10} y={9} />
    <rect x="2" y="36" width="12" height="22" fill="#C4AF8D" />
    <rect x="84" y="36" width="12" height="22" fill="#C4AF8D" />
    {[40, 48].map((y) => (
      <g key={y} fill="#6E5E4A">
        <rect x="3.5" y={y} width="9" height="3" />
        <rect x="85.5" y={y} width="9" height="3" />
      </g>
    ))}
    <rect x="14" y="24" width="70" height="34" fill="#D2BE9E" />
    <rect x="14" y="30" width="70" height="7" fill="#6E5E4A" />
    {Array.from({ length: 20 }, (_, i) => (
      <rect key={i} x={14 + i * 3.55} y="30" width="1.4" height="7" fill="#D9C6A5" />
    ))}
    <rect x="10" y="20" width="78" height="6" fill="#E3D1B0" />
    <rect x="12" y="26" width="74" height="1.6" fill="#9C886B" />
    <rect x="18" y="40" width="62.6" height="16" fill="#5E5040" />
    {Array.from({ length: 10 }, (_, i) => (
      <rect key={i} x={21.4 + i * 6} y="44" width="1.8" height="8" fill="#F2C46D" opacity=".85" />
    ))}
    {Array.from({ length: 11 }, (_, i) => (
      <g key={i}>
        <rect x={18 + i * 6} y="40" width="2.6" height="16" fill="#C8B391" />
        <rect x={19.3 + i * 6} y="40" width="1.3" height="16" fill="#E8D8B8" />
      </g>
    ))}
    {[
      [24, 50, '#EADBBE'],
      [20, 58, '#D6C4A3'],
      [16, 66, '#EADBBE'],
      [12, 74, '#D6C4A3'],
    ].map(([x, w, f], i) => (
      <rect key={i} x={x as number} y={56 + i * 2} width={w as number} height="2" fill={f as string} />
    ))}
    <rect y="64" width="96" height="20" fill={C.sage} />
    <path d="M30 64H66L80 84H16Z" fill="#E6D3AE" />
    <Cypress x={6} y={65} h={26} />
    <Cypress x={90} y={65} h={24} />
    <Leafy x={84} y={76} r={5} c={C.orange} hi={C.orangeLt} />
    <Leafy x={10} y={80} r={6} />
    <Shrub x={92} y={84} r={6} c={C.forest} hi={C.olive} />
  </>
)

const Cafe = () => {
  const n = 10
  return (
    <>
      <Sky a="#F3B867" b="#F6CB86" c="#F9DDA8" />
      <Sun />
      <Cloud x={8} y={12} s={0.9} />
      <Building x={62} y={31} w={30} h={19} rows={2} cols={6} c="#D99A72" dk="#C08060" win="#FBE3B8" />
      <Leafy x={8} y={51} r={7} />
      <Cypress x={58} y={51} h={18} />
      <Leafy x={91} y={52} r={6} c={C.orange} hi={C.orangeLt} />
      <rect y="49" width="96" height="5" fill={C.sage} />
      <rect y="54" width="96" height="30" fill="#E6BC7E" />
      <g stroke="#D4A262" strokeWidth=".5">
        {[58, 63, 69, 76].map((y) => (
          <line key={y} x1="0" y1={y} x2="96" y2={y} />
        ))}
      </g>
      <ellipse cx="12" cy="61" rx="12" ry="1.6" fill={C.shade} opacity=".2" />
      <rect x="18" y="36" width="34" height="24" fill="#F3DDB4" />
      <rect x="18" y="36" width="2" height="24" fill="#D9BC8E" />
      <rect x="22" y="40" width="26" height="8" fill="#5B3526" />
      <rect x="22" y="40" width="26" height="2.2" fill="#F2B45A" opacity=".45" />
      {[29, 41].map((x) => (
        <circle key={x} cx={x} cy="43.4" r=".9" fill="#FFD27A" />
      ))}
      <rect x="20" y="48" width="30" height="1.8" fill={C.woodLt} />
      {[26, 30, 42].map((x) => (
        <rect key={x} x={x} y="46.3" width="1.6" height="1.7" fill="#FFF6E6" />
      ))}
      <rect x="20" y="49.8" width="30" height="10.2" fill={C.brick} />
      <g stroke={C.brickDk} strokeWidth=".5">
        {[23, 26, 29, 32, 35, 38, 41, 44, 47].map((x) => (
          <line key={x} x1={x} y1="50" x2={x} y2="60" />
        ))}
      </g>
      <rect x="15" y="28.5" width="40" height="2.2" fill={C.brickDk} />
      {Array.from({ length: n }, (_, i) => {
        const f = i % 2 ? C.cream : C.red,
          t = 16 + i * 3.8,
          b = 13 + i * 4.4
        return (
          <g key={i} fill={f}>
            <path d={`M${t} 30.7H${t + 3.8}L${b + 4.4} 37H${b}Z`} />
            <circle cx={b + 2.2} cy="37" r="2.2" />
          </g>
        )
      })}
      <ellipse cx="60" cy="67" rx="14" ry="2" fill={C.shade} opacity=".2" />
      <rect x="71.5" y="40" width="1" height="26" fill={C.wood} />
      <ellipse cx="72" cy="66" rx="3" ry=".6" fill={C.wood} />
      <path d="M60 47Q66 41 72 40Q78 41 84 47Z" fill={C.red} />
      <path d="M72 40L64 47H68ZM72 40L76 47H80Z" fill={C.cream} />
      {[62, 66, 70, 74, 78, 82].map((x, i) => (
        <circle key={x} cx={x} cy="47" r="2" fill={i % 2 ? C.cream : C.red} />
      ))}
      <circle cx="72" cy="39.6" r=".8" fill={C.wood} />
      <ellipse cx="72" cy="58" rx="7" ry="1.3" fill={C.cream} />
      {[69, 74].map((x) => (
        <rect key={x} x={x} y="55.8" width="1.6" height="1.8" fill="#FFF6E6" />
      ))}
      <g fill={C.wood}>
        <rect x="59" y="56" width="1" height="10" />
        <rect x="59" y="61" width="5" height="1" />
        <rect x="63" y="61" width=".8" height="5" />
        <rect x="84" y="56" width="1" height="10" />
        <rect x="80" y="61" width="5" height="1" />
        <rect x="80.2" y="61" width=".8" height="5" />
      </g>
      <Shrub x={4} y={84} r={8} c={C.forest} hi={C.olive} />
      <Shadow x={84} y={84} len={8} w={1.2} />
      <rect x="84" y="76" width="12" height="8" fill={C.brick} />
      <rect x="84" y="76" width="1.5" height="8" fill={C.brickDk} />
      <Shrub x={90} y={76} r={6} />
    </>
  )
}

const Garden = () => (
  <>
    <Sky a="#F8D3A6" b="#FADFB8" c="#FCEBCB" />
    <Sun />
    <Cloud x={10} y={11} />
    <rect y="44" width="96" height="40" fill={C.sageLt} />
    {[
      [8, 18],
      [20, 20],
      [30, 15],
      [70, 17],
      [80, 21],
      [91, 16],
    ].map(([x, h]) => (
      <Cypress key={x} x={x} y={45} h={h} />
    ))}
    <Leafy x={38} y={45} r={4.5} c={C.olive} hi={C.sageLt} />
    <Leafy x={60} y={45} r={4} c={C.orange} hi={C.orangeLt} />
    <path d="M0 60Q48 54 96 60V84H0Z" fill={C.sage} />
    <path
      d="M30 84C34 72 60 70 52 58C46 50 42 48 46 44H51C51 48 60 52 62 58C66 70 50 74 62 84Z"
      fill="#EAC68C"
    />
    <path
      d="M30 84C34 72 60 70 52 58C46 50 42 48 46 44H47.5C44 48 48 51 54 58C61 70 36 72 33 84Z"
      fill="#D9A96B"
      opacity=".6"
    />
    <rect x="44" y="38" width="1" height="7" fill={C.brick} />
    <rect x="52.5" y="38" width="1" height="7" fill={C.brick} />
    <path d="M44.5 39a4.25 4.25 0 0 1 8.5 0" fill="none" stroke={C.brick} strokeWidth="1.2" />
    {[
      [45, 37],
      [47, 35.2],
      [49.5, 34.8],
      [52, 36.4],
    ].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r=".8" fill={PINKS[i % 4]} />
    ))}
    <Hedge x={20} y={47} w={22} h={4} n={9} />
    <Hedge x={56} y={47} w={26} h={4} n={10} />
    <Hedge x={8} y={54} w={30} h={6} n={10} />
    <Hedge x={64} y={56} w={32} h={6} n={11} />
    <Hedge x={0} y={66} w={28} h={8} n={9} />
    <Hedge x={66} y={70} w={30} h={8} n={9} />
    <Leafy x={8} y={52} r={6} c={C.orange} hi={C.orangeLt} />
    <Leafy x={88} y={56} r={7} />
    <Shrub x={6} y={84} r={9} c={C.forest} hi={C.olive} flowers />
    <Shrub x={92} y={84} r={8} c={C.forest} hi={C.olive} flowers />
  </>
)

const SCENES: Record<string, () => ReactElement> = {
  lawn: Lawn,
  square: Square,
  library: Library,
  cafe: Cafe,
  garden: Garden,
}

export function Scenery({ id }: { id: string }) {
  const Scene = Object.prototype.hasOwnProperty.call(SCENES, id) ? SCENES[id] : Lawn
  return (
    <svg
      viewBox="0 0 96 84"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block' }}
    >
      <Scene />
    </svg>
  )
}
