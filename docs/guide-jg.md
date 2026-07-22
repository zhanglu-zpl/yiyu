# Guide JG

JG = 架构。这个文档用比较简单的话说明项目现在怎么分层，以及以后接 Web、H5、小程序时应该往哪里扩展。

## 1. Now

现在项目是一个 Next.js 应用，主要有三层：

1. Page UI

文件：`src/app/page.tsx`

作用：用户看到的页面。负责选择主题、年龄、风格、生成数量，也负责展示生成结果。

2. API

文件：`src/app/api/workflow/route.ts`

作用：接收页面请求，然后一步一步调用 AI：文案、生图提示词、发布文案、图片。

3. Lib

目录：`src/lib`

作用：放可复用的代码。现在已经把选项、类型、请求校验、SSE 客户端都放到这里。

## 2. New Files

这次新增了几个基础文件：

`src/lib/workflow-options.ts`

放主题、年龄、风格、输入长度限制。以后 Web、H5、小程序都应该用同一套选项。

`src/lib/workflow-types.ts`

放工作流相关 TypeScript 类型。它像一张“字段说明表”，告诉代码每个数据长什么样。

`src/lib/workflow-schema.ts`

放请求校验规则。比如自定义模式下，主物品和主角色至少要填一个。

`src/lib/workflow-client.ts`

放浏览器调用 `/api/workflow` 的逻辑。页面不用自己解析 SSE 流，后续 H5 页面也可以复用。

## 3. Why

这样拆分的好处：

1. Page 更轻

页面专心做展示，不要塞太多业务规则。

2. API 更稳

后端先校验参数，错了就直接告诉前端，避免 AI 接到乱参数。

3. Multi App 更方便

以后 Web、H5、小程序都调用同一个 API，不需要每端写一套工作流。

## 4. Next

后面建议继续做这几步：

1. 拆 UI

把 `src/app/page.tsx` 拆成多个小组件，比如表单区、步骤区、结果区。

2. 拆 Service

把 `src/app/api/workflow/route.ts` 里的 AI 编排逻辑拆到 `src/server/workflow-service.ts`。

3. Add DB

增加数据库，保存每次生成记录。这样刷新页面后结果不会丢，小程序也能看历史。

4. Add Auth

增加登录、用量限制、生成次数统计。上线后很重要。

## 5. Multi App

推荐方向：

Web 和 H5：继续用 Next.js 做响应式页面。

小程序短期：可以用 WebView 打开 H5，最快。

小程序长期：做原生小程序页面，但调用同一个后端 API。

最终结构：

```text
Web / H5 / 小程序
  -> /api/workflow
  -> workflow service
  -> AI model
  -> DB + image storage
```
