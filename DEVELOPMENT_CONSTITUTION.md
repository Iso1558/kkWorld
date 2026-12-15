# 开发规则（宪法）

> 项目：词根词缀学习网站（Roots & Affixes Learning）
> 版本：v1.1 · 生效日期：2026-12-08
> 上游依据：《技术架构设计 v1.1》（`docs/技术架构设计.md`）、《PRD v1.0》
> 适用范围：本项目全部代码、配置、数据与文档的编写、修改、删除。
>
> **本宪法优先级最高。** 任何 PRD、任务、个人偏好与本宪法冲突时，以本宪法为准；如需改变本宪法，必须先修改本文件并留下变更记录，不得绕过。

---

## 0. 铁律（五条不可违背）

1. **数据即契约**：词典数据必须严格符合 PRD 4.2 Schema，任何词根/单词的必含字段（`phonetic`/`pos`/`meaning`/`breakdown`/`mnemonic`/`collocations`/`exampleSentence`/`notes` 等）**不可删减、不可改名、不可改变类型**。
2. **分层不可逆**：依赖方向永远 `views → composables → stores → services → utils`，禁止反向依赖、禁止跨层跳级引用。
3. **删除要删干净**：删除任何文件/函数/字段，必须同步清除它的所有引用、导入、类型、测试、数据、文档，禁止留下"孤儿代码"。
4. **修改有测试兜底**：修改任何 `service`/`store`/`utils`/纯函数，必须先有或同步补测试；无测试的修改不得合并。
5. **不引入未授权的依赖**：新增第三方依赖必须先在架构文档「技术选型」章节登记理由，禁止随意 `npm install` 一个未被评估的包。

---

## 1. 目录与分层（代码放对位置）

### 1.1 目录结构（摘自架构文档，唯一权威）

```
src/
├── main.ts / App.vue          # 入口与全局布局，只做组装，不写业务
├── assets/styles/             # tokens.css / base.css / utils.css（仅样式，无逻辑）
├── types/dictionary.ts        # 数据契约（唯一 schema 权威来源）
├── router/index.ts            # 路由表（10 页，懒加载）
├── config/cloud.ts            # 云服务公开配置（endpoint / publishableKey）
├── plugins/echarts.ts         # ECharts 按需注册（进度页图表）
├── stores/                    # Pinia：状态 + 持久化 + 暴露给 UI
│   ├── dictionary.ts / favorites.ts / dailyPlan.ts / settings.ts
│   ├── review.ts / quizScore.ts        # 二期复习与自测
│   └── auth.ts                         # 微信登录态 + 登录后同步编排
├── services/                  # 纯业务逻辑，无 UI 依赖，可单测
│   ├── dictionaryService.ts / storageService.ts / dailyPlanService.ts
│   ├── speechService.ts / audioService.ts / syllableService.ts / syllableAudioService.ts
│   ├── enrichmentService.ts / encouragementService.ts
│   ├── reviewScheduler.ts / quizGenerator.ts / statsService.ts
│   └── cloudService.ts / syncService.ts / syncTrigger.ts   # 云端同步
├── composables/               # 连接 Service 与组件
│   ├── useTheme / useSpeech / useSearch / useResponsive / useToast
│   ├── useQuiz / useDataReset
│   └── useEnrichment / useSyllables / useEncouragement / useProgressStats
├── utils/                     # 无状态纯函数（normalize/date/format/baseUrl）
├── components/
│   ├── common/                # 原子组件（按钮/搜索框/加载态/空态/Toast/AuthEntry…）
│   ├── root/  word/  plan/    # 业务组件（卡片/详情/带背区块）
└── views/                     # 页面级组件（10 页）
```

### 1.2 分层职责铁律

| 层 | 可以做什么 | 禁止做什么 |
|----|-----------|-----------|
| `views/` | 组合组件、调 store/composable、处理路由参数 | 写业务算法、直接 `fetch`、直接读 `localStorage`、直接 import `service`/`utils`（应经 `composable`）、写 SQL 式查询逻辑 |
| `components/` | 展示 props、emit 事件、调用注入的 composable | 持有全局状态、直接 import store 以外的业务逻辑 |
| `composables/` | 编排 service + store + 响应式 | 写底层算法（应下沉到 service/utils） |
| `stores/` | 状态、持久化、暴露 getter/action | 写复杂业务规则（应下沉到 service 纯函数） |
| `services/` | 纯业务逻辑、索引、IO 封装 | 依赖 Vue/reactivity、依赖组件、依赖 store |
| `utils/` | 无状态纯函数（归一化/日期/格式化） | 有任何副作用、依赖环境状态 |
| `types/` | 类型定义、运行时校验 | 任何运行时逻辑 |

### 1.3 放置决策树（写代码前先问）

```
这是纯计算/算法/规则？              → services/ 或 utils/（无副作用→utils，有 IO→service）
这是浏览器能力封装（发音/存储/网络）？→ services/
这是跨组件共享的响应式状态？         → stores/
这是连接 service 与组件的组合逻辑？  → composables/
这是可复用的展示单元？              → components/common/（原子）或 root/word/plan/（业务）
这是一个完整页面？                  → views/
这是类型/数据结构定义？              → types/dictionary.ts（并同步更新校验）
```

**判错即返工**：若代码放错位置，Review 阶段一律打回，不允许"先这样后面再挪"。

---

## 2. 测试驱动开发（TDD）

### 2.1 必须测试的对象（无例外）

以下任何代码，**未写测试前不得写实现**：

- `services/` 下所有纯函数与类方法（尤其是 `dailyPlanService` 切分算法、`dictionaryService` 索引构建、`normalize.ts` 归一化）
- `stores/` 的 action 与持久化逻辑
- `utils/` 下所有纯函数
- 二期预留的 `reviewScheduler` / `quizGenerator` / `statsService`（纯函数）

### 2.2 TDD 红-绿-重构循环（强制节奏）

```
1. RED   ：先写一个失败的测试，描述期望行为
2. GREEN ：写最小实现让测试通过
3. REFACTOR：重构（不改变行为），测试仍全绿
```

- 禁止先写实现再补测试（"后补测试"只允许出现在"修复已上线 bug"场景，且需在 commit 中注明）。
- 每完成一个函数，立即运行其测试；不允许攒一批最后一起跑。

### 2.3 测试技术约定

| 项 | 约定 |
|----|------|
| 框架 | Vitest（与 Vite 同生态） |
| 位置 | 与被测文件同目录 `__tests__/` 或 `*.spec.ts` 就近放置 |
| 命名 | `xxx.spec.ts`，与被测文件同名 |
| 覆盖重点 | 边界条件（空输入、空词典、跨天、重复 id、非法数据）优于 happy path |

### 2.4 测试用例的"必须覆盖"清单

- `dailyPlanService`：空词根、已完成全部、跨天不吞批次、改 `dailyCount` 不重算历史
- `dictionaryService`：精确查询 O(1)、反查命中携带所属词根、字母索引只返回实际存在字母、加载失败抛错
- `normalize.ts`：`Spect`/`spect-`/`SPECT`/`act/ag`/`hyster(o)-` 归一化一致
- `storageService`：读写往返一致、损坏 JSON 容错不崩
- `quizGenerator`（二期）：干扰项不与正确项重复、同词根混淆策略

---

## 3. 开发工作流

### 3.1 一条需求的完整生命周期（强制顺序）

```
需求澄清 → 建任务(Task) → [TDD 实现] → 自测 → 提交(commit) → Review → 记录
```

1. **需求澄清**：需求不明确先问，禁止猜字段、猜行为、猜数据格式。
2. **建任务**：3 步以上的工作用 Task 列表跟踪，标记 in_progress/completed。
3. **TDD 实现**：见 §2，严格红-绿-重构。
4. **自测**：`npm run test` 全绿 + `npm run build` 无类型错误 + 本地起服务人工冒烟。
5. **提交**：见 §5 提交规范。
6. **Review**：关键改动自查一遍（见 §6）。
7. **记录**：更新 `.workbuddy/memory/` 当日日志。

### 3.2 分支与提交纪律

- 未初始化 git 前，先 `git init` 并提交初始骨架，后续每完成一个独立功能点提交一次。
- 一次 commit 只做一件事（一个功能 / 一个修复 / 一次重构），禁止"大杂烩"提交。
- 提交前必须 `npm run test` 全绿；测试不绿禁止提交。

### 3.3 完成定义（DoD，满足才算"做完"）

一个任务只有同时满足以下条件才算完成：

- [ ] 功能符合需求与架构设计
- [ ] 相关测试已写且全绿
- [ ] `npm run build` 通过（无 TS 类型错误）
- [ ] 无新增 lint 错误
- [ ] 代码位于正确分层，无跨层依赖
- [ ] 无遗留 `console.log` / `TODO`（除已登记的二期占位）/ 死代码

---

## 4. 修改规则

### 4.1 改代码前（强制三问）

1. 这个改动属于哪一层？该文件是否处于正确位置？
2. 改动的函数/字段是否已有测试？没有就先补，再改。
3. 是否有其他引用方会受影响？全局搜索该符号的所有 import 与调用。

### 4.2 修改的四种级别与对应要求

| 级别 | 举例 | 要求 |
|------|------|------|
| L1 纯样式/文案 | 改颜色、改提示语 | 无强制测试，但需视觉自检 |
| L2 纯函数逻辑 | 改 `normalize`、改切分算法 | 必须同步更新/新增测试 |
| L3 数据结构 | 改类型字段、改 Schema | 必须同步改 `types/dictionary.ts` + 校验 + 数据文件 + 所有消费方 + 测试 + 文档 |
| L4 公共接口签名 | 改 service/store 方法名/参数 | 必须全局搜引用、逐一处更新、更新测试，禁止留旧签名 |

### 4.3 修改的禁区

- 禁止在未读原文件内容的情况下盲改（先 Read 再 Edit）。
- 禁止"顺手改"无关代码——一次修改只服务于一个目标，发现别的问题另建任务。
- 禁止改动 `data/roots.sample.json` 等数据文件来"让测试通过"——数据问题归数据管线（`scripts/parse_pdf.py`）解决，测试问题归测试。
- 禁止修改后不跑测试就宣布"改好了"。

---

## 5. 删除规则（删干净）

### 5.1 删除操作的必要前提

- 删除任何代码/文件前，先全局搜索该符号/文件的所有引用（`Grep`）。
- 确认引用为 0 或已同步清理后，才可删除。
- 删除是"一次提交一件事"，不允许把删除混在功能开发里。

### 5.2 删除后必须同步清理的清单（缺一不可）

删除一个函数 / 组件 / 字段 / 文件后，必须同步处理：

1. 所有 `import` 语句（含未使用 import）
2. 所有调用点 / 传参点
3. 相关类型定义（`types/dictionary.ts` 中的字段、接口）
4. 相关测试文件与用例（不能留下"测一个已删除函数"的孤儿测试）
5. 相关数据（若字段删除，`data/*.json` 与解析脚本同步改）
6. 相关文档（架构文档、README、注释中的引用）
7. 相关路由 / store 注册 / 组件注册

### 5.3 删除的"三不"

- **不留死代码**：被注释掉的旧实现、`// 备用` 的代码块，一律直接删除，git 历史可找回，不需要注释留档。
- **不留孤儿引用**：删除后 `Grep` 该符号必须 0 命中；若仍命中，说明没删干净。
- **不留半删状态**：删一半（删了定义留了引用、删了调用留了 import）视为未完成，不得提交。

---

## 6. 代码质量与 Review 自查清单

每次提交前逐条自检：

- [ ] 依赖方向正确（无反向/跨层引用）
- [ ] 命名清晰、无拼写错误、符合项目约定（组件 PascalCase、函数 camelCase、类型 PascalCase、常量 UPPER_SNAKE）
- [ ] 无 `any`（TypeScript 严格模式，确需逃逸须注释说明原因）
- [ ] 无魔法数字/魔法字符串（提取为具名常量）
- [ ] 空值/边界已处理（空词典、空输入、跨天、非法 localStorage 数据）
- [ ] 无重复代码（可复用逻辑已下沉）
- [ ] 无未使用的变量/导入/死代码
- [ ] 音标/发音相关使用单词文本，而非音标字符串（架构 §4.3）
- [ ] 用户数据仅存本地（`raa:` 前缀），无任何上传

---

## 7. 禁止事项（红线清单）

### 7.1 架构层面禁止

1. 禁止引入后端 / 自建 BaaS / 任何服务端依赖（本项目是纯前端，无自有后端）。**唯一授权例外**：`@tencent-ai/workbuddy-cloud-sdk`（WorkBuddy Cloud，仅用于可选登录与学习进度跨设备同步，本地优先、离线可用，见架构 §12），不得扩展为其他服务端业务依赖。
2. 禁止引入未经架构文档登记的第三方库（尤其重型 UI 库 Element/Ant/MUI、Fuse.js、axios 等，除非先登记理由）。
3. 禁止破坏"数据与业务解耦"：禁止在 `views/` 里写查询逻辑、在 `services/` 里写 Vue 响应式。
4. 禁止在非安全上下文部署（TTS 需 HTTPS 或 localhost）。

### 7.2 数据层面禁止

5. 禁止删减/改名/改型任何必含字段（PRD 4.3 硬性验收）。
6. 禁止用改数据文件的方式"修"测试或"修"功能。
7. 禁止破坏单词 `id` / 词根 `id` 的全库唯一性。

### 7.3 代码层面禁止

8. 禁止 `any` 泛滥、禁止关闭严格类型检查。
9. 禁止提交测试不绿的代码。
10. 禁止"先写死再重构"式交付（TODO 堆叠当完成）。
11. 禁止 `console.log` 残留（调试用后即删）。
12. 禁止删除/修改 `.workbuddy/` 目录下的项目数据与记忆文件。

### 7.4 工程层面禁止

13. 禁止 `git push --force`、`git reset --hard` 等破坏性操作（除非明确授权）。
14. 禁止跳过钩子（`--no-verify`）与跳过测试（`--no-run`）。
15. 禁止在未备份的情况下删除个人目录 / 项目数据文件。

---

## 8. 变更记录

| 日期 | 版本 | 变更内容 | 依据 |
|------|------|---------|------|
| 2026-12-08 | v1.0 | 初始制定 | 技术架构设计 v1.0 |
| 2026-12-15 | v1.1 | 目录树与分层职责对齐现状；修订 §7.1-1，登记 WorkBuddy Cloud 为唯一授权 BaaS（可选登录同步，见架构 §12） | 代码现状（云端同步已上线）+ 技术架构设计 v1.1 |

> 修改本宪法：必须先在此表格登记变更（日期/版本/内容/依据），再改正文，禁止未登记直接改。
