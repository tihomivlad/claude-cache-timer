# cache-timer

A tiny Claude Code mod that shows how long until your session's prompt cache expires, plus your context and plan usage at a glance.

Claude Code keeps a cache of your conversation so each new message is cheaper to process. That cache expires after **1 hour without activity**. After that, your next message re-processes the whole conversation at full price. The app doesn't show this, so this mod adds one line above the message box:

- **Cache: 42 min left**: counts down once a minute after each reply, amber in the last 10 minutes
- **Cache: in use**: while Claude is working
- **Cache expired: your next message re-reads the whole conversation**: once the hour is up

Above that line it draws three usage meters on one row, each a single line whose background fills up as it is used:

- **Context**: how close the conversation is to being auto-compacted, e.g. `97k of 367k to auto-compact`. 100% is where Claude Code compacts, which can be far below the model's full window. With auto-compact off, it measures against the whole window
- **5-hour limit**: your plan's 5-hour usage window, with `resets in 1h 44m`
- **Weekly limit**: your plan's weekly usage window, with `resets Oct 26`

Bars turn amber at 75% and red at 90%. The 5-hour and weekly meters appear on a Claude subscription; elsewhere they read "no reading yet".

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install cache-timer --marketplace tihomivlad/claude-cache-timer
```

Answer `y` to add the marketplace, then pick a scope (user scope makes it load in every session).

From a shell:

```
claude plugin install cache-timer --marketplace tihomivlad/claude-cache-timer
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `tihomivlad/claude-cache-timer`, then **Add plugin**.

## Good to know

- **The cache timer is an estimate.** It counts from when Claude's last reply finished, which is when the cache was last refreshed.
- **The usage meters come from Claude Code itself**: the context meter moves after every model request, the plan meters after each reply. `/context` shows a lower percentage, because it divides by the whole window, the part held back for compacting included.
- **It assumes the 1-hour cache.** If your account is in usage overage, the cache drops to 5 minutes and the timer will be too generous.
- **It's harmless.** It reads the clock and Claude Code's own usage figures and draws them: no file access, no network, no commands.

Provided as-is, under the MIT license.
