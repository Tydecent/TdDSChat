# 前端构建说明

前端工程（TypeScript 源码与全部构建配置）位于 `public/` 目录：

```
public/
  src/               TypeScript 源码（main.tsx 入口 + app/components/services 等）
  tsconfig.json      tsc 严格模式配置（noEmit，仅类型检查）
  rspack.config.ts   rspack 构建配置
  package.json       依赖与脚本（依赖由 pnpm-lock.yaml 锁定）
  pnpm-lock.yaml
  dist/              构建产物（pnpm build 输出，Flask 托管目录）
```

构建链与原工程一致（rspack + swc），产物输出到 `public/dist/`。

## 环境要求

- Node.js ≥ 20（验证版本：22.x）
- pnpm（验证版本：10.x）

## 安装与校验

```bash
cd public
pnpm install        # 依赖由 pnpm-lock.yaml 锁定，不引入蓝本之外的新依赖
pnpm type           # tsc 严格模式类型检查（strict + noUnusedLocals 等）
```

## 构建

```bash
cd public
pnpm build          # = rm -rf dist && NODE_ENV=production rspack build -c rspack.config.ts
```

产物输出到 `public/dist/`（`index.html`、`static/js`、`static/css`、`static/media`、`LICENSE`），
后端 `config.py` 的 `STATIC_DIST` 默认即指向该目录，无需再手工拷贝。

仓库自带脚本 `scripts/build_frontend.sh` 封装了同样的流程（进入 `public/` 安装依赖并构建）。

> 按任务约定，本次交付**未改动** `public/` 中原有的 `index.html`、`static/`、`LICENSE` 等文件；
> 新构建产物只写入 `public/dist/`。

## 开发调试

```bash
cd public
pnpm dev            # rspack 开发服务器（默认 http://localhost:8090，可配 API 代理）
```

## 与 public/ 现有产物的关系

- 86 个懒加载 chunk、CSS、字体与产物**字节级一致**；
- `main.js`、`async/5856`、`async/925` 仅因新增模块的内部 ID / 导出混淆名与 chunk 哈希而不同，运行行为与接口调用一致；
- 差异明细、映射表与假设清单见 `RECOVERY.md`。

## 运行时配置（可选）

前端默认工作在 **cloud 模式**（会话/设置存服务端、聊天经 `/api/proxy` 转发）。
如需切回纯本机模式（chat-demo 原行为），在页面加载前注入：

```html
<script>
  globalThis.__CHAT_CONFIG__ = { storage: 'local' }
</script>
```
