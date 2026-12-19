# cache-timer

A tiny Claude Code mod that shows how long until your session's prompt cache expires.

Claude Code keeps a cache of your conversation so each new message is cheaper to process. That cache expires after **1 hour without activity**. After that, your next message re-processes the whole conversation at full price. The app doesn't show this, so this mod adds one line above the message box:

- **Cache: 42 min left**: counts down once a minute after each reply, amber in the last 10 minutes
- **Cache: in use**: while Claude is working
- **Cache expired: your next message re-reads the whole conversation**: once the hour is up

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

- **It's an estimate.** It counts from when Claude's last reply finished, which is when the cache was last refreshed. It doesn't read anything from Anthropic's servers.
- **It assumes the 1-hour cache.** If your account is in usage overage, the cache drops to 5 minutes and the timer will be too generous.
- **It's harmless.** It reads the clock and draws one line of text: no file access, no network, no commands.

Provided as-is, under the MIT license.
