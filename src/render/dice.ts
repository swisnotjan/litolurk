import '../css/dice.css'
import type {CastClock} from './cast-clock'
import { Compass } from 'lucide'
import one from '../../public/art/die-1.svg?raw'
import two from '../../public/art/die-2.svg?raw'
import three from '../../public/art/die-3.svg?raw'
import four from '../../public/art/die-4.svg?raw'
import five from '../../public/art/die-5.svg?raw'
import six from '../../public/art/die-6.svg?raw'

type ThrowOptions = {
  value: number
  phase: 'ready' | 'rolling' | 'settled'
  delay?: number
  duration?: number
  clock?: CastClock
  motion: boolean
  index?: number
}

export {diceSlot} from './die-slot'
export const castTime=(count:number,quick:boolean,motion:boolean,duel=false)=>({
  duration:motion?(quick?440:count>2?1100:1290):120,
  stagger:motion?(quick?40:duel?875:count>2?80:204):0,
  get total(){return this.duration+this.stagger*(count-1)}
})
export function diceStage(root:HTMLElement,points:number[],phase:ThrowOptions['phase'],quick:boolean,motion:boolean,clock?:CastClock,duel=false){
  const tempo=castTime(points.length,quick,motion,duel)
  const dispose=[...root.querySelectorAll<HTMLElement>('.throw-slot')].map((slot,i)=>mountDie(slot,{
    value:phase==='ready'?1:points[i]??1,phase,motion,index:i,delay:tempo.stagger*i,duration:tempo.duration,clock
  }))
  return ()=>dispose.forEach(d=>d())
}
// Kenney Board Game Icons. Keep the original SVG cutouts as vectors at every size.
// All six share one outline, also used for the unnumbered die before a throw.
const icons = [one,two,three,four,five,six].map(svg => / d="([^"]+)"/.exec(svg)![1])
const outline = icons[0].split(' M')[0]
const faces = icons.map(icon => icon.replace(outline,'').trim())
const needle = Compass.find(([tag]) => tag === 'path')![1].d
let serial = 0

function createDie(slot: HTMLElement) {
  const id = 'die' + ++serial
  const side = `<g>
    <path d="${outline}" fill="url(#${id}Ivory)" stroke="url(#${id}Rim)" stroke-width="1.8"/>
    <path d="${outline}" transform="scale(.93)" stroke="#d6a559" stroke-opacity=".6" stroke-width=".8" fill="none"/>
    <use/>
    <path d="${outline}" fill="#934b22"/>
  </g>`
  slot.innerHTML = `<svg class="throw-die" viewBox="-54 -54 108 108" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${id}Shadow">
        <stop stop-color="#000f19" stop-opacity=".85"/><stop offset="1" stop-color="#000916" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${id}Edge" x1="20%" y1="0%" x2="60%" y2="100%">
        <stop stop-color="#fff8d5"/><stop offset=".22" stop-color="#ffd574"/>
        <stop offset=".54" stop-color="#f8be5b"/><stop offset=".9" stop-color="#b66a34"/>
        <stop offset="1" stop-color="#edaa5b"/>
      </linearGradient>
      <linearGradient id="${id}Rim" x1="25%" y1="0%" x2="70%" y2="100%">
        <stop stop-color="#fffef0"/><stop offset=".57" stop-color="#ffdc8c"/>
        <stop offset=".91" stop-color="#bc7533"/><stop offset="1" stop-color="#ffcb76"/>
      </linearGradient>
      <linearGradient id="${id}Needle" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset=".5" stop-color="#ffb639"/><stop offset=".5" stop-color="#fff3cd"/>
      </linearGradient>
      <radialGradient id="${id}Ivory" cx=".28" cy=".2" r="1.01">
        <stop stop-color="#fffff8"/><stop offset=".59" stop-color="#fff4d5"/>
        <stop offset="1" stop-color="#ffdc99"/>
      </radialGradient>
      <radialGradient id="${id}Pip" cx=".55" cy=".72" r=".72">
        <stop stop-color="#67413b"/><stop offset=".59" stop-color="#361f23"/><stop offset="1" stop-color="#211620"/>
      </radialGradient>
      ${faces.map((shape,i) => `<g id="${id}-${i+1}">
        <path d="${shape}" stroke="#fffef5" stroke-width="1.65" transform="translate(0 .75)"/>
        <path d="${shape}" stroke="#c59154" stroke-width="1.25"/>
        ${shape.match(/M[^M]+/g)!.map(d => `<path d="${d}" fill="url(#${id}Pip)"/>`).join('')}
      </g>`).join('')}
    </defs>
    <g>
      <ellipse cx="2" cy="44" rx="51" ry="10" fill="url(#${id}Shadow)"/>
      <ellipse cy="43" rx="37" ry="5" fill="url(#${id}Shadow)"/>
    </g>
    <g stroke-linejoin="round">
      <path fill="url(#${id}Edge)" stroke="url(#${id}Edge)" stroke-width="18"/>
      ${side.repeat(3)}
      <g>
        <circle r="23" stroke="#a4632e" stroke-width="1.45" fill="url(#${id}Rim)"/>
        <circle r="19.5" stroke="#ffdd7e" stroke-width="1.2" fill="#163746"/>
        <circle r="16.5" stroke="#ffe294" stroke-width="3" stroke-dasharray="1.6 24.32" fill="none"/>
        <path d="${needle}" transform="rotate(-45) scale(2.88 1.85) rotate(45) translate(-12 -12)" fill="url(#${id}Needle)"/>
        <circle r="2.55" fill="#57332a" stroke="#fff1bc" stroke-width="1.1"/>
      </g>
    </g>
  </svg>`
  const svg = slot.firstElementChild as SVGSVGElement
  const shadow = svg.children[1], body = svg.children[2]
  return {
    id, svg, shadow, body, shell: body.children[0], badge: body.children[4],
    panels: [1,2,3].map(i => {
      const group = body.children[i]
      return { group, face: group.children[2], shade: group.children[3] }
    })
  }
}

type Vec = [number, number, number]
const neg = ([a,b,c]: Vec): Vec => [-a,-b,-c]
const rad = Math.PI / 180
const clamp = (x: number) => Math.min(1, Math.max(0, x))
function smooth(x: number) {
  const t = clamp(x)
  return t*t*(3 - 2*t)
}

function basis(pitch: number, yaw: number, roll: number) {
  const a = Math.cos(pitch*rad), b = Math.sin(pitch*rad)
  const c = Math.cos(yaw*rad), d = Math.sin(yaw*rad)
  const e = Math.cos(roll*rad), f = Math.sin(roll*rad)
  const x: Vec = [c*e,c*f,-d]
  const y: Vec = [b*d*e-a*f,b*d*f+a*e,b*c]
  const z: Vec = [a*d*e+b*f,a*d*f-b*e,a*c]
  return {x,y,z}
}

// Orthographic projection of a rounded cube. The six silhouette vertices are
// the cube corners other than the nearest and furthest. A round stroke gives
// a continuous bevel even when a face is exactly edge-on.
function pose(die: ReturnType<typeof createDie>, axes: ReturnType<typeof basis>,
              blank: boolean, dx: number, lift: number, scale: number) {
  const {x,y,z} = axes
  const [a,b,c] = [x,y,z].map(n => n[2] < 0 ? neg(n) : n)
  const points = [a,b,c].map(n => [0,1].map(k => 23 * (a[k]+b[k]+c[k]-2*n[k])))
  const [p,q,r] = points
  const path = [p,[-q[0],-q[1]],r,[-p[0],-p[1]],q,[-r[0],-r[1]]]
  die.shell.setAttribute('d', 'M' + path.join('L') + 'Z')
  // The centre follows the arc in free flight. At contact, support the cube
  // by its lowest corner. Leave room for adjacent dice even at full tilt.
  const w = Math.max(...points.map(v => Math.abs(v[0]))) + 9
  const h = Math.max(...points.map(v => Math.abs(v[1]))) + 9
  const size = Math.min(scale,(53-Math.abs(dx))/w,(96-lift)/(2*h))
  const ground = 43-h*size
  const yPos = ground-lift + (h-43)*size*smooth(lift/6)
  const ySafe = Math.max(-53+h*size, Math.min(ground,yPos))
  die.body.setAttribute('transform', `translate(${dx} ${ySafe}) scale(${size})`)
  die.shadow.setAttribute('transform', `translate(${dx*.85} 0) scale(${1-.017*lift} 1)`)
  die.shadow.setAttribute('opacity', String(1-.044*lift))

  // Opposite faces add to seven. Fixed numbering throughout the entire throw.
  const sides: [Vec,Vec,Vec,number][] = [
    [a, x[2] >= 0 ? neg(z) : z, y, x[2] >= 0 ? 2 : 5],
    [b, x, y[2] >= 0 ? neg(z) : z, y[2] >= 0 ? 4 : 3],
    [c, z[2] >= 0 ? x : neg(x), y, z[2] >= 0 ? 1 : 6]
  ]
  die.badge.setAttribute('display', blank ? 'inline' : 'none')
  sides.forEach(([n,u,v,value],i) => {
    const {group,face,shade} = die.panels[i]
    const tx = `matrix(${u[0]*.86} ${u[1]*.86} ${v[0]*.86} ${v[1]*.86} ${30.7*n[0]} ${30.7*n[1]})`
    group.setAttribute('transform', tx)
    if (!blank) {
      const shape = `#${die.id}-${value}`
      if (face.getAttribute('href') !== shape) face.setAttribute('href', shape)
    }
    shade.setAttribute('opacity', String(clamp(.51-.56*n[2]+.17*n[1]+.08*n[0])))
    if (i === 2) die.badge.setAttribute('transform', tx)
  })
}

function parabola(t: number, start: number, end: number) {
  const p = clamp((t-start)/(end-start))
  return 4*p*(1-p)
}

function frame(die: ReturnType<typeof createDie>, index: number, value: number, t: number) {
  const sign = index % 2 === 0 ? 1 : -1
  const variant = index % 4 >= 2
  const pitch = -18 + (variant ? 29 : 31) * smooth(t/.4)
  const yaw = sign * (-24 + (variant ? 12 : 9) * smooth(t/.4))
  const roll = sign * (-10 + (variant ? 16 : 5) * smooth(t/.4))
  const spin = (1-t) ** 1.8
  const tumble = (index % 2 ? 360 : 720) * spin
  const twist = (index % 2 ? 720 : 360) * spin * (variant ? -1 : 1)
  const settle = 8 * Math.sin((t-.8)*Math.PI*10) * parabola(t,.8,1)
  const world = basis(pitch + tumble + settle, yaw - sign * (twist + settle*.5),
                      roll + sign * (48+index*4) * Math.sin(Math.PI*2*t)*(1-t))
  const turn = smooth((t-.32)/.46)
  const target = basis(([0,0,-90,90,0,0][value-1] || 0)*turn,
                       ([0,-90,0,0,90,180][value-1] || 0)*turn, 0)
  function project(v: Vec): Vec {
    const {x,y,z} = world
    return [0,1,2].map(k => v[0]*x[k]+v[1]*y[k]+v[2]*z[k]) as Vec
  }
  const axes = {x: project(target.x), y: project(target.y), z: project(target.z)}
  const lift = (variant ? 17 : 15)*parabola(t,0,.51) + 6*parabola(t,.51,.78) + 2.2*parabola(t,.78,.94)
  const dx = sign * 6.5 * Math.sin(Math.PI*3*t)*(1-t)
  const scale = 1.09 - .235*smooth(t/.13) + .355*smooth((t-.65)/.35)
  pose(die,axes,t < .04,dx,lift,scale)
}

const active = new WeakMap<HTMLElement, () => void>()
export function mountDie(slot: HTMLElement, options: ThrowOptions): () => void {
  active.get(slot)?.()
  const {phase, value, motion, clock, index=0, delay=0, duration=850} = options
  const die = createDie(slot)
  const paint = (t: number) => frame(die, index, value, t)
  const animate = motion && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let raf = 0, timer = 0
  // The standalone die viewer uses wall time. During a match the tray and
  // all its dice advance together, including after a pause mid-bounce.
  const start = performance.now() + delay
  function tick(now: number) {
    const elapsed=clock?clock.frame(now)-delay:now-start
    const progress = duration > 0 ? clamp(elapsed/duration) : 1
    if (progress > 0) paint(progress)
    if (progress < 1) raf = requestAnimationFrame(tick)
  }
  const initial=(clock?.elapsed??0)-delay
  paint(phase === 'settled' ? 1 : phase==='rolling'&&animate&&initial>0&&duration>0?clamp(initial/duration):0)
  if (phase === 'ready' && animate) {
    die.svg.classList.add('throw-wait')
    die.svg.style.animationDelay = `${-index*.43}s`
  }
  if (phase === 'rolling') {
    if (animate && duration > 0) raf = requestAnimationFrame(tick)
    else if (!clock){
      if (delay + duration > 0) timer = window.setTimeout(() => paint(1),delay+duration)
      else paint(1)
    }
  }
  function dispose() {
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    die.svg.remove()
    if (active.get(slot) === dispose) active.delete(slot)
  }
  active.set(slot, dispose)
  return dispose
}
