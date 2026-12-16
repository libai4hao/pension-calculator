# pension-calculator

按地区和规则年份估算每月养老金并对比方案的本地单页应用。Vue 3 + Vite 8（Bun 1.4.5 管理依赖与脚本），计算规则外置为 JSON，构建产物可离线部署，表单与方案数据只保存在本机浏览器，不上传服务器。

> 结果与参考区间仅用于粗略估算，不能作为实际待遇依据。真实待遇以社保经办机构核定为准。

## 功能

- 支持上海、重庆两地 2023–2026 年规则（2026 为当前规则），新增地区/年份需同步改 `src/data/rules.json`、`src/data/ruleMeta.json` 并补一条地区文案
- 输出分项明细：基础养老金、个人账户养老金、过渡性养老金，并展示每段公式的实际代入值与结果；上海可选填 1993–1997 年虚账实记总额，按 ÷120 单列计入“虚账实记养老金”
- 虚账实记金额仅上海显示，留空按 0 计，不影响默认结果与重庆口径；切换地区时自动清空
- 每个输入字段附带填写说明与换算示例；本人指数化月平均缴费工资可选，支持按 60%~300% 缴费档次快速代入，留空按缴费指数 1.0 处理
- 结果附带粗估参考区间（缴费年限 ±1 年、账户余额 ±10%）、计算依据与假设；`ruleMeta.json` 标记历史年份规则可能过时，界面给出提示与规则来源
- 计发月数优先读规则配置，缺失的年龄回落到国标 40~70 岁表
- 输入有上限保护：平均工资 (0, 10 亿]、指数化工资留空或 (0, 10 亿]、缴费年限/过渡年限 0~80、个人账户余额 0~1 万亿、上海虚账实记金额留空或 [0, 10 亿]，过渡年限不能大于缴费年限，非数字或超限输入按字段报错；退休年龄须为 40~70 整数；缴费年限、个人账户余额、过渡年限与虚账实记金额留空按 0 参与计算
- 表单关闭浏览器原生校验拦截，金额与年限支持任意小数步进，所有错误统一走本地化校验文案
- 结果可导出为 JSON / PNG / PDF（导出依赖按需动态加载，首屏不含导出依赖）：PDF 使用嵌入 Noto Sans SC 子集字体的文本排版（可选中检索、按行自动分页），PNG 使用 html2canvas 截图；导出只使用最近一次成功计算的输入快照，修改表单或规则年份后旧结果保留但标记「已过期」、禁用导出并可一键重算，修改回原值可恢复；导出失败时清空生成时间并提示
- 最多保存 3 个本地方案，刷新后仍保留，支持载入、二次确认删除与并排对比（含各方案相对第一个方案的差额）；方案存 `localStorage`，读取时校验完整字段并用当前规则重算比对结果，损坏或过期数据自动过滤，存储不可用时降级为仅当前页面有效
- 支持导入本应用导出的 JSON 恢复参数并自动重算：文件上限 256 KB，先做全字段严格校验，非法文件不修改表单并统一提示导入失败
- 中英文双语，支持页面按钮手动切换并记住选择（默认按浏览器语言），切换时同步 `<html lang>` 与页面标题
- 导出物包含生成时间与免责声明；JSON 含完整输入快照、粗估区间与规则元信息，PNG/PDF 含公式代入值、退休年龄、规则依据、生成时间与免责声明（PDF 还带页脚免责声明与页码）
- 可选的访问日志服务：Express + MongoDB（前端暂未接入）

## 前置要求

- Node.js >= 22（Vite 构建与 Vitest 由 Node 运行，已在 22.x 验证）
- Bun >= 1.4.5（用于安装依赖和执行脚本；Vite 构建与 Vitest 仍由 Node 运行）
- Playwright E2E：CI 使用 Chromium；本地可设置 `PLAYWRIGHT_CHANNEL=chrome` 复用系统 Chrome
- MongoDB 仅日志服务需要，不启动服务可不装

## 快速开始

```
bun install
bun run serve       # 开发模式，http://localhost:9081
bun run build       # 生产构建，产物在 dist/
```

首次克隆可直接 `bun install`。从 Yarn/npm 切换或在旧依赖目录上操作时，先清理旧 `node_modules` 再执行 `bun install --frozen-lockfile`，避免旧依赖目录残留导致解析错挂。依赖默认通过 `bunfig.toml` 使用 npmmirror 镜像。

## 命令

| 命令 | 说明 |
| --- | --- |
| `bun run serve` | Vite 开发服务器，端口 9081 |
| `bun run build` | Vite 生产构建到 `dist/` |
| `bun run preview` | 预览生产构建，端口 9081 |
| `bun run lint` | ESLint 9 检查（Flat Config，`eslint.config.mjs`） |
| `bun run format` | Prettier 格式化 `src`、`tests`、`server` 与根目录 JS/MJS |
| `bun run format:check` | 只校验格式，不写文件，适合 CI |
| `bun run test:unit` | Vitest 单元测试（jsdom） |
| `bun run test:unit:watch` | Vitest 监听模式 |
| `bun run test:e2e` | Playwright 端到端与 320/375/414px 布局检查（需 Chromium 或 `PLAYWRIGHT_CHANNEL=chrome`） |
| `bun run verify` | 依次跑格式校验、Lint、单测、构建 |
| `bun run server` | 启动访问日志服务，默认 http://localhost:3000 |

GitHub Actions CI（`.github/workflows/ci.yml`）在 push 到 `master` 与 pull request 时运行两个 job：`verify` 执行 `bun install --frozen-lockfile` 与 `bun run verify`；`e2e` 安装 Chromium 后执行 `bun run build` 与 `bun run test:e2e`。

## 目录

```
index.html                             Vite HTML 入口（lang、页面标题）
public/favicon.ico                     站点图标
vite.config.mjs                        Vite 构建、路径别名与开发服务器配置
vitest.config.mjs                      Vitest 单元测试配置（jsdom）
playwright.config.mjs                  Playwright E2E 配置（预览端口 9082）
src/
  components/PensionCalculator.vue     表单、结果解释、方案载入、JSON 导入
  composables/usePensionCalculator.js  唯一一份计算逻辑（含粗估区间）
  composables/usePensionExport.js      JSON / PNG / PDF 导出（PDF 按需加载字体与排版模块）
  composables/useSavedPlans.js         方案校验、本地持久化与对比
  utils/pensionPdf.js                  养老金结果 PDF 文本排版与自动分页
  assets/fonts/NotoSansSC-Subset.ttf   PDF 用 Noto Sans SC 子集字体（OFL，见同目录 OFL.txt）
  utils/storage.js                     localStorage 安全读写（失败静默降级）
  utils/schema.js                      规则、元信息与存储字段的运行时 schema 校验
  data/rules.json                      地区 / 年份维度的规则配置
  data/ruleMeta.json                   规则更新时间与过时标记
  locales/{zh,en}.json                 文案
  main.js                              i18n 初始化与挂载
tests/unit/                            计算逻辑、组件、接口、方案存储与退出逻辑等单测（Vitest）
tests/e2e/                             Playwright 冒烟、导出与 320/375/414px 窄屏检查
server/                                访问日志接口（可选）
  app.js                               组装 Express（便于接口测试）
  index.js                             启动、Mongo 连接与信号处理
  shutdown.js                          优雅退出（关闭 HTTP 服务与 Mongoose 连接）
  models/userLog.js                    日志 Schema
  routes/api.js                        POST /api/log
docs/design.md                         需求边界、计算口径、规则扩展方式
eslint.config.mjs                      ESLint 9 Flat Config
.github/workflows/ci.yml               GitHub Actions CI（verify + Playwright E2E）
```

## 计算口径

```
基础养老金   = (当地月平均工资 + 本人指数化月平均缴费工资) / 2 × 缴费年限 × 计发比例
个人账户养老金 = 个人账户余额 / 计发月数
过渡性养老金  = 过渡计发基数 × 过渡年限 × 过渡系数 × 覆盖比例
虚账实记养老金 = 上海虚账实记总额 ÷ virtualAccountDivisor（默认 120，选填，留空按 0）
合计          = 基础 + 个人账户 + 过渡性 + 虚账实记
```

过渡计发基数按地区口径配置：上海为当地月平均工资（1.2%），重庆为平均工资与指数化工资的平均值（1.4%）。上海地区另支持选填 1993–1997 年虚账实记总额，按 ÷120 单列计入过渡性养老金口径，留空按 0 计。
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

- 格式化以 `.prettierrc` 为准（单引号、不加分号、行宽 100、LF），提交前跑 `bun run verify`；涉及布局或导出改动时再跑 `bun run test:e2e`
- 计算逻辑只改 `src/composables/usePensionCalculator.js`，组件不重复实现公式与校验
- 计算层只抛带 `code` 的错误，文案统一走 `locales/*.json` 的 `errors.<code>`，不在逻辑里写自然语言
- 规则与文案要成对更新：`rules.json` 加地区，`locales/*.json` 同步加 `regions` 文案
- 规则、规则元信息与方案存储的运行时校验收敛在 `src/utils/schema.js`（输入校验仍在 `validateInputs()`），改结构时同步维护

## 已知限制

- 不计个人账户记账利率、养老金年度上调、延迟退休等动态因素
- 内置规则覆盖上海、重庆 2023–2026 年口径，过渡性养老金按地区公式分别计算；2026 为当前规则，历史年份在界面标记可能过时；上海过渡性养老金支持另填 1993–1997 年虚账实记 ÷ 120 部分（选填，留空按 0），最新政策仍以当地人社部门为准
- PDF 已改为文本排版（嵌入 Noto Sans SC 子集字体，按行/块自动分页，可选中检索）；字体子集覆盖当前中英文界面与数字字符，新增界面文案后若出现缺字需重新生成子集字体（方法见 docs/design.md）。PNG 仍为整张截图，长内容会得到一张长图
- 计发月数表覆盖 40~70 整数岁，超出范围或非整数年龄直接报错而不是估算
- 输入上限偏宽松（年限 80 年、金额 10 亿/1 万亿，虚账实记 0~10 亿），只用于拦截明显不合理的输入与浮点溢出；业务交叉校验只做了「过渡年限 ≤ 缴费年限」一条
- 粗估参考区间只是按缴费年限 ±1 年、个人账户余额 ±10% 重算得到的敏感性范围，不是官方置信区间
- 方案与语言偏好只存 `localStorage`（方案上限 3 个），无痕模式或禁用存储时降级为仅当前页面有效
- 导入只接受本应用导出格式（或同结构 JSON：合法 `region`、`version`、数值字段且通过完整输入校验；上海可选带 `virtualAccountAmount`，兼容旧导出的缺省字段），文件大小上限 256 KB

## 许可

- 项目代码暂未添加开源许可证。
- 内置 PDF 字体 `src/assets/fonts/NotoSansSC-Subset.ttf` 来自 Noto Sans SC，适用 SIL Open Font License 1.1（见 `src/assets/fonts/OFL.txt`）。
