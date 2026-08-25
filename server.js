const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'junfei_system_secret_key_2024_change_in_production';
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ============ JSON 文件数据库 ============
let db = { users: [], funding_records: [], reward_records: [], permissions: [], admin_permissions: [], operation_logs: [], counters: { id: 1 } };

function loadDB() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      db = JSON.parse(raw);
      if (!db.counters) db.counters = { id: 1 };
      ['users', 'funding_records', 'reward_records', 'permissions', 'admin_permissions', 'operation_logs'].forEach(k => {
        if (!db[k]) db[k] = [];
      });
    }
  } catch (e) {
    console.error('加载数据库失败:', e.message);
  }
}

function saveDB() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {
    console.error('保存数据库失败:', e.message);
  }
}

function nextId() {
  db.counters.id = (db.counters.id || 0) + 1;
  return db.counters.id;
}

loadDB();

// ============ 初始化数据 ============
const permData = [
  ['user:view', '查看成员列表', '人员管理'],
  ['user:add', '新增成员', '人员管理'],
  ['user:edit', '编辑成员信息', '人员管理'],
  ['user:resetpwd', '重置成员密码', '人员管理'],
  ['user:delete', '删除成员账号', '人员管理'],
  ['funding:view', '查看资助记录', '资助管理'],
  ['funding:add', '录入资助', '资助管理'],
  ['funding:edit', '修改资助记录', '资助管理'],
  ['funding:delete', '删除资助记录', '资助管理'],
  ['reward:view', '查看奖励记录', '奖励管理'],
  ['reward:add', '发放奖励', '奖励管理'],
  ['reward:edit', '修改奖励记录', '奖励管理'],
  ['reward:delete', '撤销奖励', '奖励管理'],
  ['stats:view', '查看军费大盘', '数据统计'],
  ['stats:export', '导出数据报表', '数据统计'],
  ['log:view', '查看操作日志', '操作日志'],
];

let needInit = db.permissions.length === 0;
if (needInit) {
  permData.forEach(([key, name, group]) => {
    db.permissions.push({ id: nextId(), perm_key: key, perm_name: name, perm_group: group });
  });
}

if (!db.users.find(u => u.role_id === 'admin')) {
  const hash = bcrypt.hashSync('admin123', 10);
  db.users.push({
    id: nextId(), role_id: 'admin', role_name: '超级管理员', password: hash,
    main_city: '0,0', role_type: 2, status: 1, create_time: new Date().toISOString(),
  });
  console.log('超级管理员已创建: admin / admin123');
  needInit = true;
}

if (db.users.filter(u => u.role_type < 2).length === 0) {
  const hash = bcrypt.hashSync('123456', 10);
  const demoUsers = [
    ['warrior001', '张飞', '123,456', 0],
    ['warrior002', '关羽', '234,567', 0],
    ['warrior003', '赵云', '345,678', 0],
    ['warrior004', '诸葛亮', '456,789', 1],
    ['warrior005', '刘备', '567,890', 0],
  ];
  demoUsers.forEach(([rid, rname, city, rtype]) => {
    db.users.push({ id: nextId(), role_id: rid, role_name: rname, password: hash, main_city: city, role_type: rtype, status: 1, create_time: new Date().toISOString() });
  });

  const demoFunding = [
    ['warrior001', 5000, '军费资助'],
    ['warrior002', 8000, '赛季资助'],
    ['warrior003', 3000, '日常资助'],
    ['warrior005', 10000, '大额资助'],
    ['warrior001', 2000, '追加资助'],
  ];
  demoFunding.forEach(([rid, amount, remark]) => {
    db.funding_records.push({ id: nextId(), role_id: rid, amount, funding_time: new Date().toISOString(), operator_id: 'admin', remark, create_time: new Date().toISOString() });
  });

  const demoRewards = [
    ['warrior001', 1000, '战功奖励'],
    ['warrior003', 500, '守城奖励'],
    ['warrior002', 2000, '攻城首功'],
  ];
  demoRewards.forEach(([rid, amount, reason]) => {
    db.reward_records.push({ id: nextId(), role_id: rid, amount, reason, reward_time: new Date().toISOString(), operator_id: 'admin', status: 1, remark: '', create_time: new Date().toISOString() });
  });

  ['user:view', 'funding:view', 'funding:add', 'reward:view', 'reward:add', 'stats:view'].forEach(pk => {
    db.admin_permissions.push({ id: nextId(), role_id: 'warrior004', perm_key: pk });
  });

  console.log('演示数据已初始化');
  needInit = true;
}

if (needInit) saveDB();

// ============ 工具函数 ============
function addLog(operator, action, detail, ip) {
  db.operation_logs.push({
    id: nextId(),
    operator_id: operator?.role_id || 'system',
    operator_name: operator?.role_name || '系统',
    action, detail: detail || '', ip: ip || '',
    create_time: new Date().toISOString(),
  });
  saveDB();
}

function getBalance() {
  const totalFunding = db.funding_records.reduce((s, r) => s + Number(r.amount), 0);
  const totalReward = db.reward_records.filter(r => r.status === 1).reduce((s, r) => s + Number(r.amount), 0);
  return { totalFunding, totalReward, balance: totalFunding - totalReward };
}

function paginate(arr, page, pageSize) {
  const total = arr.length;
  const start = (page - 1) * pageSize;
  const list = arr.slice(start, start + pageSize);
  return { total, list };
}

// ============ 鉴权中间件 ============
function auth(req, res, next) {
  let token = req.cookies?.mft_token;
  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7);
  }
  if (!token) return res.status(401).json({ error: '未登录' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.users.find(u => u.role_id === decoded.role_id);
    if (!user || user.status !== 1) return res.status(401).json({ error: '账号不可用' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: '登录已过期' });
  }
}

function requirePerm(permKey) {
  return (req, res, next) => {
    if (req.user.role_type === 2) return next();
    if (req.user.role_type === 1) {
      const has = db.admin_permissions.find(p => p.role_id === req.user.role_id && p.perm_key === permKey);
      if (has) return next();
    }
    res.status(403).json({ error: '无权限操作' });
  };
}

function requireAdmin(req, res, next) {
  if (req.user.role_type >= 1) return next();
  res.status(403).json({ error: '需要管理员权限' });
}

function requireSuperAdmin(req, res, next) {
  if (req.user.role_type === 2) return next();
  res.status(403).json({ error: '需要超级管理员权限' });
}

// ============ 认证路由 ============
app.post('/api/auth/login', (req, res) => {
  const { role_id, password } = req.body;
  if (!role_id || !password) return res.status(400).json({ error: '请填写角色编号和密码' });
  const user = db.users.find(u => u.role_id === role_id);
  if (!user) return res.status(401).json({ error: '角色编号不存在' });
  if (user.status !== 1) return res.status(401).json({ error: '账号已被禁用' });
  if (!bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: '密码错误' });

  const token = jwt.sign({ role_id: user.role_id, role_type: user.role_type }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('mft_token', token, { httpOnly: true, maxAge: 7 * 24 * 3600 * 1000, sameSite: 'lax' });

  let perms = [];
  if (user.role_type === 2) perms = db.permissions.map(p => p.perm_key);
  else if (user.role_type === 1) perms = db.admin_permissions.filter(p => p.role_id === user.role_id).map(p => p.perm_key);

  addLog(user, '登录', `${user.role_name} 登录系统`, req.ip);
  res.json({ role_id: user.role_id, role_name: user.role_name, main_city: user.main_city, role_type: user.role_type, permissions: perms });
});

app.post('/api/auth/register', (req, res) => {
  const { role_id, password, role_name, main_city } = req.body;
  if (!role_id || !password || !role_name) return res.status(400).json({ error: '请填写完整信息' });
  if (role_id.length < 2) return res.status(400).json({ error: '角色编号至少2位' });
  if (password.length < 6) return res.status(400).json({ error: '密码至少6位' });
  if (db.users.find(u => u.role_id === role_id)) return res.status(400).json({ error: '该角色编号已被注册' });

  const hash = bcrypt.hashSync(password, 10);
  db.users.push({ id: nextId(), role_id, role_name, password: hash, main_city: main_city || '', role_type: 0, status: 1, create_time: new Date().toISOString() });
  saveDB();
  addLog(null, '注册', `新成员注册: ${role_id} (${role_name})`, req.ip);
  res.json({ success: true, message: '注册成功，请登录' });
});

app.post('/api/auth/logout', (req, res) => { res.clearCookie('mft_token'); res.json({ success: true }); });

app.get('/api/auth/me', auth, (req, res) => {
  let perms = [];
  if (req.user.role_type === 2) perms = db.permissions.map(p => p.perm_key);
  else if (req.user.role_type === 1) perms = db.admin_permissions.filter(p => p.role_id === req.user.role_id).map(p => p.perm_key);
  res.json({ role_id: req.user.role_id, role_name: req.user.role_name, main_city: req.user.main_city, role_type: req.user.role_type, permissions: perms });
});

app.post('/api/auth/changepwd', auth, (req, res) => {
  const { old_password, new_password } = req.body;
  if (!old_password || !new_password) return res.status(400).json({ error: '请填写完整信息' });
  if (new_password.length < 6) return res.status(400).json({ error: '新密码至少6位' });
  if (!bcrypt.compareSync(old_password, req.user.password)) return res.status(400).json({ error: '原密码错误' });
  req.user.password = bcrypt.hashSync(new_password, 10);
  saveDB();
  addLog(req.user, '修改密码', '修改个人登录密码', req.ip);
  res.json({ success: true });
});

// ============ 统计路由 ============
app.get('/api/stats/overview', auth, (req, res) => {
  const { balance, totalFunding, totalReward } = getBalance();
  const userCount = db.users.filter(u => u.role_type < 2).length;
  const today = new Date().toISOString().slice(0, 10);
  const todayFunding = db.funding_records.filter(r => r.funding_time?.slice(0, 10) === today).reduce((s, r) => s + Number(r.amount), 0);
  const todayReward = db.reward_records.filter(r => r.status === 1 && r.reward_time?.slice(0, 10) === today).reduce((s, r) => s + Number(r.amount), 0);

  const trend = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
    const f = db.funding_records.filter(r => r.funding_time?.slice(0, 10) === ds).reduce((s, r) => s + Number(r.amount), 0);
    const r = db.reward_records.filter(x => x.status === 1 && x.reward_time?.slice(0, 10) === ds).reduce((s, x) => s + Number(x.amount), 0);
    trend.push({ date: ds, funding: f, reward: r, net: f - r });
  }
  res.json({ balance, totalFunding, totalReward, userCount, todayFunding, todayReward, trend });
});

app.get('/api/stats/ranking', auth, (req, res) => {
  const ranking = db.users.filter(u => u.role_type < 2).map(u => ({
    role_id: u.role_id, role_name: u.role_name,
    total_funding: db.funding_records.filter(r => r.role_id === u.role_id).reduce((s, r) => s + Number(r.amount), 0),
    total_reward: db.reward_records.filter(r => r.role_id === u.role_id && r.status === 1).reduce((s, r) => s + Number(r.amount), 0),
  })).sort((a, b) => b.total_funding - a.total_funding).slice(0, 20);
  res.json(ranking);
});

// ============ 成员管理路由 ============
app.get('/api/users', auth, requireAdmin, requirePerm('user:view'), (req, res) => {
  const { page = 1, pageSize = 20, keyword = '' } = req.query;
  let list = db.users.filter(u => u.role_type < 2);
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(u => u.role_id.toLowerCase().includes(kw) || u.role_name.toLowerCase().includes(kw));
  }
  list = list.sort((a, b) => new Date(b.create_time) - new Date(a.create_time));
  list = list.map(u => ({
    ...u,
    total_funding: db.funding_records.filter(r => r.role_id === u.role_id).reduce((s, r) => s + Number(r.amount), 0),
    total_reward: db.reward_records.filter(r => r.role_id === u.role_id && r.status === 1).reduce((s, r) => s + Number(r.amount), 0),
  }));
  const result = paginate(list, parseInt(page), parseInt(pageSize));
  res.json(result);
});

app.post('/api/users', auth, requireAdmin, requirePerm('user:add'), (req, res) => {
  const { role_id, role_name, password, main_city } = req.body;
  if (!role_id || !role_name || !password) return res.status(400).json({ error: '请填写完整信息' });
  if (db.users.find(u => u.role_id === role_id)) return res.status(400).json({ error: '角色编号已存在' });
  const hash = bcrypt.hashSync(password, 10);
  db.users.push({ id: nextId(), role_id, role_name, password: hash, main_city: main_city || '', role_type: 0, status: 1, create_time: new Date().toISOString() });
  saveDB();
  addLog(req.user, '新增成员', `新增成员: ${role_id} (${role_name})`, req.ip);
  res.json({ success: true });
});

app.put('/api/users/:role_id', auth, requireAdmin, requirePerm('user:edit'), (req, res) => {
  const target = db.users.find(u => u.role_id === req.params.role_id);
  if (!target) return res.status(404).json({ error: '成员不存在' });
  if (target.role_type === 2) return res.status(403).json({ error: '不能修改超级管理员' });
  const { role_name, main_city, status } = req.body;
  if (role_name !== undefined) target.role_name = role_name;
  if (main_city !== undefined) target.main_city = main_city;
  if (status !== undefined) target.status = status;
  saveDB();
  addLog(req.user, '编辑成员', `编辑成员: ${req.params.role_id}`, req.ip);
  res.json({ success: true });
});

app.post('/api/users/:role_id/resetpwd', auth, requireAdmin, requirePerm('user:resetpwd'), (req, res) => {
  const { new_password } = req.body;
  if (!new_password || new_password.length < 6) return res.status(400).json({ error: '密码至少6位' });
  const target = db.users.find(u => u.role_id === req.params.role_id);
  if (!target) return res.status(404).json({ error: '成员不存在' });
  if (target.role_type === 2) return res.status(403).json({ error: '不能重置超级管理员密码' });
  target.password = bcrypt.hashSync(new_password, 10);
  saveDB();
  addLog(req.user, '重置密码', `重置成员密码: ${req.params.role_id}`, req.ip);
  res.json({ success: true });
});

app.delete('/api/users/:role_id', auth, requireSuperAdmin, requirePerm('user:delete'), (req, res) => {
  const idx = db.users.findIndex(u => u.role_id === req.params.role_id);
  if (idx === -1) return res.status(404).json({ error: '成员不存在' });
  const target = db.users[idx];
  if (target.role_type === 2) return res.status(403).json({ error: '不能删除超级管理员' });
  db.users.splice(idx, 1);
  db.admin_permissions = db.admin_permissions.filter(p => p.role_id !== req.params.role_id);
  saveDB();
  addLog(req.user, '删除成员', `删除成员: ${req.params.role_id} (${target.role_name})`, req.ip);
  res.json({ success: true });
});

// ============ 资助管理路由 ============
app.get('/api/funding', auth, requireAdmin, requirePerm('funding:view'), (req, res) => {
  const { page = 1, pageSize = 20, role_id = '', keyword = '' } = req.query;
  let list = [...db.funding_records];
  if (role_id) list = list.filter(r => r.role_id === role_id);
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(r => r.role_id.toLowerCase().includes(kw) || (r.remark || '').toLowerCase().includes(kw));
  }
  list = list.sort((a, b) => new Date(b.funding_time) - new Date(a.funding_time));
  list = list.map(r => ({ ...r, role_name: db.users.find(u => u.role_id === r.role_id)?.role_name || '-' }));
  res.json(paginate(list, parseInt(page), parseInt(pageSize)));
});

app.get('/api/funding/mine/list', auth, (req, res) => {
  const list = db.funding_records.filter(r => r.role_id === req.user.role_id)
    .sort((a, b) => new Date(b.funding_time) - new Date(a.funding_time))
    .map(r => ({ ...r, role_name: req.user.role_name }));
  res.json(list);
});

app.post('/api/funding', auth, requireAdmin, requirePerm('funding:add'), (req, res) => {
  const { role_id, amount, remark, funding_time } = req.body;
  if (!role_id || !amount || amount <= 0) return res.status(400).json({ error: '请填写有效的角色编号和金额' });
  if (!db.users.find(u => u.role_id === role_id)) return res.status(404).json({ error: '该角色编号不存在' });
  const record = { id: nextId(), role_id, amount: Number(amount), funding_time: funding_time || new Date().toISOString(), operator_id: req.user.role_id, remark: remark || '', create_time: new Date().toISOString() };
  db.funding_records.push(record);
  saveDB();
  addLog(req.user, '录入资助', `为 ${role_id} 录入资助 ${amount}`, req.ip);
  res.json({ success: true, id: record.id });
});

app.put('/api/funding/:id', auth, requireAdmin, requirePerm('funding:edit'), (req, res) => {
  const record = db.funding_records.find(r => r.id === parseInt(req.params.id));
  if (!record) return res.status(404).json({ error: '记录不存在' });
  const { amount, remark, funding_time } = req.body;
  if (amount !== undefined) record.amount = Number(amount);
  if (remark !== undefined) record.remark = remark;
  if (funding_time) record.funding_time = funding_time;
  saveDB();
  addLog(req.user, '修改资助', `修改资助记录 #${req.params.id}`, req.ip);
  res.json({ success: true });
});

app.delete('/api/funding/:id', auth, requireSuperAdmin, requirePerm('funding:delete'), (req, res) => {
  const idx = db.funding_records.findIndex(r => r.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: '记录不存在' });
  const record = db.funding_records[idx];
  db.funding_records.splice(idx, 1);
  saveDB();
  addLog(req.user, '删除资助', `删除资助记录 #${req.params.id} (${record.role_id}: ${record.amount})`, req.ip);
  res.json({ success: true });
});

// ============ 奖励管理路由 ============
app.get('/api/rewards', auth, requireAdmin, requirePerm('reward:view'), (req, res) => {
  const { page = 1, pageSize = 20, role_id = '', keyword = '' } = req.query;
  let list = [...db.reward_records];
  if (role_id) list = list.filter(r => r.role_id === role_id);
  if (keyword) {
    const kw = keyword.toLowerCase();
    list = list.filter(r => r.role_id.toLowerCase().includes(kw) || (r.reason || '').toLowerCase().includes(kw));
  }
  list = list.sort((a, b) => new Date(b.reward_time) - new Date(a.reward_time));
  list = list.map(r => ({ ...r, role_name: db.users.find(u => u.role_id === r.role_id)?.role_name || '-' }));
  res.json(paginate(list, parseInt(page), parseInt(pageSize)));
});

app.get('/api/rewards/mine/list', auth, (req, res) => {
  const list = db.reward_records.filter(r => r.role_id === req.user.role_id)
    .sort((a, b) => new Date(b.reward_time) - new Date(a.reward_time))
    .map(r => ({ ...r, role_name: req.user.role_name }));
  res.json(list);
});

app.post('/api/rewards', auth, requireAdmin, requirePerm('reward:add'), (req, res) => {
  const { role_id, amount, reason, remark, reward_time } = req.body;
  if (!role_id || !amount || amount <= 0) return res.status(400).json({ error: '请填写有效的角色编号和金额' });
  if (!db.users.find(u => u.role_id === role_id)) return res.status(404).json({ error: '该角色编号不存在' });
  const { balance } = getBalance();
  if (Number(amount) > balance) return res.status(400).json({ error: `军费不足，当前结余 ${balance}，无法发放 ${amount}` });
  const record = { id: nextId(), role_id, amount: Number(amount), reason: reason || '', remark: remark || '', operator_id: req.user.role_id, reward_time: reward_time || new Date().toISOString(), status: 1, create_time: new Date().toISOString() };
  db.reward_records.push(record);
  saveDB();
  addLog(req.user, '发放奖励', `向 ${role_id} 发放奖励 ${amount}，原因: ${reason || ''}`, req.ip);
  res.json({ success: true, id: record.id });
});

app.put('/api/rewards/:id', auth, requireAdmin, requirePerm('reward:edit'), (req, res) => {
  const record = db.reward_records.find(r => r.id === parseInt(req.params.id));
  if (!record) return res.status(404).json({ error: '记录不存在' });
  const { amount, reason, remark, reward_time } = req.body;
  if (amount !== undefined) record.amount = Number(amount);
  if (reason !== undefined) record.reason = reason;
  if (remark !== undefined) record.remark = remark;
  if (reward_time) record.reward_time = reward_time;
  saveDB();
  addLog(req.user, '修改奖励', `修改奖励记录 #${req.params.id}`, req.ip);
  res.json({ success: true });
});

app.post('/api/rewards/:id/revoke', auth, requireSuperAdmin, requirePerm('reward:delete'), (req, res) => {
  const record = db.reward_records.find(r => r.id === parseInt(req.params.id));
  if (!record) return res.status(404).json({ error: '记录不存在' });
  record.status = 0;
  saveDB();
  addLog(req.user, '撤销奖励', `撤销奖励记录 #${req.params.id} (${record.role_id}: ${record.amount})`, req.ip);
  res.json({ success: true });
});

// ============ 权限管理路由 ============
app.get('/api/permissions', auth, requireSuperAdmin, (req, res) => {
  const groups = {};
  db.permissions.forEach(p => {
    if (!groups[p.perm_group]) groups[p.perm_group] = [];
    groups[p.perm_group].push(p);
  });
  res.json(groups);
});

app.get('/api/admins', auth, requireSuperAdmin, (req, res) => {
  const admins = db.users.filter(u => u.role_type === 1).map(u => ({
    role_id: u.role_id, role_name: u.role_name, main_city: u.main_city, status: u.status, create_time: u.create_time,
    permissions: db.admin_permissions.filter(p => p.role_id === u.role_id).map(p => p.perm_key),
  }));
  res.json(admins);
});

app.post('/api/admins/:role_id', auth, requireSuperAdmin, (req, res) => {
  const user = db.users.find(u => u.role_id === req.params.role_id);
  if (!user) return res.status(404).json({ error: '成员不存在' });
  if (user.role_type === 2) return res.status(403).json({ error: '不能修改超级管理员' });
  user.role_type = 1;
  saveDB();
  addLog(req.user, '升级管理员', `将 ${req.params.role_id} (${user.role_name}) 升级为二级管理员`, req.ip);
  res.json({ success: true });
});

app.delete('/api/admins/:role_id', auth, requireSuperAdmin, (req, res) => {
  const user = db.users.find(u => u.role_id === req.params.role_id);
  if (!user) return res.status(404).json({ error: '成员不存在' });
  if (user.role_type === 2) return res.status(403).json({ error: '不能降级超级管理员' });
  user.role_type = 0;
  db.admin_permissions = db.admin_permissions.filter(p => p.role_id !== req.params.role_id);
  saveDB();
  addLog(req.user, '降级管理员', `将 ${req.params.role_id} (${user.role_name}) 降级为普通成员`, req.ip);
  res.json({ success: true });
});

app.put('/api/admins/:role_id/permissions', auth, requireSuperAdmin, (req, res) => {
  const { permissions } = req.body;
  if (!Array.isArray(permissions)) return res.status(400).json({ error: '权限格式错误' });
  const user = db.users.find(u => u.role_id === req.params.role_id);
  if (!user || user.role_type !== 1) return res.status(400).json({ error: '该成员不是二级管理员' });
  db.admin_permissions = db.admin_permissions.filter(p => p.role_id !== req.params.role_id);
  permissions.forEach(pk => { db.admin_permissions.push({ id: nextId(), role_id: req.params.role_id, perm_key: pk }); });
  saveDB();
  addLog(req.user, '分配权限', `为 ${req.params.role_id} 分配 ${permissions.length} 项权限`, req.ip);
  res.json({ success: true });
});

// ============ 操作日志路由 ============
app.get('/api/logs', auth, requireAdmin, requirePerm('log:view'), (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  const list = [...db.operation_logs].sort((a, b) => new Date(b.create_time) - new Date(a.create_time));
  res.json(paginate(list, parseInt(page), parseInt(pageSize)));
});

// ============ 前端路由 ============
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('========================================');
  console.log('  军费管理系统已启动');
  console.log(`  访问地址: http://localhost:${PORT}`);
  console.log('  超级管理员: admin / admin123');
  console.log('========================================');
});
