---
title: Update and remove Penny
description: How to update a copy built from source, how to remove Penny while keeping your saved work, and what deletes it.
---

There are [no downloads yet](/install/), so this page covers a copy you built from source.

## Update

Quit Penny, then run this in its folder:

```sh
git pull
pnpm install
pnpm build
pnpm start
```

An update keeps your saved work.

## Remove Penny

Quit Penny and delete the folder you cloned.
Your saved work stays, so building Penny again picks up where you left off.
If that computer runs work for another, press **Leave** in Settings → **Devices** first.

Your saved work is in:

| System | Folder |
| --- | --- |
| Mac | `~/Library/Application Support/penny-for-your-thoughts` |
| Linux | `~/.config/penny-for-your-thoughts` |
| Windows | `%APPDATA%\penny-for-your-thoughts` |

### What deletes your saved work

Deleting that folder does, and so does an uninstaller app that removes an app's support files.
**Reset Penny** does too, and is there for starting over.

On a computer that runs work for another, work it had not brought home is lost.
See [A computer is listed twice](/troubleshooting/#a-computer-is-listed-twice).

## Reset Penny

**Reset Penny**, in Settings → **General**, takes Penny on the computer you are using back to how it was just installed.
It deletes everything Penny keeps there, including tasks, sign-ins, Secrets, settings and paired devices, and ends every card link.
Projects in your own folders keep every file and commit.
To clear tasks only, use **Purge task data**, the row above it.

1. Press **Reset**.
   Penny says what it deletes and how many open tasks stop.
2. Press **Reset Penny**, or **Keep everything** to change nothing.
3. Confirm it is you the way your computer asks.

On a computer that controls your first mate, the reset covers both computers: that one, and the one where your first mate lives.
If the other one does not answer, nothing is reset on either.

When Penny cannot open, see [Penny could not start](/troubleshooting/#penny-could-not-start).
