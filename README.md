# 词根词缀学习网站（Roots & Affixes Learning）

一个**纯前端**的英语词汇学习网站，通过「词根词缀」体系帮助英语自学者高效背单词。既是词典查询工具，也是每日带背计划工具。

> 视觉基调：深色护眼为主（默认深色，支持深浅切换），「大标题沉浸」式极简单列学习流。

---

## ✨ 核心特性

- **词根词典**：按 A-Z 索引浏览全部词根，查看溯源故事、词缀变体与全部衍生词
- **单词反查**：输入单词，定位其所属词根与构词拆解
- **每日带背**：首页「今日带背」每天推送 3 个词根（可在设置中调整），单列学习流逐词学习
- **生词本**：收藏生词，集中复习
- **发音**：整词真人英音（离线打包）+ 浏览器 TTS 兜底
- **闪卡记忆**：正反面翻转记忆，点击单词展示音节切词（如 `u·ten·sil`），点击单个音节可切片发音
- **词根词缀切词**：单词卡片上点击单词，按词根/词缀在原词上原地分段高亮（如 `activ·ity`），再点恢复
- **学习进度**：学习天数、掌握词数、复习曲线等统计图表
- **跨设备同步**：微信扫码登录后可选把学习进度同步到云端（本地优先，离线可用）

## 🛠 技术栈

| 类别 | 选型 |
| --- | --- |
| 框架 | Vue 3（Composition API） |
| 构建 | Vite 5 |
| 语言 | TypeScript（严格模式） |
| 状态管理 | Pinia |
| 路由 | Vue Router 4 |
| 测试 | Vitest |
| UI | 纯手写组件 + CSS 设计令牌（无重型 UI 库） |
| 存储 | IndexedDB（内存镜像 + 异步落盘，localStorage/内存降级） |
| 发音 | Web Speech API（TTS）+ 离线真人英音 mp3 |

**架构原则**：数据与业务解耦，严格分层 `views → composables → stores → services → utils`，索引一次构建多次查询（内存 Map）。详见 [`DEVELOPMENT_CONSTITUTION.md`](./DEVELOPMENT_CONSTITUTION.md) 与 [`docs/技术架构设计.md`](./docs/技术架构设计.md)。

---

## 🚀 快速开始

### 环境要求

- Node.js ≥ 18
- npm ≥ 9

### 安装与运行

```bash
# 安装依赖
npm install

# 启动开发服务器（默认 http://localhost:5173）
npm run dev

# 生产构建
npm run build

# 预览构建产物
npm run preview
```

### 运行测试

```bash
# 运行全部单元测试
npm run test

# 监听模式
npm run test:watch
```

---

## 📁 项目结构

```
词根词缀/
├── docs/                        # 架构文档（技术架构设计、类图、时序图）
├── data/                        # 数据管线源数据（PDF 提取产物，非运行时）
├── scripts/                     # 离线数据生成脚本（Python）
│   ├── parse_pdf.py             # PDF 讲义解析
│   ├── fetch_syllables.py       # 音节切分（CMU 词典 + 规则兜底 + 白名单）
│   ├── generate_syllable_times.py  # 音节发音时间戳（静音定界 + 权重内插）
│   ├── fetch_audio.py           # 批量下载整词真人英音
│   ├── fetch_youdao.py          # 有道增强数据（词源/搭配/例句）拉取
│   └── compress_audio.py        # 音频重编码压缩（PyAV）
├── public/                      # 静态资源（构建时原样拷贝）
│   ├── data/                    # 运行时词典数据（dictionary/syllables/…）
│   └── audio/                   # 离线真人英音 mp3（git 忽略，需脚本生成）
├── src/
│   ├── main.ts / App.vue        # 入口与全局布局
│   ├── assets/styles/           # 设计令牌与全局样式
│   ├── types/dictionary.ts      # 数据契约（唯一 Schema 权威来源）
│   ├── router/index.ts          # 路由表
│   ├── stores/                  # Pinia 状态（dictionary/favorites/dailyPlan/settings）
│   ├── services/                # 纯业务逻辑（无 UI 依赖，可单测）
│   ├── composables/             # 连接 Service 与组件（useTheme/useSpeech/…）
│   ├── utils/                   # 无状态纯函数
│   ├── components/              # common（原子）/ root / word / plan（业务）
│   └── views/                   # 页面级组件
├── DEVELOPMENT_CONSTITUTION.md  # 开发规则（宪法，优先级最高）
└── 词根词缀学习网站-需求文档(PRD).md  # 产品需求文档
```

---

## 📖 数据管线

本项目数据来自一份 788 页的考研英语「词根词缀带背讲义」PDF，通过半自动管线沉淀为静态 JSON：

1. **解析**：`parse_pdf.py` 粗提取 PDF 文本 → 分批人工校对
2. **词典**：生成 `public/data/dictionary.json`（词根 + 衍生词完整字段）
3. **音节切分**：`fetch_syllables.py` 用 CMU Pronouncing Dictionary 切分音节（元音核计数 + lax/tense 规则 + 词缀边界，含词级白名单精修）
4. **发音时间戳**：`generate_syllable_times.py` 用「静音定界 + 权重内插」估算每个音节的精确起止时间
5. **整词音频**：`fetch_audio.py` 下载有道英音 mp3 → `compress_audio.py` 用 PyAV 压缩到 32kbps 单声道
6. **增强数据**：`fetch_youdao.py` 拉取词源故事、常用搭配、双语例句
7. **词根词缀切分**：`generate_segments.py` 解析 `breakdown` 并与原词做字符对齐，生成 `word.segments`（原地分段高亮用）

> 音频与中间产物（`public/audio/`、`_cmudict.dict` 等）体积较大，已 git 忽略，需在部署前运行对应脚本生成。

---

## 🎯 功能路线

| 分期 | 内容 | 状态 |
| --- | --- | --- |
| 一期 MVP | 词根/单词查询、词根详情、每日带背、生词本、音标发音、词根列表 | ✅ 已完成 |
| 二期增强 | 闪卡记忆（含音节切词+切片发音）、艾宾浩斯复习、自测练习、学习进度统计、中文释义反查、前后缀查询 | 🚧 进行中（闪卡已完成） |
| 三期优化 | 本地预打包真人英音、离线可用性、按需懒加载 | ✅ 已落地 |

---

## 📝 开发约定

本项目有严格的开发规则，详见 [`DEVELOPMENT_CONSTITUTION.md`](./DEVELOPMENT_CONSTITUTION.md)。核心铁律：

1. **数据即契约**：词典数据严格符合 PRD Schema，必含字段不可删减
2. **分层不可逆**：`views → composables → stores → services → utils`，禁止反向依赖
3. **修改有测试兜底**：改 service/store/utils 前必须先有测试（TDD）
4. **不引入未授权依赖**：新增第三方库需先在架构文档登记

提交前需满足：`npm run test` 全绿 + `npm run build` 通过（无类型错误）。

---

## 📄 许可与版权

词典数据源自客户提供的讲义 PDF，真题例句版权归属需客户确认使用授权。代码部分为本项目自研。

---

## 🔗 相关文档

- [产品需求文档（PRD）](./词根词缀学习网站-需求文档(PRD).md)
- [技术架构设计](./docs/技术架构设计.md)
- [开发规则（宪法）](./DEVELOPMENT_CONSTITUTION.md)
