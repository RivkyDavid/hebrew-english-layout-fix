# Hebrew ⇄ English Layout Fix

Forgot to switch your keyboard language and typed `בםמדא` instead of `const`? This extension detects it and fixes it with one key press. It works the other way too: `akuo` → `שלום`.

## Features

- **Instant suggestion:** while you type a word in the wrong layout, the suggestion list opens by itself with the converted word selected. Press **Enter** to replace it.
- **Detection:** wrong-layout words are underlined. Press `Ctrl+.` on the word and choose **Replace with "const"**, or fix every such word in the file at once.
- **Keyboard shortcut:** `Alt+Q` (`Ctrl+Q` on macOS) converts the word at the cursor or the selected text. The direction is detected automatically. Also available from the right-click menu.
- **English → Hebrew:** in plain text and Markdown files, English-layout words that should be Hebrew are detected too. In any other file, use the shortcut.

## How it decides a word is wrong

- **Hebrew → English:** the word is converted and checked against programming keywords, an English dictionary and identifiers already used in the file. Hebrew words that are malformed, such as a final letter in the middle of a word (`ם` in `בםמדא`), are a strong signal. Regular Hebrew comments are left alone.
- **English → Hebrew:** the word is not in the English dictionary (about 76,000 words) or the file, and its conversion is valid Hebrew.

## Settings

| Setting | Default | Description |
|---|---|---|
| `hebEngFix.enable` | `true` | Detect and mark wrong-layout words |
| `hebEngFix.suggestions` | `true` | Show the conversion in the suggestion list |
| `hebEngFix.autoOpenSuggestion` | `true` | Open the suggestion list automatically, so Enter replaces the word |
| `hebEngFix.autoFix` | `false` | Replace confident Hebrew → English matches automatically after a space |
| `hebEngFix.severity` | `information` | Marker style: `hint`, `information`, `warning` or `error` |
| `hebEngFix.englishToHebrew.languages` | `["plaintext","markdown"]` | File types where English → Hebrew detection runs (`"*"` for all) |

To change the shortcut, open **Keyboard Shortcuts** (`Ctrl+K Ctrl+S`) and search for `Hebrew/English Fix`.

## Keyboard layout

Standard Israeli layout (SI-1452).

## License

MIT. The English word list comes from SCOWL (see `words/SCOWL-LICENSE.txt`).
