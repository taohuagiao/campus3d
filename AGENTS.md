# 给修改本项目的 Agent

- 本项目是纯静态站，直接修改 `index.html`；three.js 已在 `vendor/` 本地化，不要再引入 CDN。
- **每次修改完成后必须 `git add -A && git commit -m "..." && git push`**，push 即触发服务器自动部署上线；不要留未提交或未推送的改动。
- 不要提交 `reference/` 和 `preview.png`（已在 `.gitignore`）。
- 发版前用 `python3 -m http.server` 本地预览确认页面能正常加载，不要用 `file://` 直接打开。
- 详细说明见 `README.md`。
