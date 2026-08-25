# 军费管理系统 - 独立部署版

完全独立的军费管理网站，不依赖任何第三方平台，支持独立域名部署。

## 功能特性

- **账号体系**：角色编号作为唯一登录账号，用户自定义密码，支持注册/登录
- **军费自动核算**：总军费 = 资助总额 - 奖励支出总额，实时自动计算
- **资助管理**：录入、查看、修改、删除资助记录，自动同步军费
- **奖励管理**：发放前校验军费结余（不足拦截），发放自动扣减，撤销自动回补
- **成员管理**：角色编号、角色名、主城坐标、累计资助/奖励，增删改查、重置密码、禁用账号
- **权限体系**：
  - 超级管理员（绝对权限，不可删除降级）
  - 二级管理员（17个权限点颗粒化分配，5大模块自由组合）
  - 普通成员（仅查看个人数据和军费公示）
- **数据统计**：军费大盘、近30天收支趋势图、资助排行榜
- **操作日志**：所有管理员操作全程留痕，可追溯
- **响应式设计**：电脑/手机自适应

## 快速开始（本地运行）

### 环境要求
- Node.js 16+ （下载地址：https://nodejs.org/）

### 启动方式一：双击启动（推荐）
1. 确保已安装 Node.js
2. 双击 `启动.bat`
3. 浏览器打开 `http://localhost:3000`

### 启动方式二：命令行
```bash
cd junfei-system
npm install
node server.js
```

### 默认账号
- **超级管理员**：角色编号 `admin` / 密码 `admin123`
- **普通成员**：角色编号 `warrior001` / 密码 `123456`（另有4个测试成员）

> 登录后请立即修改超级管理员密码！

## 部署到服务器（绑定独立域名）

### 方案一：Linux 服务器（推荐）

#### 1. 安装 Node.js
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

#### 2. 上传项目
将整个 `junfei-system` 文件夹上传到服务器（如 `/var/www/junfei-system`）

#### 3. 安装依赖并启动
```bash
cd /var/www/junfei-system
npm install --production
node server.js
```

#### 4. 使用 PM2 守护进程（推荐，保证后台运行）
```bash
npm install -g pm2
pm2 start server.js --name junfei
pm2 save
pm2 startup   # 设置开机自启
```

#### 5. 配置 Nginx 反向代理（绑定域名）
```nginx
server {
    listen 80;
    server_name 你的域名.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

#### 6. 配置 HTTPS（免费证书）
```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot --nginx -d 你的域名.com
```

### 方案二：Windows 服务器

1. 安装 Node.js
2. 将项目文件夹放到服务器（如 `C:\junfei-system`）
3. 双击 `启动.bat` 或命令行运行 `node server.js`
4. 使用 [nssm](https://nssm.cc/) 将 Node 程序注册为 Windows 服务，实现开机自启
5. 配置 IIS 或 Nginx 反向代理到 3000 端口，绑定域名

### 方案三：虚拟主机（部分支持 Node.js 的主机）

如果虚拟主机支持 Node.js（如部分 cPanel 主机），可直接上传项目，在面板中设置启动文件为 `server.js`，端口由主机分配。

## 数据备份

所有数据存储在 `data.json` 文件中，定期备份此文件即可：
- 手动备份：复制 `data.json` 到安全位置
- 自动备份（Linux）：设置 cron 定时任务
  ```bash
  0 3 * * * cp /var/www/junfei-system/data.json /backup/data_$(date +\%Y\%m\%d).json
  ```

## 安全建议

1. **修改默认密码**：首次登录后立即修改 admin 密码
2. **修改 JWT 密钥**：编辑 `server.js` 中的 `JWT_SECRET` 为随机字符串
3. **修改端口**：编辑 `server.js` 中的 `PORT` 或设置环境变量
4. **启用 HTTPS**：生产环境必须配置 SSL 证书
5. **定期备份**：每日备份 `data.json`
6. **关闭注册**：成员稳定后，可在代码中关闭注册接口，改为管理员手动新增

## 权限点说明

| 模块 | 权限点 | 说明 |
|------|--------|------|
| 人员管理 | user:view | 查看成员列表 |
| | user:add | 新增成员 |
| | user:edit | 编辑成员信息 |
| | user:resetpwd | 重置成员密码 |
| | user:delete | 删除成员账号（仅超管） |
| 资助管理 | funding:view | 查看资助记录 |
| | funding:add | 录入资助 |
| | funding:edit | 修改资助记录 |
| | funding:delete | 删除资助记录（仅超管） |
| 奖励管理 | reward:view | 查看奖励记录 |
| | reward:add | 发放奖励 |
| | reward:edit | 修改奖励记录 |
| | reward:delete | 撤销奖励（仅超管） |
| 数据统计 | stats:view | 查看军费大盘 |
| | stats:export | 导出数据报表 |
| 操作日志 | log:view | 查看操作日志 |

## 技术栈

- 后端：Node.js + Express
- 数据存储：JSON 文件（零依赖，拷贝即用）
- 密码加密：bcryptjs
- 登录鉴权：JWT + httpOnly Cookie
- 前端：原生 HTML/CSS/JavaScript（无框架依赖）
- 图表：纯 SVG 绘制

## 目录结构

```
junfei-system/
├── server.js          # 后端服务主文件
├── package.json       # 依赖配置
├── 启动.bat           # Windows 一键启动脚本
├── README.md          # 说明文档
├── data.json          # 数据文件（自动生成）
└── public/
    └── index.html     # 前端页面（单页应用）
```
