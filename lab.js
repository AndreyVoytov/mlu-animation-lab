import {puppet} from './puppet.js'
import {icon, setIcon} from './icons.js'

const $ = id => document.getElementById(id)
const pressed = (node, value) => node.setAttribute('aria-pressed', String(value))
const seconds = t => t.toFixed(2).replace('.',',')+' с'
const clamp = (x, low, high) => Math.max(low, Math.min(high, x))
const compact = matchMedia('(max-width:850px),(max-height:550px)')
const captions = {idle:'Покой',walk:'Движение',attack:'Атака',hurt:'Урон',death:'Гибель',chop:'Рубка',mine:'Добыча'}
const words = {
  anchor:'Якорь',antler:'Рог',arm:'Рука',armor:'Жилет',axe:'Топор',axe_blade:'Лезвие топора',
  beard:'Борода',blade:'Клинок',body:'Корпус',branch:'Ветка',candy:'Леденец',cape:'Плащ',
  claw:'Клешня',claw_tip:'Кончик клешни',club:'Дубина',dorsal_fin:'Спинной плавник',ear:'Ухо',
  eye:'Глаз',fang:'Клык',fangs:'Клыки',boot:'Сапог',fin:'Плавник',fist:'Кулак',fore:'Передняя лапа',hip:'Бедро',
  fore_leg:'Передняя лапа',fore_paw:'Передняя стопа',hand:'Кисть',head:'Голова',hind:'Задняя лапа',
  hind_leg:'Задняя лапа',hind_paw:'Задняя стопа',leaf:'Лист',leg:'Нога',mid:'Средняя лапа',
  middle_leg:'Средняя лапа',shin:'Голень',trail:'Шлейф',tusk:'Бивень',foot:'Стопа',fore_tip:'Передний коготь',hind_tip:'Задний коготь',
  front_leg:'Передняя лапа',front_toe:'Передний коготь',hat:'Шляпа',helmet:'Шлем',horn:'Рог',forearm:'Предплечье',upper_arm:'Плечо',
  jaw:'Челюсть',knife:'Кинжал',leaves:'Листья',front_tentacle:'Переднее щупальце',
  front_tip:'Кончик переднего щупальца',rear_tentacle:'Заднее щупальце',rear_tip:'Кончик заднего щупальца',
  side_tentacle:'Боковое щупальце',side_tip:'Кончик бокового щупальца',mouth:'Рот',hind_toe:'Задний коготь',
  inner_leg:'Внутренняя лапа',inner_toe:'Внутренний коготь',middle_toe:'Средний коготь',shoulder:'Плечо',
  outer_fore:'Крайняя лапа',pickaxe:'Кирка',pickaxe_blade:'Наконечник кирки',plume:'Плюмаж',
  shield:'Щит',shield_arm:'Рука со щитом',skirt:'Юбка',spear:'Копьё',sword:'Меч',sword_blade:'Клинок меча',
  tail:'Хвост',tail_tip:'Кончик хвоста',trunk:'Хобот',twig:'Веточка',vent:'Труба',
  attack_face:'Лик духа',crest:'Гребень',fore_shin:'Передняя голень',hind_shin:'Задняя голень',
  greave:'Наголенник',hips:'Таз',inner:'Внутренняя лапа',mid_tip:'Средний коготь',pauldron:'Наплечник',
  sickle:'Кисть с серпом',small_fin:'Малый плавник',headpiece:'Головной убор',
  crown:'Корона',spikes:'Угольные шипы',lining:'Изнанка шляпы',sword_forearm:'Предплечье с саблей'
}

const weaponParts = {
  knight:{forearm:'Перчатка с мечом'},
  bandit:{arm:'Плечо',forearm:'Предплечье с ножом'},
  ghost:{near_arm:'Плечо'},
  chess_knight:{far_arm:'Рука с копьём'}
}

function partName(id) {
  const weapon = weaponParts[actor.rig]?.[id]
  if (weapon) return weapon
  const [,side,key,number] = id.match(/^(?:(near|far|left|right)_)?([a-z_]+?)_?(\d*)(?:_pivot)?$/)
  const suffix = {near:'ближе',far:'дальше',left:'слева',right:'справа'}
  const index = number && id.includes('_'+number) ? String(Number(number)+1) : number
  return (words[key] ?? key.replaceAll('_',' ')) + (index ? ' '+index : '') + (side ? ' · '+suffix[side] : '')
}

const view = {zoom:1, flip:false, bones:false, grid:false, hidden:new Set(), selected:'', pan:{x:0,y:0}, ratio:1}
let worlds, rigs, world, actor, model, action, request = 0, elapsed = 0, last = 0, dirty = true
let playing = !matchMedia('(prefers-reduced-motion:reduce)').matches, looping = true, speed = 1
let layerMode = false, feedback = 0, drag
const canvas = $('character')
const duration = () => actor.durations[action]
const items = new Map()

for (const button of document.querySelectorAll('[data-icon]')) {
  button.insertAdjacentHTML('afterbegin',icon(button.dataset.icon))
  if (button.title) button.setAttribute('aria-label',button.title)
}

function notify(text) {
  clearTimeout(feedback)
  $('message').hidden = false
  $('message').textContent = text
  feedback = setTimeout(() => $('message').hidden = true, 2200)
}

function updateUrl() {
  const params = new URLSearchParams({world:world.id,actor:actor.id,clip:action})
  history.replaceState(null,'','?'+params)
  document.title = actor.name+' · '+captions[action]+' · My Little Universe'
}

function setPlaying(on) {
  playing = on
  if (on && elapsed >= duration()) elapsed = 0
  last = performance.now()
  setIcon($('toggle'),playing ? 'pause' : 'play',playing ? 'Пауза (пробел)' : 'Воспроизвести (пробел)')
  dirty = true
}

function seek(t) {
  setPlaying(false)
  elapsed = clamp(t, 0, duration())
  dirty = true
}

function toggleFlag(id, property) {
  view[property] = !view[property]
  pressed($(id),view[property])
  dirty = true
}

function setZoom(level, reset = false) {
  view.zoom = clamp(Math.round(level*10)/10,.5,3)
  if (reset || view.zoom <= 1) view.pan = {x:0,y:0}
  $('actual').textContent = Math.round(view.zoom*100)+'%'
  $('smaller').disabled = view.zoom <= .5
  $('bigger').disabled = view.zoom >= 3
  canvas.classList.toggle('draggable',view.zoom > 1)
  dirty = true
}

function resize() {
  view.ratio = Math.min(2,window.devicePixelRatio || 1)
  canvas.width = Math.round(canvas.clientWidth*view.ratio)
  canvas.height = Math.round(canvas.clientHeight*view.ratio)
  view.pan = {x:0,y:0}
  dirty = true
}

function control(label, className, onClick) {
  const button = document.createElement('button')
  button.className = className
  button.type = 'button'
  button.setAttribute('aria-label',label)
  button.addEventListener('click',onClick)
  return button
}

function renderWorlds() {
  $('worlds').replaceChildren(...worlds.map(w => {
    const button = control('Мир '+w.id+' · '+w.name,'',() => choose(w,w.actors[0],action))
    button.title = w.name
    button.textContent = 'Мир '+w.id
    pressed(button,world === w)
    return button
  }))
}

function portrait() {
  const thumb = document.createElement('canvas')
  thumb.className = 'thumb'
  thumb.width = thumb.height = 132
  thumb.setAttribute('aria-hidden','true')
  return thumb
}

function showRoster(reveal) {
  const query = $('search').value.trim().toLowerCase().replaceAll('ё','е')
  const found = []
  const seen = new Set()
  for (const w of query ? [world,...worlds.filter(w => w !== world)] : [world]) {
    for (const entry of w.actors) {
      if (seen.has(entry.id) || !entry.name.toLowerCase().replaceAll('ё','е').includes(query)) continue
      found.push({entry,w})
      seen.add(entry.id)
    }
  }
  $('count').textContent = found.length
  let current
  $('roster').replaceChildren(...found.map(({entry,w}) => {
    const key = w.id+'-'+entry.id
    let row = items.get(key)
    if (!row) {
      row = control(entry.name,'row',() => choose(w,entry,action))
      const thumb = portrait()
      row.append(thumb)
      const label = document.createElement('span')
      label.className = 'label'
      label.textContent = entry.name
      label.append(document.createElement('small'))
      row.append(label)
      const mark = document.createElement('span')
      mark.className = 'mark'
      mark.innerHTML = icon('right')
      row.append(mark)
      puppet(entry,rigs).then(p => p.portrait(thumb)).catch(() => items.delete(key))
      items.set(key,row)
    }
    const detail = row.querySelector('small')
    detail.className = entry.kind === 'Босс' ? 'boss' : ''
    const size = entry.kind === 'Босс' ? ' · ×'+String(entry.scale).replace('.',',') : ''
    detail.innerHTML = (entry.kind === 'Босс' ? icon('crown') : '')+entry.kind+(query ? ' · Мир '+w.id : size)
    detail.title = 'Масштаб в игре ×'+String(entry.scale).replace('.',',')
    pressed(row,actor === entry)
    row.querySelector('.mark').hidden = actor !== entry
    if (actor === entry) current = row
    return row
  }))
  if (!found.length) $('roster').innerHTML = '<p class="empty">Персонажей с таким именем нет</p>'
  if (reveal && current) current.scrollIntoView({block:'nearest'})
}

function layerList() {
  const visible = model.drawable.filter(p => {
    if (actor.id !== 'hero') return true
    const tool = p.id.split('_')[0]
    return !['sword','pickaxe','axe'].includes(tool) || tool === {attack:'sword',mine:'pickaxe',chop:'axe'}[action]
  })
  $('partCount').textContent = visible.length
  $('parts').setAttribute('aria-label','Части персонажа ('+visible.length+')')
  if (!layerMode) return
  $('count').textContent = visible.length
  $('layers').replaceChildren(...visible.reverse().map(p => {
    const item = document.createElement('div')
    item.className = 'layer'+(view.selected === p.id ? ' selected' : '')
    const name = partName(p.id)
    const select = control(name,'part',() => {
      view.selected = view.selected === p.id ? '' : p.id
      view.hidden.delete(p.id)
      dirty = true
      layerList()
      if (compact.matches) closeDrawer()
    })
    const thumb = portrait()
    const [,,w,h] = p.rect
    const scale = 118/Math.max(w,h)
    thumb.getContext('2d').drawImage(model.sheet,...p.rect,(132-w*scale)/2,(132-h*scale)/2,w*scale,h*scale)
    select.append(thumb,document.createTextNode(name))
    select.title = 'Выделить · '+p.id
    pressed(select,view.selected === p.id)
    const hidden = view.hidden.has(p.id)
    select.classList.toggle('off',hidden)
    const eye = control(name,'icon',() => {
      hidden ? view.hidden.delete(p.id) : view.hidden.add(p.id)
      if (view.selected === p.id) view.selected = ''
      dirty = true
      layerList()
    })
    setIcon(eye,hidden ? 'hidden' : 'eye',(hidden ? 'Показать ' : 'Скрыть ')+name)
    item.append(select,eye)
    return item
  }))
}

function resetParts() {
  view.hidden.clear()
  view.selected = ''
  dirty = true
}

function panel(parts, open) {
  layerMode = parts
  $('listTitle').textContent = parts ? 'Части' : 'Персонажи'
  for (const id of ['toRoster','layers','resetParts']) $(id).hidden = !parts
  $('searchWrap').hidden = $('roster').hidden = parts
  pressed($('parts'),parts)
  if (open && compact.matches) {
    $('drawer').classList.add('open')
    $('veil').hidden = false
  }
  if (parts) layerList()
  else {
    resetParts()
    showRoster(true)
  }
}

function closeDrawer() {
  $('drawer').classList.remove('open')
  $('veil').hidden = true
}

function setClip(clip) {
  action = Object.hasOwn(actor.durations,clip) ? clip : 'idle'
  elapsed = 0
  last = performance.now()
  const available = Object.keys(captions).filter(key => Object.hasOwn(actor.durations,key))
  $('clips').replaceChildren(...available.map(key => {
    const button = control(captions[key],'clip',() => setClip(key))
    button.innerHTML = icon(key)+'<span>'+captions[key]+'</span>'
    pressed(button,key === action)
    return button
  }))
  const hit = actor.hits[action]
  $('impact').hidden = !hit
  if (hit) {
    $('impact').style.left = hit/duration()*100+'%'
    $('impact').title = 'Кадр удара · '+seconds(hit)
  }
  $('end').textContent = seconds(duration())
  canvas.setAttribute('aria-label',actor.name+' · '+captions[action])
  if (actor.id === 'hero') resetParts()
  layerList()
  updateUrl()
  dirty = true
}

async function choose(w, entry, clip) {
  const id = ++request
  closeDrawer()
  try {
    const next = await puppet(entry,rigs)
    if (id !== request) return
    const switched = w !== world
    world = w
    model = next
    actor = entry
    $('search').value = ''
    $('actorName').textContent = entry.name
    $('location').textContent = w.name
    if (switched) {
      $('roster').scrollTop = 0
      renderWorlds()
    }
    panel(false,false)
    setZoom(1,true)
    setClip(clip)
    setPlaying(playing)
    document.querySelector('main').inert = false
    document.body.dataset.ready = 'true'
  } catch (error) {
    console.error(error)
    notify('Не удалось загрузить персонажа')
  }
}

function draw(timestamp) {
  if (model && (dirty || playing)) {
    if (playing) {
      elapsed += Math.max(0,timestamp-last)*.001*speed
      if (elapsed >= duration()) {
        if (looping) elapsed %= duration()
        else seek(duration())
      }
    }
    const fraction = elapsed/duration()
    model.draw(canvas,action,fraction,view)
    $('scrubber').style.setProperty('--fill',fraction*100+'%')
    $('time').value = Math.round(fraction*10000)
    $('current').textContent = seconds(elapsed)
    $('time').setAttribute('aria-valuetext',seconds(elapsed)+' из '+seconds(duration()))
    dirty = false
  }
  last = timestamp
  requestAnimationFrame(draw)
}

function fullScreen() {
  const viewer = $('viewer')
  const wide = viewer.classList.toggle('wide')
  setIcon($('expand'),wide ? 'shrink' : 'expand',wide ? 'Выйти из полноэкранного режима' : 'На весь экран')
  if (wide) {
    panel(false,false)
    viewer.requestFullscreen?.().catch(() => {})
  } else if (document.fullscreenElement) document.exitFullscreen()
}

$('share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    notify('Ссылка скопирована')
  } catch {
    window.prompt('Ссылка на анимацию',location.href)
  }
}
$('search').oninput = () => showRoster(false)
$('parts').onclick = () => {
  if ($('viewer').classList.contains('wide')) fullScreen()
  panel(compact.matches || !layerMode,true)
}
$('resetParts').onclick = () => { resetParts(); layerList() }
$('toRoster').onclick = () => panel(false,true)
$('pick').onclick = () => {
  if ($('viewer').classList.contains('wide')) fullScreen()
  panel(false,true)
}
$('actorName').onclick = () => {if (compact.matches) $('pick').click()}
$('close').onclick = $('veil').onclick = closeDrawer
$('toggle').onclick = () => setPlaying(!playing)
$('prevFrame').onclick = () => seek(elapsed-1/60)
$('nextFrame').onclick = () => seek(elapsed+1/60)
$('repeat').onclick = () => { looping = !looping; pressed($('repeat'),looping) }
$('speed').onchange = event => { speed = Number(event.target.value) }
$('time').oninput = event => seek(duration()*Number(event.target.value)/10000)
$('impact').onclick = () => seek(actor.hits[action])
$('flip').onclick = () => toggleFlag('flip','flip')
$('bones').onclick = () => toggleFlag('bones','bones')
$('backdrop').onclick = () => {
  toggleFlag('backdrop','grid')
  $('scene').classList.toggle('scenic', !view.grid)
}
$('smaller').onclick = () => setZoom(view.zoom-.2)
$('bigger').onclick = () => setZoom(view.zoom+.2)
$('actual').onclick = () => setZoom(1,true)
$('expand').onclick = fullScreen
document.onfullscreenchange = () => {
  if (!document.fullscreenElement && $('viewer').classList.contains('wide')) fullScreen()
}
compact.onchange = closeDrawer
canvas.onwheel = event => {
  event.preventDefault()
  setZoom(view.zoom - Math.sign(event.deltaY)*.1)
}
canvas.onpointerdown = event => {
  if (view.zoom <= 1) return
  canvas.setPointerCapture(event.pointerId)
  drag = {x:event.clientX-view.pan.x,y:event.clientY-view.pan.y}
}
canvas.onpointermove = event => {
  if (!drag) return
  const limit = .48*view.zoom
  view.pan.x = clamp(event.clientX-drag.x,-canvas.clientWidth*limit,canvas.clientWidth*limit)
  view.pan.y = clamp(event.clientY-drag.y,-canvas.clientHeight*limit,canvas.clientHeight*limit)
  dirty = true
}
canvas.onlostpointercapture = () => {drag = null}
document.onkeydown = event => {
  if (event.key === 'Escape') {
    if ($('viewer').classList.contains('wide')) fullScreen()
    else if ($('drawer').classList.contains('open')) closeDrawer()
    else if (layerMode) panel(false,false)
    return
  }
  if (!model || event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input,select')) return
  const key = {Space:'toggle', ArrowLeft:'prevFrame', ArrowRight:'nextFrame', KeyL:'repeat', KeyB:'bones',
    KeyF:'flip', KeyG:'backdrop', Digit0:'actual', Minus:'smaller', Equal:'bigger'}[event.code]
  if (key) {
    event.preventDefault()
    $(key).click()
  }
}
document.onvisibilitychange = () => last = performance.now()
new ResizeObserver(resize).observe(canvas)
requestAnimationFrame(draw)

async function boot() {
  const response = await fetch('data.json')
  if (!response.ok) throw Error('HTTP '+response.status)
  const data = await response.json()
  worlds = data.worlds
  rigs = data.rigs
  const params = new URLSearchParams(location.search)
  const start = worlds.find(w => w.id === Number(params.get('world'))) ?? worlds[1]
  const entry = start.actors.find(e => e.id === params.get('actor')) ?? start.actors[0]
  await choose(start,entry,params.get('clip') ?? 'walk')
}

boot().catch(error => {
  console.error(error)
  $('actorName').textContent = 'Не удалось загрузить каталог'
})
