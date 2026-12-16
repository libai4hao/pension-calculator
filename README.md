# pension-calculator

按地区和规则年份估算每月养老金的单页应用。Vue 3 + Vue CLI 5，计算规则外置为 JSON，构建产物可离线部署。

> 结果仅用于粗略估算，不能作为实际待遇依据。真实待遇以社保经办机构核定为准。

## 功能

- 支持上海、重庆两地 2023 年规则，新增地区/年份只需改 `src/data/rules.json` 并补一条地区文案
- 输出三段式明细：基础养老金、个人账户养老金、过渡性养老金
- 本人指数化月平均缴费工资可选，留空按缴费指数 1.0 处理
- 计发月数优先读规则配置，缺失的年龄回落到国标 40~70 岁表
- 输入有上限保护：缴费年限/过渡年限 0~80，平均工资与指数化工资 ≤ 10 亿，个人账户余额 ≤ 1 万亿，过渡年限不能大于缴费年限，非数字或超限输入按字段报错；表单关闭浏览器原生校验拦截，金额与年限支持任意小数步进，所有错误统一走本地化校验文案
- 结果可导出为 JSON / PNG / PDF（PNG、PDF 依赖按需动态加载，首屏约 173 KiB，不含导出依赖）；导出只使用最近一次成功计算的输入快照，修改表单或规则年份后旧结果会被清空，避免导出数据与显示结果失配
- 中英文双语，按浏览器语言自动切换
- 可选的访问日志服务：Express + MongoDB（前端暂未接入）

## 前置要求

- Node.js >= 18（开发时使用 22.x 验证）
- Yarn 1.22+
- MongoDB 仅日志服务需要，不启动服务可不装

## 快速开始

```
yarn install
yarn serve          # 开发模式，http://localhost:9081
yarn build          # 生产构建，产物在 dist/
```

## 命令

| 命令 | 说明 |
| --- | --- |
| `yarn serve` | 开发服务器，端口 9081 |
| `yarn build` | 生产构建到 `dist/` |
| `yarn lint` | ESLint 检查（`vue-cli-service lint`） |
| `yarn format` | Prettier 格式化 `src`、`tests`、`server` 与根目录 JS |
| `yarn format:check` | 只校验格式，不写文件，适合 CI |
| `yarn test:unit` | Jest 单元测试 |
| `yarn verify` | 依次跑格式校验、Lint、单测、构建 |
| `yarn server` | 启动访问日志服务，默认 http://localhost:3000 |

## 目录

```
public/index.html                      HTML 模板（lang、页面标题）
src/
  components/PensionCalculator.vue     表单、结果、导出
  composables/usePensionCalculator.js  唯一一份计算逻辑
  data/rules.json                      地区 / 年份维度的规则配置
  locales/{zh,en}.json                 文案
  main.js                              i18n 初始化与挂载
tests/unit/                            计算逻辑、组件、接口三类测试
server/                                访问日志接口（可选）
  app.js                               组装 Express（便于接口测试）
  index.js                             启动、Mongo 连接、优雅退出
  models/userLog.js                    日志 Schema
  routes/api.js                        POST /api/log
docs/design.md                         需求边界、计算口径、规则扩展方式
```

## 计算口径

```
基础养老金   = (当地月平均工资 + 本人指数化月平均缴费工资) / 2 × 缴费年限 × 计发比例
个人账户养老金 = 个人账户余额 / 计发月数
过渡性养老金  = 本人指数化月平均缴费工资 × 过渡年限 × 过渡系数 × 覆盖比例
合计          = 三者相加
```

系数全部来自 `rules.json`，改规则不需要动代码。参数含义与扩展步骤见 [docs/design.md](docs/design.md)。

## 访问日志服务

服务端起在 3000 端口，依赖本机 MongoDB；连不上时仍会启动，`GET /health` 返回 `mongo: false`。默认仅监听 `127.0.0.1` 且不发送 CORS 允许头；需要外部访问或浏览器跨域调用时，通过 `HOST`、`CORS_ORIGIN` 显式放开，并自行增加鉴权/限流等保护。

复制 `.env.example` 为 `.env` 可覆盖默认值：

```
PORT=3000
HOST=127.0.0.1
MONGO_URI=mongodb://127.0.0.1:27017/pension_calculator
# CORS_ORIGIN=http://localhost:9081
```

### 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/health` | 返回 `{ status, mongo, uptime }` |
| `POST` | `/api/log` | 请求体 `{ "region": "shanghai" }`，写一条访问记录 |

返回码：

- `201` 写入成功
- `400 invalid_request` 请求体不是合法 JSON
- `413 invalid_request` 请求体超过 16kb
- `400 invalid_body` 请求体是 JSON 数组（接口只接受对象类型请求体）
- `400 invalid_region` 缺 region、不是字符串或超过 32 字符
- `503 storage_unavailable` MongoDB 未连接（直接失败，不用 mongoose 缓冲等超时）
- `500 storage_error` MongoDB 写入失败
- `404 not_found` 未知路径统一返回 JSON

`ip` 一律取请求来源，不接受客户端传入。前端当前未调用这些接口。

## 开发约定

- 格式化以 `.prettierrc` 为准（单引号、不加分号、行宽 100、LF），提交前跑 `yarn verify`
- 计算逻辑只改 `src/composables/usePensionCalculator.js`，组件不重复实现公式与校验
- 计算层只抛带 `code` 的错误，文案统一走 `locales/*.json` 的 `errors.<code>`，不在逻辑里写自然语言
- 规则与文案要成对更新：`rules.json` 加地区，`locales/*.json` 同步加 `regions` 文案

## 已知限制

- 不计个人账户记账利率、养老金年度上调、延迟退休等动态因素
- 过渡性养老金的覆盖比例按规则配置的单一系数处理，未细分视同缴费年限的省别差异
- 计发月数表覆盖 40~70 整数岁，超出范围或非整数年龄直接报错而不是估算
- 输入上限偏宽松（年限 80 年、金额 10 亿/1 万亿），只用于拦截明显不合理的输入与浮点溢出；业务交叉校验只做了「过渡年限 ≤ 缴费年限」一条

## 许可

私有项目，未开放许可。
