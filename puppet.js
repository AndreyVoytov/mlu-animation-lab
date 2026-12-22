const ease = {
  linear: t => t,
  inoutsine: t => (1 - Math.cos(Math.PI * t)) / 2,
  outsine: t => Math.sin(t * Math.PI / 2),
  insine: t => 1 - Math.cos(t * Math.PI / 2),
  inquad: t => t * t,
  outquad: t => 1 - (1-t)**2,
  incubic: t => t ** 3,
  outcubic: t => 1 - (1-t)**3
}
const textures = new Map()
const models = new WeakMap()
const radians = Math.PI / 180

export function texture(path) {
  if (!textures.has(path)) {
    const image = new Image()
    image.src = path
    const result = image.decode().then(() => image)
    textures.set(path, result)
    result.catch(() => textures.delete(path))
  }
  return textures.get(path)
}

function canvas(w, h) {
  const target = document.createElement('canvas')
  target.width = w
  target.height = h
  return target
}

function colorize(sheet, parts, tint) {
  if (tint.every(v => v === 1) && !parts.some(p => p.clothes)) return sheet
  const out = canvas(sheet.width, sheet.height)
  const ctx = out.getContext('2d')
  ctx.drawImage(sheet, 0, 0)
  const image = ctx.getImageData(0, 0, out.width, out.height)
  const bytes = image.data
  for (const p of parts) {
    if (!p.rect) continue
    const [x, y, w, h] = p.rect
    const rgb = p.clothes || tint
    for (let row = y; row < y+h; row++) {
      for (let col = x; col < x+w; col++) {
        const i = (row*out.width+col)*4
        const value = p.clothes && Math.max(bytes[i], bytes[i+1], bytes[i+2])
        for (let j=0; j<3; j++) bytes[i+j] = (value ?? bytes[i+j])*rgb[j]
      }
    }
  }
  ctx.putImageData(image, 0, 0)
  return out
}

function channels(rig) {
  if (models.has(rig)) return models.get(rig)
  const index = Object.fromEntries(rig.parts.map((part, i) => [part.id, i]))
  const parts = rig.parts.map(part => {
    const base = [part.x, part.y, part.angle ?? 0, part.sx ?? 1, part.sy ?? 1]
    return {...part, base, ancestor: index[part.parent] ?? -1, curves: {}}
  })
  for (const [action, curves] of Object.entries(rig.curves || {})) {
    for (const [id, field, start, duration, a, b, easing] of curves) {
      const p = parts[index[id]]
      if (!p) continue
      const tracks = p.curves[action] ??= {}
      const track = tracks[field] ??= []
      track.push({start, duration, a, b, easing})
    }
  }
  models.set(rig, parts)
  return parts
}

function curve(keys, seconds) {
  let value = keys[0].a
  for (const k of keys) {
    if (seconds < k.start) return value
    if (seconds < k.start + k.duration) {
      return k.a + (k.b-k.a)*ease[k.easing]((seconds-k.start)/k.duration)
    }
    value = k.b
  }
  return value
}

function values(part, action, time, seconds) {
  const native = part.curves[action]
  if (native) return part.base.map((v, i) => native[i] ? curve(native[i], seconds) : v)
  const track = part.tracks?.[action]
  if (!track) return part.base
  let i = 1
  while (i < track.length-1 && track[i][0] < time) i++
  const a = track[i-1], b = track[i]
  const fraction = (time-a[0])/(b[0]-a[0])
  const t = action === 'walk' && track.length >= 7 ? fraction : ease.inoutsine(fraction)
  const lerp = k => a[k]+(b[k]-a[k])*t
  return [part.x+lerp(1),part.y+lerp(2),lerp(3),lerp(4),lerp(5)]
}

function multiply([a,b,c,d,x,y], [e,f,g,h,u,v]) {
  return [a*e+c*f, b*e+d*f, a*g+c*h, b*g+d*h, a*u+c*v+x, b*u+d*v+y]
}

function pose(actor, parts, action, fraction) {
  const duration = actor.durations[action]
  const seconds = fraction*duration
  let time = fraction
  if (action === 'attack' && actor.cutout) {
    const hit = actor.hits.attack
    time = seconds < hit ? .5*seconds/hit : .5+.5*(seconds-hit)/(duration-hit)
  }
  const transforms = []
  function solve(i) {
    if (transforms[i]) return transforms[i]
    const p = parts[i]
    const [x, y, angle, sx, sy] = values(p, action, time, seconds)
    const c = Math.cos(angle*radians), s = Math.sin(angle*radians)
    const local = [c*sx, -s*sx, s*sy, c*sy, x, -y]
    return transforms[i] = p.ancestor < 0 ? local : multiply(solve(p.ancestor), local)
  }
  return parts.map((_, i) => solve(i))
}

function rectangle(p) {
  const [l, t] = p.offset
  const [w, h] = p.size ?? p.rect.slice(2)
  return [l, t, w, h]
}

function bounds(parts, transforms) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (let i=0; i<parts.length; i++) {
    const p = parts[i]
    if (!p.rect) continue
    const [a,b,c,d,x,y] = transforms[i]
    if (Math.abs(a*d-b*c) < .001) continue
    const [l,t,w,h] = rectangle(p)
    for (const u of [l,l+w]) {
      for (const v of [t,t+h]) {
        const dx = x+a*u+c*v, dy = y+b*u+d*v
        left = Math.min(left, dx)
        right = Math.max(right, dx)
        top = Math.min(top, dy)
        bottom = Math.max(bottom, dy)
      }
    }
  }
  return {left,top,right,bottom,width:right-left,height:bottom-top}
}

function motionBounds(actor, parts, resting, actions) {
  let {left, right, top} = resting
  for (const action of actions) {
    for (let frame=0; frame<=30; frame++) {
      const box = bounds(parts, pose(actor, parts, action, frame/30))
      left = Math.min(left, box.left)
      right = Math.max(right, box.right)
      top = Math.min(top, box.top)
    }
  }
  return {left,right,top}
}

function shadow(ctx, x, y, radius, alpha) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(radius, radius*.17)
  const gradient = ctx.createRadialGradient(0,0,0,0,0,1)
  gradient.addColorStop(0,'#141b35a6')
  gradient.addColorStop(.6,'#14172f73')
  gradient.addColorStop(1,'#16163200')
  ctx.globalAlpha = alpha
  ctx.fillStyle = gradient
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}

export function contact(part, transform) {
  const [a,b,c,d,x,y] = transform
  const [u,v] = part.sole
  return [x+a*u+c*v, y+b*u+d*v]
}

function stride(actor, parts, feet) {
  if (!feet.length) return 0
  const travel = []
  const steps = Array.from({length:25},(_,frame)=>{
    const transforms = pose(actor,parts,'walk',frame/24)
    return feet.map(({i})=>contact(parts[i],transforms[i]))
  })
  feet.forEach((foot,j)=>{
    const levels = steps.map(row=>row[j][1]).sort((a,b)=>b-a)
    foot.walkY = levels[4]
    for (let frame=1; frame<steps.length; frame++) {
      const [x,y] = steps[frame][j]
      const [px,py] = steps[frame-1][j]
      if (Math.abs(py-y)<.7 && px-x>.3 && Math.abs(foot.walkY-y)<1.5) travel.push((px-x)*24)
    }
  })
  travel.sort((a,b)=>a-b)
  return travel[Math.floor(travel.length/2)] || 0
}

function ruler(ctx, width, ground, scale, offset, length, ratio) {
  const gap = length*scale / Math.max(1,Math.round(length*scale/(36*ratio)))
  const phase = offset % gap
  ctx.save()
  ctx.lineWidth = ratio
  ctx.strokeStyle = '#99e3da80'
  ctx.beginPath()
  ctx.moveTo(0,ground)
  ctx.lineTo(width,ground)
  for (let x=phase; x<width; x+=gap) {
    ctx.moveTo(x,ground)
    ctx.lineTo(x,ground+7*ratio)
  }
  ctx.stroke()
  ctx.restore()
}

export class Puppet {
  constructor(actor, rig, sheet) {
    this.actor = actor
    this.original = sheet
    this.parts = channels(actor.hiddenPart ? {...rig, parts:rig.parts.filter(p=>p.id!==actor.hiddenPart)} : rig)
    this.sheet = colorize(sheet, this.parts, actor.color)
    this.frames = {}
    this.framing = {}
    this.static = pose(actor,this.parts,'idle',0)
    this.box = bounds(this.parts,this.static)
    this.drawable = this.parts.filter(p => p.rect)
    this.feet = this.parts.flatMap((p,i)=>{
      if (!p.sole) return []
      const [x,y] = contact(p,this.static[i])
      return [{i,x,y,radius:Math.max(9,Math.min(38,p.sole[2]*.5))}]
    })
    this.ground = this.feet.length ? Math.max(...this.feet.map(p=>p.y)) : this.box.bottom
    this.stride = stride(actor,this.parts,this.feet)
  }

  transforms(action, time) {
    return pose(this.actor,this.parts,action,time)
  }

  textureAt(action, time) {
    const attack = action === 'attack'
    if (!(attack && this.actor.flash || action === 'hurt')) return this.sheet
    const seconds = time*this.actor.durations[action]
    const hit = this.actor.hits[action]
    const amount = !attack ? ease.outquad(Math.max(0,1-Math.abs(seconds/.06-1))) :
      seconds <= hit ? ease.outquad(Math.min(1,seconds/.12)) : 1-ease.outquad(Math.min(1,(seconds-hit)/.1))
    if (amount <= 0) return this.sheet
    const key = attack ? 'gold' : 'red'
    const target = attack ? [1,.78,.42] : [1,.55,.55]
    const overlay = this.frames[key] ??= colorize(this.original, this.parts, target)
    if (amount >= 1) return overlay
    const temp = this.frames.blend ??= canvas(this.sheet.width, this.sheet.height)
    const ctx = temp.getContext('2d')
    ctx.globalCompositeOperation = 'copy'
    ctx.globalAlpha = 1-amount
    ctx.drawImage(this.sheet,0,0)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = amount
    ctx.drawImage(overlay,0,0)
    return temp
  }

  portrait(target) {
    const ctx = target.getContext('2d')
    const {left,top,width,height} = this.box
    const size = target.width
    const scale = size*.92/Math.max(width,height)
    ctx.translate((size-width*scale)*.5-left*scale, (size-height*scale)*.5-top*scale)
    ctx.scale(scale,scale)
    this.paint(ctx,this.sheet,this.static)
    ctx.resetTransform()
  }

  paint(ctx, sheet, transforms, options) {
    for (let i=0; i<this.parts.length; i++) {
      const p = this.parts[i]
      if (!p.rect || options?.hidden.has(p.id)) continue
      ctx.save()
      if (options?.selected && options.selected !== p.id) ctx.globalAlpha = .2
      ctx.transform(...transforms[i])
      ctx.drawImage(sheet, ...p.rect, ...rectangle(p))
      ctx.restore()
    }
  }

  draw(target, action, time, options) {
    const ctx = target.getContext('2d')
    const w = target.width, h = target.height
    ctx.clearRect(0,0,w,h)
    const t = this.transforms(action,time)
    const box = this.box
    const mobile = w/h < 1.15
    const tool = this.actor.id === 'hero' && this.actor.hits[action]
    const key = tool ? action : 'body'
    const frame = this.framing[key] ??= motionBounds(this.actor, this.parts, box,
      tool ? [action] : Object.keys(this.actor.durations).filter(a => this.actor.id !== 'hero' || !this.actor.hits[a]))
    let scale = Math.min(h*(mobile ? .51 : .56)/box.height, w*(mobile ? .67 : .54)/box.width,
      h*(mobile ? .55 : .63)/(box.bottom-frame.top), w*.9/(frame.right-frame.left))
    if (this.actor.id === 'spider') scale *= this.actor.scale
    const margin = w*.45/scale
    const center = Math.min(frame.left+margin, Math.max(frame.right-margin,(box.left+box.right)/2))
    const ground = h*.743
    const rise = action === 'death' ? Math.max(0,(time*.38-.22)/.16) : 0
    const remaining = Math.max(0,1 - (2.70158*rise**3-1.70158*rise**2))
    scale *= options.zoom
    const cx = w*.5 + options.pan.x * options.ratio
    const cy = ground + (h*.5-ground)*(1-options.zoom) + options.pan.y * options.ratio
    const sign = options.flip ? -1 : 1
    const unit = scale*remaining
    const base = cx - sign*center*unit
    if (options.grid && this.feet.length) {
      const distance = action==='walk' ? this.stride*time : 0
      ruler(ctx,w,cy,scale,base-sign*distance*scale,this.stride || 96,options.ratio)
    }
    const centerX = this.feet.length ? this.feet.reduce((s,p)=>s+p.x,0)/this.feet.length : (box.left+box.right)/2
    shadow(ctx, base+sign*centerX*unit, cy, Math.max(0,unit*box.width*.47), Math.min(1,remaining))
    for (const foot of this.feet) {
      const part = this.parts[foot.i]
      if (options.hidden.has(part.id)) continue
      const [x,y] = contact(part,t[foot.i])
      const level = action==='walk' ? foot.walkY : foot.y
      const weight = Math.max(0,1-Math.abs(y-level)/27)
      const px = base+sign*x*unit, py = cy+(level-this.ground)*unit
      shadow(ctx,px,py,foot.radius*unit*1.35,Math.min(1,remaining)*weight*.83)
      if (options.grid && action !== 'death' && Math.abs(y-level)<2) {
        const tick = Math.min(17*options.ratio,foot.radius*scale*.64)
        ctx.fillStyle = '#89f4d9'
        ctx.fillRect(px-tick,py+options.ratio,2*tick,2*options.ratio)
        ctx.fillRect(px-options.ratio,py+3*options.ratio,2*options.ratio,4*options.ratio)
      }
    }
    ctx.save()
    ctx.translate(cx,cy)
    ctx.scale(sign*scale*remaining, scale*remaining)
    ctx.translate(-center,-this.ground)
    this.paint(ctx,this.textureAt(action,time),t,options)
    if (options.bones || options.selected) this.drawBones(ctx,t,options,scale*remaining)
    ctx.restore()
  }

  drawBones(ctx, transforms, options, scale) {
    if (scale < .01) return
    const px = options.ratio / scale
    ctx.lineJoin = 'round'
    ctx.beginPath()
    this.parts.forEach((p, i) => {
      if (p.ancestor < 0 || options.hidden.has(p.id)) return
      if (!options.bones && options.selected !== p.id) return
      const a = transforms[p.ancestor], b = transforms[i]
      if (Math.abs(b[0]*b[3]-b[1]*b[2]) < .001) return
      ctx.moveTo(a[4],a[5])
      ctx.lineTo(b[4],b[5])
    })
    for (const [width,color] of [[4,'#0c2232ba'],[1.65,'#7afbf2']]) {
      ctx.lineWidth = width*px
      ctx.strokeStyle = color
      ctx.stroke()
    }
    this.parts.forEach((p, i) => {
      if (options.hidden.has(p.id) || (!options.bones && p.id !== options.selected)) return
      const a = transforms[i]
      if (Math.abs(a[0]*a[3]-a[1]*a[2]) < .001) return
      const focused = p.id === options.selected
      ctx.fillStyle = focused ? '#ffd162' : '#eaffff'
      ctx.strokeStyle = '#0f364c'
      ctx.lineWidth = 1.7*px
      ctx.beginPath()
      ctx.arc(a[4],a[5],(focused ? 6 : 3.6)*px,0,Math.PI*2)
      ctx.fill()
      ctx.stroke()
    })
  }
}

export async function puppet(actor, rigs) {
  const rig = rigs[actor.rig]
  return new Puppet(actor, rig, await texture(rig.sheet))
}
