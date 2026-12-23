# The `.agentdeck` session file

A `.agentdeck` file holds a whole AgentDeck session: the terminals and their settings, the
saved output of each terminal, and the program that was running in each one.

## Layout

| Bytes | Content |
| --- | --- |
| 0–3 | The magic `AGDK` |
| 4 | Format version, currently `1` |
| 5 | Flags: bit 0 set means the file is encrypted |
| 6… | The payload |

**Not encrypted:** the payload is the session as UTF-8 JSON, compressed with gzip.

**Encrypted:** the payload is

| Bytes | Content |
| --- | --- |
| 16 | Salt |
| 12 | IV |
| 16 | AES-GCM authentication tag |
| rest | The gzip of the JSON, encrypted with AES-256-GCM |

The key is `scrypt(password, salt, 32)` with N = 2^15, r = 8, p = 1. A wrong password or
a changed byte makes the authentication check fail, so a damaged file is never half read.

## The JSON

```jsonc
{
  "format": "agentdeck-session",
  "savedAt": "2026-12-24T00:10:00.000Z",
  "appVersion": "0.1.0",
  "workspace": { /* the same shape as workspace.json */ },
  "scrollback": { "<terminal id>": "<output, with colors as escape codes>" },
  "running": { "<terminal id>": "<command line that was running>" }
}
```

A reader must refuse a version byte higher than it knows, and must ignore JSON fields it
does not know, so later versions can add fields without breaking older readers.
