# Layout SYSP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the generate button visible in the first screen by changing the desktop page to a three-column layout with a compact vertical brand rail.

**Architecture:** Keep the existing single-page component and avoid broad refactors. Replace the horizontal sticky header with a narrow brand rail on desktop, make the form column compact, and keep the result area as the main work surface. Mobile remains a stacked layout.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui.

---

### Task 1: Desktop Shell Layout

**Files:**
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Remove the horizontal sticky header**

Delete the `<header>` block near the top of the component so it no longer consumes vertical space before the main content.

- [ ] **Step 2: Change the main grid**

Use a desktop grid like:

```tsx
<main className="mx-auto max-w-[1440px] px-3 py-3 sm:px-4 lg:px-5 lg:py-4">
  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[64px_minmax(320px,360px)_1fr] lg:gap-4 xl:grid-cols-[68px_380px_1fr]">
```

Expected result: desktop has three columns, mobile remains one column.

- [ ] **Step 3: Add a vertical brand rail**

Add a first column before the form:

```tsx
<aside className="hidden lg:flex min-h-[calc(100vh-2rem)] flex-col items-center justify-between rounded-2xl border border-violet-100/70 bg-white/80 px-2 py-4 shadow-sm backdrop-blur-sm">
  ...
</aside>
```

Expected result: brand uses minimum width and supports a short 4-6 character vertical title.

### Task 2: Compact Form Column

**Files:**
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Reduce form card spacing**

Change left form wrapper to:

```tsx
<div className="space-y-3 lg:col-start-2">
```

Change card content spacing to:

```tsx
<CardContent className="space-y-2.5 p-3 lg:p-3.5">
```

- [ ] **Step 2: Shorten controls**

Change select height from `h-10` to `h-9`, mode buttons from `py-2` to `py-1.5`, style cards from `p-2.5` to `p-2`, count buttons from `h-10` to `h-8`.

- [ ] **Step 3: Hide low-priority helper copy on desktop**

Keep helpful hints visible on mobile, but use `lg:hidden` for longer helper lines so the button stays above the fold on desktop.

- [ ] **Step 4: Keep generate button prominent**

Make the generate button:

```tsx
className="h-11 w-full rounded-xl ..."
```

Expected result: button is visible without scrolling on common desktop heights.

### Task 3: Result Work Area

**Files:**
- Modify: `src/app/page.tsx`

- [ ] **Step 1: Move result area to third column**

Change result wrapper to:

```tsx
<div className="space-y-3 lg:col-start-3" ref={scrollRef}>
```

- [ ] **Step 2: Slightly reduce top result chrome**

Reduce process card padding from `px-6 py-4` to `px-4 py-3`.

Expected result: right side starts higher and leaves more first-screen space for actual output.

### Task 4: Verification

**Files:**
- Test: project commands

- [ ] **Step 1: Run TypeScript check**

Run:

```powershell
npx.cmd tsc -p tsconfig.json --noEmit --pretty false
```

Expected: command exits with code 0.

- [ ] **Step 2: Run production build**

Run:

```powershell
npx.cmd next build
```

Expected: build compiles successfully and lists `/` and `/api/workflow`.
