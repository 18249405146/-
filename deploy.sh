#!/bin/bash
# ============================================
# 军费管理系统 - 服务器一键部署脚本
# 适用系统：Ubuntu 20.04 / 22.04 / Debian 11+
# 使用方法：bash deploy.sh
# ============================================

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  军费管理系统 - 服务器部署${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# 检查是否为 root
if [ "$EUID" -ne 0 ]; then
    echo -e "${YELLOW}提示：建议使用 root 用户执行，或使用 sudo${NC}"
    SUDO="sudo"
else
    SUDO=""
fi

# 1. 安装 Node.js
echo -e "${GREEN}[1/6] 安装 Node.js 20.x...${NC}"
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO bash -
    $SUDO apt-get install -y nodejs
    echo -e "${GREEN}Node.js 安装完成: $(node -v)${NC}"
else
    echo -e "${YELLOW}Node.js 已安装: $(node -v)${NC}"
fi

# 2. 安装 PM2
echo -e "${GREEN}[2/6] 安装 PM2 进程守护...${NC}"
if ! command -v pm2 &> /dev/null; then
    $SUDO npm install -g pm2
    echo -e "${GREEN}PM2 安装完成${NC}"
else
    echo -e "${YELLOW}PM2 已安装${NC}"
fi

# 3. 安装 Nginx
echo -e "${GREEN}[3/6] 安装 Nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    $SUDO apt-get update
    $SUDO apt-get install -y nginx
    echo -e "${GREEN}Nginx 安装完成${NC}"
else
    echo -e "${YELLOW}Nginx 已安装${NC}"
fi

# 4. 部署项目
echo -e "${GREEN}[4/6] 部署项目文件...${NC}"
DEPLOY_DIR="/var/www/junfei-system"
$SUDO mkdir -p $DEPLOY_DIR

# 如果当前目录有项目文件，复制过去
if [ -f "./server.js" ]; then
    $SUDO cp -r ./* $DEPLOY_DIR/
    echo -e "${GREEN}项目文件已复制到 $DEPLOY_DIR${NC}"
else
    echo -e "${YELLOW}请将项目文件上传到 $DEPLOY_DIR 后继续${NC}"
    echo -e "${YELLOW}上传命令示例: scp -r ./junfei-system/* root@你的服务器IP:/var/www/junfei-system/${NC}"
    read -p "项目文件已上传完成？按回车继续..."
fi

# 安装依赖
cd $DEPLOY_DIR
if [ ! -d "node_modules" ]; then
    echo -e "${GREEN}安装项目依赖...${NC}"
    npm install --production
fi

# 5. 启动 PM2
echo -e "${GREEN}[5/6] 启动服务...${NC}"
pm2 delete junfei 2>/dev/null || true
pm2 start server.js --name junfei
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null || true
echo -e "${GREEN}服务已启动，PM2 守护中${NC}"

# 6. 配置 Nginx
echo -e "${GREEN}[6/6] 配置 Nginx 反向代理...${NC}"
read -p "请输入你的域名（如 example.com，不带http）: " DOMAIN

if [ -z "$DOMAIN" ]; then
    echo -e "${YELLOW}未输入域名，跳过 Nginx 配置${NC}"
    echo -e "${YELLOW}你可以稍后手动配置，参考 nginx.conf 模板${NC}"
else
    NGINX_CONF="/etc/nginx/sites-available/junfei"
    $SUDO cat > $NGINX_CONF << EOF
server {
    listen 80;
    server_name $DOMAIN;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF
    $SUDO ln -sf $NGINX_CONF /etc/nginx/sites-enabled/junfei
    $SUDO rm -f /etc/nginx/sites-enabled/default
    $SUDO nginx -t && $SUDO systemctl reload nginx
    echo -e "${GREEN}Nginx 配置完成，域名: $DOMAIN${NC}"

    # 配置 HTTPS
    echo ""
    read -p "是否配置免费 HTTPS 证书？(y/n): " SETUP_SSL
    if [ "$SETUP_SSL" = "y" ] || [ "$SETUP_SSL" = "Y" ]; then
        echo -e "${GREEN}安装 Certbot 并申请证书...${NC}"
        $SUDO apt-get install -y certbot python3-certbot-nginx
        $SUDO certbot --nginx -d $DOMAIN --non-interactive --agree-tos --register-unsafely-without-email
        echo -e "${GREEN}HTTPS 证书配置完成${NC}"
    fi
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  部署完成！${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "访问地址: ${YELLOW}http://$DOMAIN${NC}"
echo -e "超级管理员: ${YELLOW}admin / admin123${NC}"
echo ""
echo -e "常用命令:"
echo -e "  查看状态: pm2 status"
echo -e "  查看日志: pm2 logs junfei"
echo -e "  重启服务: pm2 restart junfei"
echo -e "  停止服务: pm2 stop junfei"
echo ""
echo -e "${RED}重要：登录后请立即修改 admin 密码！${NC}"
echo ""
