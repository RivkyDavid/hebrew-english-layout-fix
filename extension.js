'use strict';
const vscode = require('vscode');
const core = require('./lib/core');

const SECTION = 'hebEngFix';
const MAX_DOC_LENGTH = 500000;
let diagnostics;
const timers = new Map();
let applyingAutoFix = false;

function cfg() { return vscode.workspace.getConfiguration(SECTION); }

function engToHebEnabled(doc) {
  const langs = cfg().get('englishToHebrew.languages', ['plaintext', 'markdown']);
  return langs.includes('*') || langs.includes(doc.languageId);
}

function severity() {
  switch (cfg().get('severity', 'information')) {
    case 'error': return vscode.DiagnosticSeverity.Error;
    case 'warning': return vscode.DiagnosticSeverity.Warning;
    case 'hint': return vscode.DiagnosticSeverity.Hint;
    default: return vscode.DiagnosticSeverity.Information;
  }
}

function scanDocument(doc) {
  const text = doc.getText();
  if (text.length > MAX_DOC_LENGTH) return [];
  return core.scanText(text, { hebToEng: true, engToHeb: engToHebEnabled(doc) });
}

function refresh(doc) {
  if (!diagnostics) return;
  if (!cfg().get('enable', true) || doc.uri.scheme === 'output') {
    diagnostics.delete(doc.uri);
    return;
  }
  const items = scanDocument(doc).map((f) => {
    const range = new vscode.Range(doc.positionAt(f.start), doc.positionAt(f.end));
    const msg = f.direction === 'he2en'
      ? `Typed in Hebrew layout instead of English: "${f.original}" → "${f.replacement}"`
      : `Typed in English layout instead of Hebrew: "${f.original}" → "${f.replacement}"`;
    const d = new vscode.Diagnostic(range, msg, severity());
    d.source = 'Hebrew/English Fix';
    d.code = f.direction;
    d.replacement = f.replacement;
    return d;
  });
  diagnostics.set(doc.uri, items);
}

function scheduleRefresh(doc) {
  const key = doc.uri.toString();
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => { timers.delete(key); refresh(doc); }, 300));
}

class FixProvider {
  provideCodeActions(doc, range, context) {
    const actions = [];
    const ours = context.diagnostics.filter((d) => d.source === 'Hebrew/English Fix' && d.replacement);
    for (const d of ours) {
      const a = new vscode.CodeAction(`Replace with "${d.replacement}"`, vscode.CodeActionKind.QuickFix);
      a.edit = new vscode.WorkspaceEdit();
      a.edit.replace(doc.uri, d.range, d.replacement);
      a.diagnostics = [d];
      a.isPreferred = true;
      actions.push(a);
    }
    const all = (diagnostics.get(doc.uri) || []);
    if (ours.length && all.length > 1) {
      const a = new vscode.CodeAction(`Fix all ${all.length} wrong-layout words in this file`, vscode.CodeActionKind.QuickFix);
      a.edit = new vscode.WorkspaceEdit();
      for (const d of all) a.edit.replace(doc.uri, d.range, d.replacement);
      a.diagnostics = all.slice();
      actions.push(a);
    }
    if (!ours.length) {
      // Manual conversion of whatever is under the cursor / selected
      let target = null;
      if (!range.isEmpty && range.start.line === range.end.line) {
        target = { range, text: doc.getText(range) };
      } else {
        const line = doc.lineAt(range.start.line).text;
        const t = core.tokenAt(line, range.start.character);
        if (t) target = { range: new vscode.Range(range.start.line, t.start, range.start.line, t.end), text: t.text };
      }
      if (target && target.text.trim()) {
        const conv = core.convertAuto(target.text);
        if (conv !== target.text) {
          const a = new vscode.CodeAction(`Convert keyboard layout: "${target.text}" → "${conv}"`, vscode.CodeActionKind.RefactorRewrite);
          a.edit = new vscode.WorkspaceEdit();
          a.edit.replace(doc.uri, target.range, conv);
          actions.push(a);
        }
      }
    }
    return actions;
  }
}

class CompletionProvider {
  provideCompletionItems(doc, pos) {
    if (!cfg().get('enable', true) || !cfg().get('suggestions', true)) return undefined;
    const line = doc.lineAt(pos.line).text.slice(0, pos.character);
    const items = [];
    const heb = line.match(/[א-ת'\/A-Z]+$/);
    if (heb && /[א-ת]/.test(heb[0])) {
      let text = heb[0];
      // a leading "/" or "'" is usually q/w; keep it unless the inner part converts to a known word
      const inner = text.replace(/^['\/]+/, '');
      if (inner !== text && core.analyzeHebrewToken(inner, null) && !core.analyzeHebrewToken(text, null)) text = inner;
      const conv = core.hebToEng(text);
      if (conv !== text) {
        const range = new vscode.Range(pos.line, pos.character - text.length, pos.line, pos.character);
        const item = new vscode.CompletionItem(conv, vscode.CompletionItemKind.Text);
        item.detail = `Typed in Hebrew layout: ${text}`;
        item.documentation = 'Keyboard layout conversion (Hebrew → English). Press Enter to replace.';
        item.filterText = text;
        item.sortText = '\u0000';
        item.range = range;
        item.preselect = true;
        items.push(item);
      }
    } else if (engToHebEnabled(doc)) {
      const eng = line.match(/[a-z,.;]+$/);
      if (eng && eng[0].length >= 2) {
        const r = core.analyzeEnglishToken(eng[0], null);
        if (r && r.end === eng[0].length) {
          const text = eng[0].slice(r.start);
          const range = new vscode.Range(pos.line, pos.character - text.length, pos.line, pos.character);
          const item = new vscode.CompletionItem(r.replacement, vscode.CompletionItemKind.Text);
          item.detail = `Typed in English layout: ${text}`;
          item.filterText = text;
          item.sortText = '\u0000';
          item.range = range;
          items.push(item);
        }
      }
    }
    // isIncomplete: re-query on every keystroke, so the conversion follows the whole word being typed
    return new vscode.CompletionList(items, true);
  }
}

async function convertCommand() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const doc = editor.document;
  const edits = [];
  for (const sel of editor.selections) {
    if (!sel.isEmpty) {
      const text = doc.getText(sel);
      edits.push({ range: sel, text: core.convertAuto(text) });
    } else {
      const line = doc.lineAt(sel.active.line).text;
      const t = core.tokenAt(line, sel.active.character);
      if (t) {
        edits.push({ range: new vscode.Range(sel.active.line, t.start, sel.active.line, t.end), text: core.convertAuto(t.text) });
      }
    }
  }
  if (!edits.length) {
    vscode.window.setStatusBarMessage('Hebrew/English Fix: no word to convert', 2500);
    return;
  }
  await editor.edit((b) => { for (const e of edits) b.replace(e.range, e.text); });
}

async function fixAllCommand() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const findings = scanDocument(editor.document);
  if (!findings.length) {
    vscode.window.setStatusBarMessage('Hebrew/English Fix: nothing to fix', 2500);
    return;
  }
  const doc = editor.document;
  await editor.edit((b) => {
    for (const f of findings) b.replace(new vscode.Range(doc.positionAt(f.start), doc.positionAt(f.end)), f.replacement);
  });
  vscode.window.setStatusBarMessage(`Hebrew/English Fix: fixed ${findings.length} word(s)`, 3000);
}

let suggestTimer;
function maybeOpenSuggest(e) {
  if (!cfg().get('enable', true) || !cfg().get('suggestions', true) || !cfg().get('autoOpenSuggestion', true)) return;
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document !== e.document || e.contentChanges.length !== 1) return;
  const ch = e.contentChanges[0];
  if (ch.text.length !== 1 || ch.rangeLength !== 0 || /\s/.test(ch.text)) return;
  const pos = new vscode.Position(ch.range.start.line, ch.range.start.character + 1);
  const line = e.document.lineAt(pos.line).text.slice(0, pos.character);
  let hit = false;
  const heb = line.match(/[\u05D0-\u05EA'\/A-Z]+$/);
  if (heb && /[\u05D0-\u05EA]/.test(heb[0])) {
    const ids = core.collectIdentifiers(e.document.getText());
    const tok = heb[0].replace(/^['\/]+/, '');
    hit = !!(core.analyzeHebrewToken(heb[0], ids) || (tok !== heb[0] && core.analyzeHebrewToken(tok, ids)));
  } else if (engToHebEnabled(e.document)) {
    const eng = line.match(/(^|[^\w$@#\\\/\-:'"`])([a-z,.;]{3,})$/);
    if (eng) {
      const r = core.analyzeEnglishToken(eng[2], core.collectIdentifiers(e.document.getText()));
      hit = !!(r && r.end === eng[2].length);
    }
  }
  if (!hit) return;
  clearTimeout(suggestTimer);
  suggestTimer = setTimeout(() => vscode.commands.executeCommand('editor.action.triggerSuggest'), 50);
}

function onChange(e) {
  scheduleRefresh(e.document);
  maybeOpenSuggest(e);
  if (applyingAutoFix || !cfg().get('autoFix', false)) return;
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document !== e.document || e.contentChanges.length !== 1) return;
  const ch = e.contentChanges[0];
  if (!/^[\s(){}\[\];:=<>+\-*&|!?]$/.test(ch.text) || ch.rangeLength !== 0) return;
  const pos = ch.range.start;
  const line = e.document.lineAt(pos.line).text.slice(0, pos.character);
  const m = line.match(/[א-ת'\/A-Z]+$/);
  if (!m || !/[א-ת]/.test(m[0])) return;
  const ids = core.collectIdentifiers(e.document.getText());
  const r = core.analyzeHebrewToken(m[0], ids);
  if (!r || !r.confident) return;
  const range = new vscode.Range(pos.line, pos.character - m[0].length, pos.line, pos.character);
  applyingAutoFix = true;
  editor.edit((b) => b.replace(range, r.replacement), { undoStopBefore: true, undoStopAfter: true })
    .then(() => { applyingAutoFix = false; }, () => { applyingAutoFix = false; });
}

function activate(context) {
  diagnostics = vscode.languages.createDiagnosticCollection('hebEngFix');
  context.subscriptions.push(
    diagnostics,
    vscode.languages.registerCodeActionsProvider({ scheme: '*' }, new FixProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.RefactorRewrite]
    }),
    vscode.languages.registerCompletionItemProvider({ scheme: '*' }, new CompletionProvider()),
    vscode.commands.registerCommand('hebEngFix.convert', convertCommand),
    vscode.commands.registerCommand('hebEngFix.fixAll', fixAllCommand),
    vscode.commands.registerCommand('hebEngFix.toggle', async () => {
      const now = cfg().get('enable', true);
      await cfg().update('enable', !now, vscode.ConfigurationTarget.Global);
      vscode.window.setStatusBarMessage(`Hebrew/English Fix: ${!now ? 'enabled' : 'disabled'}`, 2500);
    }),
    vscode.workspace.onDidOpenTextDocument(scheduleRefresh),
    vscode.workspace.onDidChangeTextDocument(onChange),
    vscode.workspace.onDidCloseTextDocument((d) => diagnostics.delete(d.uri)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(SECTION)) vscode.workspace.textDocuments.forEach(refresh);
    })
  );
  vscode.workspace.textDocuments.forEach(scheduleRefresh);
}

function deactivate() {}

module.exports = { activate, deactivate };
