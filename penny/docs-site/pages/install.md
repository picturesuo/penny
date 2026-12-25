---
title: Install
description: Build Penny from source and open it, on a Mac, Linux or Windows.
---

There are no downloads yet, so you build Penny from its source.

## What you need

- **A computer** that stays on as much as possible: a Mac with macOS 12 or later, Linux, or Windows 11 (experimental).
- **An AI subscription**: Codex, Grok, Claude, Kimi Code, Copilot, OpenCode Go, OpenRouter with an API key, or Amazon Bedrock.
- **Claude Code**, only if you use a Claude subscription.
- **Git, Node 24 and pnpm 11**, to build Penny.

## Build and open it

```sh
git clone https://github.com/picturesuo/penny.git
cd penny
pnpm install
pnpm build
pnpm start
```

Penny keeps its own saved data, apart from any Infinitary you have installed.
Next, see [First launch](/first-launch/).

## What waits for the first download

These need a published build of Penny, so they do not work yet:

- Penny setting itself up on another computer.
  Build it on each computer and [join them with a link](/your-other-computers/) instead.
- The iPhone, iPad and Android apps, which are in no store yet.
- Installed updates.
  [Update and remove Penny](/update-and-remove/) says how a source copy updates.
