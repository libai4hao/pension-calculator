# 设计说明

本文汇总 pension-calculator 的需求边界、计算口径、规则配置方式与取舍记录，替代仓库早期三份方案草稿（`REME.md`、`REME00.md`、`REME01.md`，已于 2026-12 归纳进本文后移除）。

## 1. 需求范围

当前实现（v0.1）：

- 按「地区 + 规则年份」估算退休后每月养老金，覆盖上海、重庆 2023 年规则
- 输出三段式明细：基础养老金、个人账户养老金、过渡性养老金
- 结果可导出 JSON / PNG / PDF，PNG 与 PDF 依赖按需动态加载
- 中英文双语，按浏览器语言自动切换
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
| 构建 | Vue CLI 5 + webpack | Vite | 项目始于 Vue CLI 脚手架，迁移无收益 |
| 组件组织 | 单页面 + 单组件 | router + views + store 分层 | 只有一个计算页，分层只增加跳转成本 |
| 计算逻辑 | `src/composables/usePensionCalculator.js` | 组件内 methods | 逻辑与视图分离，便于单测 |
| 规则配置 | `src/data/rules.json`（地区 → 年份 → 系数） | `config/config.json` 多国家树 | 只服务国内省市，两层结构够用 |
| 状态管理 | 组件内 `ref` | Vuex | 无跨页共享状态 |
| 定位 | 用户手选地区 | ipinfo.io 自动定位 | 避免外部依赖与隐私问题，且地区本就影响测算结果，应由用户确认 |
| 统计 | 仅后端预留日志接口 | Chart.js 统计页 | 无运营需求，前端也未接入 |

## 3. 计算口径

设地区上年度在岗职工月平均工资为 `A`，本人指数化月平均缴费工资为 `I`，缴费年限 `N`，个人账户余额 `B`，计发月数 `M`：

```
基础养老金   = (A + I) / 2 × N × basePensionFactor
个人账户养老金 = B / M
过渡性养老金  = I × 过渡年限 × transitionPensionFactor × transitionCoverage
合计          = 基础养老金 + 个人账户养老金 + 过渡性养老金
```

- `I` 留空时按缴费指数 1.0 处理，即 `I = A`
- 各分项与合计均四舍五入保留 2 位小数
- 系数全部取自 `rules.json`，缺省值为 `basePensionFactor = 0.01`、`transitionPensionFactor = 0.01`、`transitionCoverage = 1`
- 计发月数优先读 `rules.distributionMonths[年龄]`，缺省回落到国标 40~70 岁计发月数表；年龄不在表中直接报错，不返回 NaN

输入校验（前端与计算函数各做一遍，前端负责提示，函数负责兜底）：

- 平均工资 > 0
- 缴费年限、个人账户余额、过渡年限 >= 0
- 退休年龄 40~70 岁

## 4. 规则配置

`src/data/rules.json` 的结构是 `地区 → 年份 → 规则`：

```json
{
  "shanghai": {
    "2023": {
      "basePensionFactor": 0.01,
      "transitionPensionFactor": 0.01,
      "transitionCoverage": 1,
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
| `distributionMonths` | 否 | 按年龄覆盖计发月数，缺的年龄用国标表 |

### 新增地区

1. 在 `rules.json` 加一个地区 key，并写入该地区各年份的规则
2. 在 `src/locales/zh.json` 与 `src/locales/en.json` 的 `regions` 下补该地区的显示名

第 2 步不能省：界面下拉框用 `t('regions.<key>')` 取显示名，只加规则不加文案时，选项会显示成 `regions.<key>`。

### 新增规则年份

在目标地区下加一个年份 key 即可，版本下拉框会自动按年份倒序生成，无需改代码。

## 5. 访问日志服务

`server/` 是一个独立可选的 Express 服务，与前端构建产物无关：

- `POST /api/log`：写一条 `UserLog{ ip, region, accessTime }`
- `GET /health`：返回 `{ status, mongo }`，MongoDB 未连上时 `mongo` 为 `false`，服务仍可用
- 配置走环境变量 `PORT`、`MONGO_URI`，也可放在根目录 `.env`（参考 `.env.example`）

注意：前端当前**没有**调用该接口，服务只是预留。若要接入，应在计算成功时上报，且需先补入参校验，避免任意 body 直接入库。
