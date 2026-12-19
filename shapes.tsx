import type { Topic } from './layout'
export const shapes = [
  '圆角矩形',
  '矩形',
  '椭圆',
  '胶囊',
  '菱形',
  '下划线',
  '圆形',
  '平行四边形',
  '六边形',
  '纵向六边形',
  '八边形',
  '右标签',
  '切角',
  '沙漏',
  '书签',
  '叠卡',
  '右箭头',
  '左箭头',
  '双横线',
  '云朵',
  '钻石',
  '心形',
  '水滴',
  '盾牌',
  '星形',
  '鱼身',
  '鱼尾',
]
function star() {
  return (
    Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        r = i % 2 ? 30 : 50
      return (i ? 'L' : 'M') + (50 + r * Math.cos(a)) + ',' + (50 + r * Math.sin(a))
    }).join(' ') + 'Z'
  )
}
const paths = [
  '',
  '',
  '',
  '',
  'M50 0L100 50 50 100 0 50Z',
  'M0 100H100',
  '',
  'M14 0H100L86 100H0Z',
  'M14 0H86L100 50 86 100H14L0 50Z',
  'M50 0L100 16V84L50 100 0 84V16Z',
  'M12 0H88L100 18V82L88 100H12L0 82V18Z',
  'M0 0H85L100 50 85 100H0Z',
  'M0 0H85L100 20V100H0Z',
  'M0 0H100L88 50 100 100H0L12 50Z',
  'M0 0H100V100H0L12 50Z',
  'M6 94V100H100V7H94 M0 0H94V94H0Z',
  'M0 17H81V0L100 50 81 100V83H0Z',
  'M100 17H19V0L0 50 19 100V83H100Z',
  'M0 0H100 M0 100H100',
  'M13 80Q-8 65 9 40Q8 10 32 17Q52 -12 68 15Q93 8 92 37Q111 71 87 82Q74 105 57 90Q33 109 13 80Z',
  'M14 0H86L100 32 50 100 0 32Z',
  'M50 100Q-18 39 9 10Q29 -10 50 15Q71 -10 91 10Q118 39 50 100Z',
  'M100 0V48A50 51 0 1 1 50 0Z',
  'M50 0L100 15Q100 88 50 100Q0 88 0 15Z',
  star(),
  'M100 0Q22 0 0 50Q22 100 100 100Z',
  'M0 50Q18 0 80 0L100 22 88 50 100 78 80 100Q18 100 0 50Z',
]
export function Shape({
  i,
  w,
  h,
  color,
  stroke,
  weight,
  alpha = 100,
  dash,
  r = 8,
}: {
  i: number
  w: number
  h: number
  color: string
  stroke: string
  weight: number
  alpha?: number
  dash?: boolean
  r?: number
}) {
  const line = i === 5 || i === 18
  const props = {
    fill: line ? 'transparent' : color,
    stroke: line && stroke === 'none' ? 'currentColor' : stroke,
    strokeWidth: line ? Math.max(weight, 1.5) : weight,
    strokeDasharray: dash ? '6 4' : undefined,
    fillOpacity: alpha / 100,
    strokeLinejoin: 'round' as const,
  }
  if (i === 2 || i === 6) return <ellipse rx={w / 2} ry={h / 2} {...props} />
  if (paths[i])
    return (
      <path
        transform={'translate(' + -w / 2 + ' ' + -h / 2 + ') scale(' + w / 100 + ' ' + h / 100 + ')'}
        d={paths[i]}
        vectorEffect="non-scaling-stroke"
        {...props}
      />
    )
  return <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={i === 3 ? 999 : i === 1 ? 0 : r} {...props} />
}
export function ShapeGrid({ n, change }: { n: Topic; change: (v: Partial<Topic>) => void }) {
  return (
    <div className="shapeGrid">
      {shapes.map((name, i) => (
        <button
          title={name}
          key={name}
          onClick={() => change({ shape: i })}
          className={n.shape === i ? 'chosen' : ''}
        >
          <svg width="36" height="25" viewBox="-18 -12 36 24">
            <Shape
              i={i}
              w={[6, 21, 22, 23, 24].includes(i) ? 19 : 30}
              h={i === 6 ? 19 : 16}
              color="none"
              stroke="currentColor"
              weight={1.3}
              r={3}
            />
          </svg>
        </button>
      ))}
    </div>
  )
}
