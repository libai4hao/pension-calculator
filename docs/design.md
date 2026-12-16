# 设计说明

本文汇总 pension-calculator 的需求边界、计算口径、规则配置方式与取舍记录，替代仓库早期三份方案草稿（`REME.md`、`REME00.md`、`REME01.md`，已于 2026-12 归纳进本文后移除）。

## 1. 需求范围

当前实现（v0.1）：

- 按「地区 + 规则年份」估算退休后每月养老金，覆盖上海、重庆 2023–2026 年规则
- 输出分项明细：基础养老金、个人账户养老金、过渡性养老金；上海另支持选填 1993–1997 年虚账实记总额并按 ÷120 单列“虚账实记养老金”
- 字段填写说明、指数化工资快捷档次、结果公式代入过程、粗估参考区间、规则来源与过时提示
- 最多保存 3 个本地方案并并排对比，支持载入、删除与 JSON 导入恢复
- 结果可导出 JSON / PNG / PDF，导出依赖按需动态加载；PDF 使用嵌入 Noto Sans SC 子集字体的文本排版（可选中检索、按行自动分页），PNG 使用 html2canvas 截图；导出物带生成时间、快照与免责声明
- 中英文双语，默认按浏览器语言并支持手动切换与本地记忆
- 计算规则外置为 JSON，改系数不改代码
- 可选的后端访问日志服务（Express + MongoDB）

明确不做或暂缓：

- 不查社保个人账户真实数据，全部靠手工输入
- 不处理年度养老金上调、个人账户记账利率、延迟退休等动态政策
- 不做多国家配置（草稿中的 `config/config.json` 方案未采用）
- 不做访问统计页面与图表
- 不做代码混淆（纯前端计算器，混淆收益有限）

## 2. 技术选型与取舍

| 项目 | 现用方案 | 草稿中的备选 | 取舍原因 |
| --- | --- | --- | --- |
| 构建 | Vite 8.4 + `@vitejs/plugin-vue`（`build.target: es2020`），Node.js >= 22 | Vue CLI 5 + webpack | 已从 Vue CLI 迁移：构建约 0.7s、首屏约 192 kB（原约 207 KiB），开发与测试共用 Vite 转换链 |
| 包管理与脚本 | Bun 1.4.5 + `bunfig.toml`（npmmirror 镜像） | Yarn 1.22 / npm | 安装与脚本更快；Vite 构建与 Vitest 仍由 Node 运行，不强制使用 Bun 运行时 |
| 测试 | Vitest 5 + jsdom（单测）、Playwright（E2E / 窄屏布局） | Jest 27 | 单测直接复用 Vite 别名与 Vue 插件；E2E 用真实浏览器覆盖导出 chunk 与 320/375/414px 布局 |
| Lint | ESLint 9 Flat Config（`eslint.config.mjs`）+ eslint-plugin-vue 10 + Prettier 3 | Vue CLI 内置 ESLint 7 | 去掉 Vue CLI 插件耦合，规则集中在一个 Flat Config |
| 质量门禁 | GitHub Actions（`.github/workflows/ci.yml`） | 无 CI | push 到 `master` 与 PR 时运行 `verify`（安装依赖 + `bun run verify`）与 `e2e`（Chromium + `bun run test:e2e`）两个 job |
| 导出 | jsPDF 3 + Noto Sans SC 子集字体（PDF 文本排版），html2canvas（PNG 截图） | html2canvas 截图后按页切片 | PDF 文字可选中检索且不会在行中断开；字体约 141 kB 随导出按需加载，离线可用 |
| 组件组织 | 单页面 + App 壳与一个业务组件 | router + views + store 分层 | 只有一个计算页，分层只增加跳转成本 |
| 计算逻辑 | `src/composables/usePensionCalculator.js` | 组件内 methods | 逻辑与视图分离，便于单测 |
| 规则配置 | `src/data/rules.json`（地区 → 年份 → 系数） | `config/config.json` 多国家树 | 只服务国内省市，两层结构够用 |
| 状态管理 | 组件内 `reactive` 表单 + `ref`，导出与方案拆成独立 composable | Vuex | 无跨页共享状态，composable 只承载可复用逻辑 |
| 定位 | 用户手选地区 | ipinfo.io 自动定位 | 避免外部依赖与隐私问题，且地区本就影响测算结果，应由用户确认 |
| 统计 | 仅后端预留日志接口 | Chart.js 统计页 | 无运营需求，前端也未接入 |

## 3. 计算口径

设地区上年度在岗职工月平均工资为 `A`，本人指数化月平均缴费工资为 `I`，缴费年限 `N`，个人账户余额 `B`，计发月数 `M`：

```
基础养老金   = (A + I) / 2 × N × basePensionFactor
个人账户养老金 = B / M
过渡性养老金  = 过渡计发基数 × 过渡年限 × transitionPensionFactor × transitionCoverage
虚账实记养老金 = 上海虚账实记总额 / virtualAccountDivisor（默认 120，选填，留空按 0）
合计          = 基础养老金 + 个人账户养老金 + 过渡性养老金 + 虚账实记养老金
```

- `I` 留空时按缴费指数 1.0 处理，即 `I = A`
- 过渡计发基数由 `transitionBase` 决定：`indexed`（`I`，默认）、`average`（`A`，上海按上年度月平均工资 × 视同缴费年限 × 1.2%，另可加选填虚账实记 ÷ 120）、`averageAndIndexed`（`(A + I) / 2`，重庆按建立个人账户前年限 × 1.4%）
- 虚账实记金额仅上海参与计算（其他地区忽略并在快照中记为 `null`），按规则 `virtualAccountDivisor`（默认 120）折算为“虚账实记养老金”单列，留空按 0 处理，不影响原有默认结果
- 各分项与合计均四舍五入保留 2 位小数
- 系数全部取自 `rules.json`，缺省值为 `basePensionFactor = 0.01`、`transitionPensionFactor = 0.01`、`transitionCoverage = 1`、`virtualAccountDivisor = 120`、`transitionBase = "indexed"`
- `calculatePension()` 返回 `{ total, basePension, personalPension, transitionPension, virtualAccountPension, months, indexedSalary, factors: { basePensionFactor, transitionPensionFactor, transitionCoverage, virtualAccountDivisor, transitionBase } }`，`factors` 供界面按地区口径选择公式解释并代入值
- `estimatePensionRange(input)` 复用 `calculatePension()` 给出粗估参考区间：缴费年限分别减 1 / 加 1 年（夹在 0~80 且过渡年限同步不超过缴费年限）、个人账户余额分别乘 0.9 / 1.1（夹在 ±10% 后四舍五入并限制 ≤ 1 万亿）重算得到 `{ low, high }`；仅表达粗略敏感性，不是官方区间或置信区间
- 规则与元信息加载时分别经 `isValidRule()` / `isValidRuleMeta()` 校验（`src/utils/schema.js`），非法规则抛 `invalidRule`，元信息不合法时回落为 `{ updatedAt: String(version ?? ''), outdated: true }`
- `getRuleMeta(region, version)` 读取 `src/data/ruleMeta.json`，返回 `{ updatedAt, outdated }`；缺失时回落为 `{ updatedAt: String(version ?? ''), outdated: true }`，界面据此展示规则更新时间、来源与过时提示
- 计发月数优先读 `rules.distributionMonths[年龄]`，缺省回落到国标 40~70 岁计发月数表；年龄不在表中直接报错，不返回 NaN

输入校验只有一份，放在 `validateInputs()` 里，组件与 `calculatePension()` 共用：

- 平均工资 (0, 10 亿]
- 缴费年限、过渡年限 [0, 80]，个人账户余额 [0, 1 万亿]
- 上海虚账实记金额选填，留空按 0，填了须在 [0, 10 亿] 内；仅上海界面显示与参与计算，切到其他地区时清空
- 退休年龄 40~70 岁的整数
- 指数化工资可留空（按 1.0 处理），填了必须在 (0, 10 亿] 内，不再静默回退成平均工资
- 填了但不是有限数字（如 `abc`、`Infinity`）按该字段报错，不被吞成 0；留空仍按各字段默认语义处理
- 唯一的跨字段校验：过渡年限 ≤ 缴费年限（过渡性养老金只覆盖缴费年限内的视同缴费部分）；缴费年限留空按 0 参与，缴费年限自身非法时只报字段错误、跳过交叉校验
- 表单使用 `novalidate`，关闭浏览器原生约束校验拦截，所有输入（包括非整百金额、小数年限与虚账实记金额）统一走 `validateInputs()` 与本地化错误文案
- `null` / `undefined` 整体按空表单处理，报带错误码的错误而不是抛原始 TypeError

上限统一收敛在 `usePensionCalculator.js` 的 `LIMITS` 常量里，只用于拦截明显不合理的输入与浮点溢出；即便如此，规则系数若被配得极大仍可能相乘溢出，`calculatePension()` 在返回前兜底检查合计与各分项结果（含虚账实记养老金）是否有限，不把 `Infinity` 交给界面（溢出抛 `calculationOverflow`）。

`validateInputs()` 返回 `{ 字段名: 错误码 }`，错误码与字段同名；计算层遇到规则缺失等异常时抛 `Error` 并挂 `code`。文案统一在 `src/locales/*.json` 的 `errors.<code>` 下维护，逻辑层不出现自然语言，英文界面不会冒出中文报错。

可用的错误码：`averageSalary`、`indexedSalary`、`contributionYears`、`personalAccountBalance`、`transitionYears`、`virtualAccountAmount`、`retirementAge`、`regionNotFound`、`versionNotFound`、`invalidRule`、`distributionMonths`、`calculationOverflow`、`exportFailed`、`importFailed`、`importTooLarge`、`unknown`。

## 4. 规则配置

`src/data/rules.json` 的结构是 `地区 → 年份 → 规则`：

```json
{
  "shanghai": {
    "2026": {
      "basePensionFactor": 0.01,
      "transitionPensionFactor": 0.012,
      "transitionCoverage": 1,
      "virtualAccountDivisor": 120,
      "transitionBase": "average",
      "distributionMonths": { "50": 195, "55": 170, "60": 139, "65": 101 }
    }
  }
}
```

字段含义：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `basePensionFactor` | 否 | 基础养老金计发比例，默认 0.01 |
| `transitionPensionFactor` | 否 | 过渡性养老金系数，默认 0.01 |
| `transitionCoverage` | 否 | 过渡性养老金覆盖比例，默认 1 |
| `virtualAccountDivisor` | 否 | 上海虚账实记金额的折算除数，默认 120；须为正数 |
| `transitionBase` | 否 | 过渡计发基数：`indexed`（默认）/ `average` / `averageAndIndexed` |
| `distributionMonths` | 否 | 按年龄覆盖计发月数，缺的年龄用国标表 |

`src/data/ruleMeta.json` 按 `地区 → 年份 → { updatedAt, outdated }` 记录规则元信息；新增或更新规则年份时应同步维护，缺失时按 `outdated: true` 保守提示。当前两地 2023–2025 历史规则标记 `outdated: true`；2026 规则 `updatedAt: "2026-12"`、`outdated: false`，上海过渡口径按 1.2% × 月平均工资，另加选填虚账实记 ÷ 120；重庆按 1.4% ×（平均工资与指数化工资的平均值）。

### 新增地区

1. 在 `rules.json` 加一个地区 key，并写入该地区各年份的规则
2. 在 `src/locales/zh.json` 与 `src/locales/en.json` 的 `regions` 下补该地区的显示名

第 2 步不能省：界面下拉框用 `regionLabel()` 取显示名，命中 `regions.<key>` 就用文案，没命中会回落成地区 key（显示 `shanghai`）。不崩，但用户看不懂，所以文案仍要补。

### 新增规则年份

在目标地区下加一个年份 key，并在 `ruleMeta.json` 补 `{ updatedAt, outdated }`；版本下拉框会自动按年份倒序生成，无需改代码。未补 `ruleMeta` 时界面仍可计算，但元信息会回落为 `updatedAt=年份`、`outdated=true`，界面会显示过时提示。

## 5. 访问日志服务

`server/` 是一个独立可选的 Express 服务，与前端构建产物无关。`server/app.js` 只组装应用，`server/index.js` 负责读环境变量、连 Mongo、监听端口与信号处理，`server/shutdown.js` 负责优雅退出（先关闭 HTTP 服务，再以 Promise 方式关闭 Mongoose 连接后退出）；拆分便于接口测试直接挂 supertest，也让退出逻辑可单测。

- `GET /health`：返回 `{ status, mongo, uptime }`，MongoDB 未连上时 `mongo` 为 `false`，服务仍可用
- `POST /api/log`：只接受 `{ region }`，`ip` 取请求来源 `req.ip`，不接受客户端传入
- 请求体是 JSON 数组时返回 `400 invalid_body`（接口只接受对象类型请求体）
- `region` 缺失、非字符串或超过 32 字符返回 `400 invalid_region`；写入成功返回 `201`，MongoDB 写入失败返回 `500 storage_error`
- MongoDB 未连接时直接返回 `503 storage_unavailable`，不用 mongoose 缓冲等 10 秒超时
- 未知路由统一 `404 {"error":"not_found"}`；请求体不是合法 JSON 返回 `400 invalid_request`，超过 16kb 返回 `413 invalid_request`
- 配置走环境变量 `PORT`、`HOST`、`MONGO_URI`、`CORS_ORIGIN`，`.env` 固定从仓库根目录读取（参考 `.env.example`）；默认只监听 `127.0.0.1` 且不发送 CORS 允许头，开放外部访问前需自行增加鉴权/限流

注意：前端当前**没有**调用该接口，服务只是预留。若要接入，应在计算成功时上报；上报不阻塞计算结果展示，失败静默即可。

## 6. 导出与状态一致性

- 计算成功时保存「输入快照（含上海虚账实记金额，其他地区记 `null`）+ 规则版本 + 规则元信息 + 结果 + 粗估区间」到 `lastCalculation`，公式解释、JSON/PNG/PDF 导出只读取该快照
- 任一表单字段或规则年份变化不再清空旧结果，而是与 `lastCalculation` 的快照比对：不一致时标记 `isStale`，结果显示「已过期」提示与「重新计算」按钮并禁用导出；改回原值可恢复，重新计算后生成新快照
- 已过期状态下重新计算会覆盖旧快照；切换地区或重置表单则清空结果与快照
- 导出前写入 `exportedAt`（按当前语言格式化），导出失败时清空 `exportedAt` 并提示错误：JSON 载荷包含输入快照、`result`、`estimateRange`、`ruleMeta`、`exportedAt`、`disclaimer`；PNG 等待 DOM 更新后用 html2canvas 截图；PDF 等待 DOM 更新后按需加载 jsPDF、排版模块与字体，用 jsPDF 文本 API 排版（含合计、区间、分项、计算过程、规则依据、生成时间、页脚免责声明与页码，长内容按行/块自动分页）；导出按钮与方案区带 `data-html2canvas-ignore`（方案区不进入 PNG 截图，也不进入 PDF 文本内容）
- 方案保存在 `localStorage` 的 `pension-calculator.saved-plans.v1`，结构为 `{ id, name, input, result, estimateRange, ruleMeta, savedAt }`，最多 3 个；读取时校验地区/版本、完整输入字段（复用 `validateInputs()`，虚账实记可选）、结果数值与系数（含 `virtualAccountPension` 与 `virtualAccountDivisor`）、粗估区间与规则元信息（`src/utils/schema.js`），并用当前规则重算比对输入与结果，不一致或损坏的数据过滤；旧版本方案缺少虚账实记字段时按 0 与 120 兜底兼容；删除需二次确认；写入失败时静默降级为仅当前页面有效；方案区不参与 PNG 截图；并排对比在存在上海方案时包含虚账实记金额行，其他地区或留空显示 `—`
- 语言偏好存 `pension-calculator.locale.v1`，只接受 `zh`/`en`，手动切换立即生效并同步 `<html lang>` 与 `document.title`
- JSON 导入文件大小上限 256 KB（超限报 `errors.importTooLarge`），先归一化为候选输入并校验 `region`/`version` 存在、数值字段严格为有限数字、上海可选 `virtualAccountAmount`（旧导出缺省按空/0 处理，非上海归一化为空）、完整输入通过 `validateInputs()`，全部通过后一次性回填表单并自动重算；任何解析或校验失败统一报 `errors.importFailed` 且不修改现有表单，结束后清空 file input 以支持重复选择同一文件
- 表单与术语提示均为本地计算；隐私提示明确数据只存本机浏览器，不上传服务器；表单继续使用 `novalidate`，所有输入统一由 `validateInputs()` 校验并展示本地化文案
- 结果区使用常驻的 `aria-live="polite"` 容器包裹条件渲染的结果卡片，保证结果从无到有时屏幕阅读器能捕获播报

## 7. 构建产物

以下为 2026-12 升级依赖与 PDF 文本化后的实测（未压缩，Vite 构建输出）：

- 首屏只加载 `dist/index.html` 引用的入口 `assets/index-*.js`（约 185.8 kB）与 CSS（约 5.9 kB），合计约 192 kB，不含任何导出依赖
- `assets/html2canvas-*.js`（约 199 kB）只在点击「导出图片」时通过动态 `import()` 按需加载
- 点击「导出 PDF」时按需加载 `assets/jspdf.es.min-*.js`（约 400 kB，含依赖 `purify.es-*.js` 约 30 kB、`index.es-*.js` 约 150 kB）、排版模块 `assets/pensionPdf-*.js`（约 4.0 kB）与字体 `assets/NotoSansSC-Subset-*.ttf`（约 141 kB）；PDF 导出不加载 html2canvas
- PDF 字体子集 `src/assets/fonts/NotoSansSC-Subset.ttf` 来源于 OFL 许可的 Noto Sans SC（Google Fonts 可变字体 400 字重），只保留 `src/locales/{zh,en}.json` 当前字符、ASCII 与常用标点；新增或修改界面文案后若 PDF 出现缺字，需用 fonttools 重新实例化并生成子集，同时保留 `OFL.txt`。重建步骤：
  1. 安装 `fonttools`（`python -m pip install fonttools`），下载源字体 `https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf`。
  2. 用以下脚本生成字符表 `chars.txt`（遍历 `src/locales/{zh,en}.json` 全部字符串，并补充 ASCII 与常用标点）：
     ```python
     import json
     from pathlib import Path

     chars = set(chr(i) for i in range(0x20, 0x7F))
     chars.update("¥￥–—…“”‘’·•×÷±≥≤→\u00a0\u2009\u202f")
     for name in ("zh", "en"):
         data = json.loads(Path(f"src/locales/{name}.json").read_text(encoding="utf-8"))
         def walk(value):
             if isinstance(value, dict):
                 for child in value.values():
                     walk(child)
             elif isinstance(value, str):
                 chars.update(value)
         walk(data)
     Path("chars.txt").write_text(
         "".join(sorted(c for c in chars if c not in "\r\n\t")), encoding="utf-8"
     )
     ```
  3. 实例化 400 字重并生成子集：
     ```bash
     python -m fontTools.varLib.instancer NotoSansSC[wght].ttf wght=400 --output NotoSansSC-Regular.ttf
     python -m fontTools.subset NotoSansSC-Regular.ttf --text-file=chars.txt --layout-features="*" --no-hinting --output-file=src/assets/fonts/NotoSansSC-Subset.ttf
     ```
- `dist/index.html` 只包含入口 module script 与样式链接，没有对导出 chunk 的 prefetch/preload，导出依赖不会随首屏预热
- 浏览器目标由 `vite.config.mjs` 的 `build.target: 'es2020'` 固定，不再维护 `browserslist` / caniuse-lite
- `bun run preview` 以 9081 端口预览构建产物；E2E 预览服务器使用 9082 端口，避免与本机开发服务冲突
