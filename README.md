# campus3d

南校区 3D 沙盘，纯静态页面（无构建步骤、无后端）。

## 目录

- `index.html` — 整个站点（布局、样式、3D 场景与交互都在这里）
- `vendor/` — 本地 three.js 文件（`three.module.js`、`jsm/controls/OrbitControls.js`），`importmap` 用相对路径引用，**不依赖 CDN**
- `reference/` — 本地参考资料与原始图片（已 `.gitignore`，不部署）
- `preview.png` — 本地预览图（已 `.gitignore`）

## 本地预览

```bash
cd ~/campus3d
python3 -m http.server 8000
# 浏览器打开 http://127.0.0.1:8000/
```

不要直接双击 `index.html` 用 `file://` 打开（浏览器会拦截 ES module）。

## ⚠️ 修改后必须提交并推送

线上由服务器从 GitHub 自动拉取，**只改本地文件不会上线**。每次修改后执行：

```bash
cd ~/campus3d
git add -A
git commit -m "简述这次改动"
git push
```

push 后约 1 分钟服务器自动更新。

- 仓库：https://github.com/taohuagiao/campus3d （public，`main` 分支）
- `reference/`、`preview.png` 不提交，只保留在本地
- 不要重新引入 CDN 依赖；three.js 文件已在 `vendor/`

## 部署链路

本机 `~/campus3d` → GitHub `main` → 服务器 `/srv/campus3d`（定时 `git fetch && git reset --hard origin/main`）→ 服务器 nginx 内部端口 → Nginx Proxy Manager 子域名（HTTPS）
