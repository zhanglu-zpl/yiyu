# 以渔 · 视频/绘本素材生成工作流

## 项目概览

以渔 - 一个可运行的英语启蒙视频/绘本素材自动生成工作流 Web 应用。输入主题参数，一键生成：6句式英文文案 + 生图提示词 + 主视觉配图 + 双平台发布文案。支持 28 个主题系列、6 种画面风格，批量生成 1~6 组素材，中文输入友好。

### 产品信息
- **品牌名**：以渔
- **全称**：以渔视频/绘本素材生成工作流
- **面向用户**：英语启蒙内容创作者、短视频运营者、宝妈宝爸

### 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **LLM**: DeepSeek-V3 (deepseek-v3-2-251201)
- **图像生成**: Seedream 5.0 (doubao-seedream-5-0-260128)
- **SDK**: coze-coding-dev-sdk

### 目录结构

```
src/
├── app/
│   ├── api/workflow/route.ts   # 核心流式工作流 API
│   ├── layout.tsx              # 根布局
│   ├── page.tsx                # 主页面（客户端组件）
│   └── globals.css             # 全局样式
├── components/ui/              # shadcn/ui 组件库
└── lib/
    ├── prompts.ts              # 各节点 System Prompt
    └── utils.ts                # 通用工具函数
```

---

## 工作流节点

```
开始 → 文案生成 → 生图提示词 → 图像生成 → 发布文案 → 结束
         ↓            ↓           ↓          ↓
     DeepSeek-V3  DeepSeek-V3  Seedream5.0  DeepSeek-V3

支持 count 参数批量生成 1~6 组，每组独立走完4步，通过 group_start 事件切换。
```

### 节点1：文案生成
- **模型**: deepseek-v3-2-251201
- **输入**: 系列、主题、主物品、主角色、目标年龄、画面风格
- **输出**: 6句式文案 JSON（sentences + vocabulary + total_duration_seconds）
- **Prompt**: `src/lib/prompts.ts` → `SCRIPT_SYSTEM_PROMPT`

### 节点2：生图提示词
- **模型**: deepseek-v3-2-251201
- **输入**: 主题信息 + 文案内容 + 画面风格
- **输出**: 英文生图提示词 JSON（image_prompt + scene_description + main_color）
- **Prompt**: `src/lib/prompts.ts` → `IMAGE_PROMPT_SYSTEM_PROMPT` + `STYLE_PROMPT_MAP`
- **风格支持**: 6 种可选（儿童绘本水彩 / 可爱3D卡通 / 扁平插画 / 日系动漫 / 写实摄影 / 中国风水墨）

### 节点3：图像生成
- **模型**: doubao-seedream-5-0-260128
- **输入**: image_prompt
- **输出**: 图片 URL（9:16 竖屏 1440x2560）
- **风格**: 6种可选（儿童绘本水彩/可爱3D卡通/扁平插画/日系动漫/写实摄影/中国风水墨）

### 节点4：发布文案
- **模型**: deepseek-v3-2-251201
- **输入**: 主题 + 核心词汇
- **输出**: 抖音 + 小红书双平台文案 JSON
- **Prompt**: `src/lib/prompts.ts` → `CAPTION_SYSTEM_PROMPT`

---

## API 接口

### POST `/api/workflow`

流式工作流接口，SSE 协议输出。

**请求体**:
```json
{
  "mode": "theme",
  "series": "水果篇",
  "targetAge": "3-6岁",
  "imageStyle": "children_watercolor",
  "count": 3
}
```

**模式说明**:
- `mode: "theme"` - 主题选择模式：选系列+数量，AI自动挑选不同主物品/角色，适合批量生成
- `mode: "custom"` - 自定义主题模式：自定义主物品/主角色，精雕细琢

**主题模式必填**：mode + series + targetAge + imageStyle + count
**自定义模式必填**：targetAge + imageStyle + (mainObject 或 character 至少一个)

**SSE 事件类型**:
| 事件名 | 说明 | data 内容 |
|--------|------|-----------|
| `connected` | 连接成功 | `{ status: "ok" }` |
| `step_start` | 步骤开始 | `{ step, name, model }` |
| `step_complete` | 步骤完成 | `{ step, data }` |
| `script_delta` | 文案增量 | 文本片段 |
| `prompt_delta` | 提示词增量 | 文本片段 |
| `caption_delta` | 发布文案增量 | 文本片段 |
| `error` | 错误 | `{ step, message }` |
| `done` | 全部完成 | `{ status: "complete" }` |

---

## 开发规范

### 编码规范
- TypeScript strict 模式
- 优先复用 shadcn/ui 组件
- 前后端分离，API 通过 SSE 流式输出

### 关键文件定位
- **修改工作流节点逻辑**：`src/app/api/workflow/route.ts`
- **修改 Prompt 模板**：`src/lib/prompts.ts`
- **修改前端页面**：`src/app/page.tsx`
- **修改设计风格**：`DESIGN.md` + `src/app/globals.css`

### 添加新节点步骤
1. 在 `prompts.ts` 中添加新的 System Prompt
2. 在 `route.ts` 中添加步骤逻辑（step_start → delta → step_complete）
3. 在 `page.tsx` 中添加对应 Tab 和状态管理
4. 在步骤数组 `steps` 中添加新步骤

---

## 构建与运行

```bash
# 安装依赖
pnpm install

# 开发模式
pnpm run dev

# 构建
pnpm run build

# 生产模式
pnpm run start

# 类型检查
pnpm run ts-check

# Lint
pnpm run lint
```
