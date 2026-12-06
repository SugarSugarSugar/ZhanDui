import { routes } from './routes.js?v=3'
import { lines } from './lines.js'
import { supabaseUrl, supabaseKey } from './config.js'

const pilotLines = new Set(['4号线', '9号线', '12号线'])
const byId = id => document.getElementById(id)
const login = byId('login')
const collect = byId('collect')
const join = byId('join')
const notice = text => { byId('status').textContent = text }
let client
let user
let canCollect = false
let selected
let selectionVersion = 0
let authMode = 'login'

function renderAccount() {
  byId('welcome').hidden = Boolean(user)
  byId('workspace').hidden = !user
  if (selected && Object.hasOwn(routes, selected)) collect.hidden = !canCollect
}

function showAuth(mode) {
  authMode = mode
  const register = mode === 'register'
  const caption = register ? '注册' : '登录'
  byId('entry').hidden = true
  byId('account').hidden = false
  byId('auth-title').textContent = caption
  byId('auth-submit').textContent = caption
  login.elements.password.autocomplete = register ? 'new-password' : 'current-password'
  login.elements.email.focus()
  notice('')
}

function showWelcome() {
  byId('account').hidden = true
  byId('entry').hidden = false
  login.reset()
}

byId('show-register').addEventListener('click', () => showAuth('register'))
byId('show-login').addEventListener('click', () => showAuth('login'))
byId('back').addEventListener('click', () => {
  showWelcome()
  byId(authMode === 'register' ? 'show-register' : 'show-login').focus()
  notice('')
})

function selectLine(line) {
  selected = line
  const version = ++selectionVersion
  for (const tile of byId('lines').children) {
    tile.setAttribute('aria-pressed', String(tile.textContent === line))
  }
  byId('line-title').textContent = line
  byId('detail').hidden = false
  const route = (canCollect || pilotLines.has(line)) ? routes[line] : null
  collect.hidden = !route || !canCollect
  byId('request').hidden = Boolean(route)
  notice('')
  if (route) {
    collect.reset()
    collect.elements.station.replaceChildren(...Object.keys(route).map(name => new Option(name, name)))
    setDirections()
    if (!canCollect) notice(user ? '此账号尚未获得采集权限。' : '请先注册或登录。')
  } else {
    byId('count').textContent = '开放请求'
    join.disabled = !client
    if (client) void updateRequestCount(line, version)
  }
}

function setDirections() {
  const directions = routes[selected][collect.elements.station.value]
  collect.elements.terminal.replaceChildren(...directions.map(direction =>
    new Option(direction.endsWith('环') ? direction : '往' + direction, direction)))
}

collect.elements.station.addEventListener('change', setDirections)

async function updateRequestCount(line, version) {
  const { data, error } = await client.rpc('opening_summary', { target: line })
  if (version !== selectionVersion) return
  if (error) {
    notice('暂时无法读取请求人数。')
    return
  }
  byId('count').textContent = '已有 ' + data.count + ' 人请求开放'
  join.textContent = data.joined ? '已请求' : '请求开放'
  join.disabled = data.joined
}

for (const line of lines) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'tile' + (pilotLines.has(line.name) ? ' open' : '')
  button.style.backgroundColor = line.color
  button.style.color = line.ink
  button.textContent = line.name
  button.setAttribute('aria-pressed', 'false')
  button.addEventListener('click', () => selectLine(line.name))
  byId('lines').append(button)
}

async function refreshAccount() {
  const { data } = await client.auth.getSession()
  user = data.session?.user
  canCollect = false
  if (user) {
    const result = await client.rpc('collector_enabled')
    canCollect = result.data === true
  }
  renderAccount()
  if (selected) selectLine(selected)
}

login.addEventListener('submit', async event => {
  event.preventDefault()
  if (!client) return notice('网站尚未配置账号服务。')
  const fields = Object.fromEntries(new FormData(login))
  const button = byId('auth-submit')
  button.disabled = true
  try {
    const redirect = new URL(location.pathname, location.origin).href
    const register = authMode === 'register'
    const { error } = register
      ? await client.auth.signUp({ ...fields, options: { emailRedirectTo: redirect } })
      : await client.auth.signInWithPassword(fields)
    if (error?.code === 'over_email_send_rate_limit' || error?.message === 'email rate limit exceeded') {
      return notice('验证邮件发送已达上限。请先检查收件箱和垃圾邮件，使用最新验证邮件；没有收到时请稍后再试。')
    }
    if (error?.code === 'email_not_confirmed') {
      return notice('邮箱尚未验证。请打开收到的验证邮件，确认后再登录。')
    }
    if (error) return notice('账号操作失败：' + error.message)
    login.reset()
    await refreshAccount()
    if (register && !user) showAuth('login')
    notice(register && !user ? '请打开验证邮件确认账号，再登录。'
      : canCollect ? '已登录，可以采集。' : '已登录，采集权限待开通。')
  } catch {
    notice('网络异常，请稍后重试。')
  } finally {
    button.disabled = false
  }
})

byId('logout').addEventListener('click', async () => {
  const { error } = await client.auth.signOut()
  if (error) return notice('退出失败，请重试。')
  selected = undefined
  ++selectionVersion
  collect.reset()
  byId('detail').hidden = true
  for (const tile of byId('lines').children) tile.setAttribute('aria-pressed', 'false')
  showWelcome()
  await refreshAccount()
  notice('已退出。')
})

join.addEventListener('click', async () => {
  if (!user) return notice('注册或登录后可以请求开放。')
  const line = selected
  const version = selectionVersion
  join.disabled = true
  try {
    const { error } = await client.rpc('request_opening', { target: line })
    if (error) throw error
    await updateRequestCount(line, version)
  } catch {
    if (version === selectionVersion) {
      notice('请求未确认，请重试。')
      join.disabled = false
    }
  }
})

collect.addEventListener('submit', async event => {
  event.preventDefault()
  if (!canCollect) return notice('此账号尚未获得采集权限。')
  const fields = Object.fromEntries(new FormData(collect))
  const seats = value => /^(?:[0-9]|[1-3][0-9]|40)(?:\+(?:[0-9]|[1-3][0-9]|40))?$/u.test(value)
  const left = fields.left.trim()
  const right = fields.right.trim()
  if ([left, right].some(value => value && !seats(value))) return notice('座位数请填 0–40，双排用加号连接。')
  const line = selected
  const version = selectionVersion
  const button = event.submitter
  button.disabled = true
  try {
    const { error } = await client.rpc('save_door', {
      target_line: line, target_station: fields.station, target_terminal: fields.terminal,
      door_label: fields.door.trim(), left_seats: left || null, right_seats: right || null,
      train_label: fields.train.trim() || null
    })
    if (error) throw error
    if (version === selectionVersion) {
      for (const key of ['door', 'left', 'right']) {
        if (collect.elements[key].value === fields[key]) collect.elements[key].value = ''
      }
      collect.elements.door.focus()
    }
    notice('已保存 ' + fields.station + ' · ' + fields.door + '，可继续录下一扇门。')
  } catch {
    notice('未确认保存，表单内容仍保留，可以重试。')
  } finally {
    button.disabled = false
  }
})

if (supabaseUrl && supabaseKey) {
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm')
    client = createClient(supabaseUrl, supabaseKey)
    await refreshAccount()
    if (selected && !Object.hasOwn(routes, selected)) join.disabled = false
  } catch {
    notice('账号服务连接失败，请检查网络后刷新。')
  }
} else {
  notice('预览模式。配置账号服务后即可注册和提交。')
}
