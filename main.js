// Snippets — Global code snippets manager
// Storage: ~/.nexion/Plugins-Data/com.nexion.official.snippets/snippets.json

var panelId = "snippets.panel";
var STORE = "snippets.json";
var CLIP_TMP = "__clipboard.tmp";

var LANGUAGES = [
  "javascript", "typescript", "python", "go", "rust", "ruby", "swift",
  "java", "kotlin", "c", "cpp", "csharp", "php", "html", "css", "scss",
  "json", "yaml", "toml", "bash", "sql", "markdown", "dockerfile",
  "plaintext", "other"
];

var EXT_MAP = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
  ts: "typescript", tsx: "typescript",
  py: "python", pyw: "python",
  go: "go",
  rs: "rust",
  rb: "ruby",
  swift: "swift",
  java: "java",
  kt: "kotlin", kts: "kotlin",
  c: "c", h: "c",
  cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", hh: "cpp",
  cs: "csharp",
  php: "php",
  html: "html", htm: "html",
  css: "css",
  scss: "scss", sass: "scss",
  json: "json",
  yml: "yaml", yaml: "yaml",
  toml: "toml",
  sh: "bash", bash: "bash", zsh: "bash",
  sql: "sql",
  md: "markdown", markdown: "markdown",
  dockerfile: "dockerfile"
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function nowISO() { return new Date().toISOString(); }

function loadStore() {
  var raw = nexion.data.readFile(STORE);
  if (!raw) return { version: 1, snippets: [] };
  try {
    var obj = JSON.parse(raw);
    if (!obj || !Array.isArray(obj.snippets)) return { version: 1, snippets: [] };
    return obj;
  } catch (e) {
    return { version: 1, snippets: [] };
  }
}

function saveStore(store) {
  nexion.data.writeFile(STORE, JSON.stringify(store, null, 2));
}

function loadSnippets() { return loadStore().snippets; }

function detectLanguage() {
  var f = nexion.editor && nexion.editor.activeFile;
  if (!f) return null;
  var base = f.split("/").pop() || "";
  if (base.toLowerCase() === "dockerfile") return "dockerfile";
  var dot = base.lastIndexOf(".");
  if (dot < 0) return null;
  var ext = base.substring(dot + 1).toLowerCase();
  return EXT_MAP[ext] || null;
}

function shortPreview(code, max) {
  max = max || 60;
  var first = (code || "").split("\n")[0].trim();
  if (first.length > max) first = first.substring(0, max) + "…";
  return first;
}

function copyToClipboard(text, cb) {
  nexion.data.writeFile(CLIP_TMP, text);
  var abs = nexion.data.path + "/" + CLIP_TMP;
  var res = nexion.process.spawn("bash", [
    "-c",
    'cat "' + abs + '" | pbcopy && rm "' + abs + '"'
  ]);
  if (cb) cb(res && res.exitCode === 0);
}

function bumpUsage(id) {
  var store = loadStore();
  for (var i = 0; i < store.snippets.length; i++) {
    if (store.snippets[i].id === id) {
      store.snippets[i].usageCount = (store.snippets[i].usageCount || 0) + 1;
      store.snippets[i].lastUsedAt = nowISO();
      break;
    }
  }
  saveStore(store);
}

function groupByLanguage(snippets) {
  var groups = {};
  snippets.forEach(function (s) {
    var lang = s.language || "other";
    if (!groups[lang]) groups[lang] = [];
    groups[lang].push(s);
  });
  return groups;
}

function updatePanel() {
  var snippets = loadSnippets();

  if (snippets.length === 0) {
    nexion.ui.updateSidebarPanel(panelId,
      "# Snippets\n\n_No snippets yet._\n\n" +
      "- **⌘⇧N** — New snippet\n" +
      "- **⌘⇧S** — Insert snippet\n" +
      "- **⌘⇧F** — Search");
    return;
  }

  var lines = [];
  lines.push("# Snippets");
  lines.push("");
  lines.push("_" + snippets.length + " total_ · ⌘⇧S insert · ⌘⇧N new · ⌘⇧F search");
  lines.push("");

  var byUsage = snippets.slice().filter(function (s) { return (s.usageCount || 0) > 0; });
  byUsage.sort(function (a, b) { return (b.usageCount || 0) - (a.usageCount || 0); });
  if (byUsage.length > 0) {
    lines.push("## ⭐ Most used");
    lines.push("");
    byUsage.slice(0, 5).forEach(function (s) {
      lines.push("- **" + s.title + "** _(" + s.language + ")_ · " + s.usageCount + "×");
    });
    lines.push("");
  }

  var groups = groupByLanguage(snippets);
  var langs = Object.keys(groups).sort();
  langs.forEach(function (lang) {
    lines.push("## " + lang + " _(" + groups[lang].length + ")_");
    lines.push("");
    groups[lang].forEach(function (s) {
      var tagStr = (s.tags && s.tags.length)
        ? " · " + s.tags.map(function (t) { return "`" + t + "`"; }).join(" ")
        : "";
      lines.push("- **" + s.title + "**" + tagStr);
      var prev = shortPreview(s.code, 60).replace(/`/g, "");
      if (prev) lines.push("  `" + prev + "`");
    });
    lines.push("");
  });

  nexion.ui.updateSidebarPanel(panelId, lines.join("\n"));
}

function pickSnippet(title, filter, cb) {
  var snippets = loadSnippets();
  if (filter) snippets = snippets.filter(filter);
  if (snippets.length === 0) {
    nexion.notifications.showInfo("No snippets found.");
    return;
  }
  snippets.sort(function (a, b) {
    var ua = a.usageCount || 0, ub = b.usageCount || 0;
    if (ua !== ub) return ub - ua;
    return (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "");
  });
  var items = snippets.map(function (s) {
    var label = s.title + "  [" + s.language + "]";
    if (s.usageCount) label += " · " + s.usageCount + "×";
    if (s.tags && s.tags.length) label += " · " + s.tags.join(",");
    return { label: label, value: s.id };
  });
  nexion.notifications.showPicker({
    message: "Select a snippet:",
    items: items,
    title: title
  }, function (val) {
    if (val === null || val === undefined) return;
    for (var i = 0; i < snippets.length; i++) {
      if (snippets[i].id === val) { cb(snippets[i]); return; }
    }
  });
}

function pickLanguage(defaultLang, cb) {
  var items = LANGUAGES.map(function (l) {
    return { label: (l === defaultLang ? "● " : "  ") + l, value: l };
  });
  nexion.notifications.showPicker({
    message: "Language" + (defaultLang ? " (detected: " + defaultLang + ")" : "") + ":",
    items: items,
    title: "Select Language"
  }, function (val) {
    if (val === null || val === undefined) return;
    cb(val);
  });
}

function doInsertFlow(snippet) {
  copyToClipboard(snippet.code, function (ok) {
    if (ok) {
      bumpUsage(snippet.id);
      updatePanel();
      nexion.notifications.showInfo("**" + snippet.title + "** copied to clipboard — press ⌘V to paste.");
    } else {
      nexion.notifications.showError("Failed to copy snippet to clipboard.");
    }
  });
}

function activate() {
  nexion.ui.registerSidebarPanel({
    id: panelId,
    title: "Snippets",
    icon: "chevron.left.forwardslash.chevron.right"
  });

  nexion.commands.register("snippets.show", function () {
    nexion.ui.selectSidebarPanel(panelId);
    updatePanel();
  });

  nexion.commands.register("snippets.add", function () {
    nexion.notifications.showInput({
      message: "Snippet title:",
      placeholder: "e.g. Debounce function",
      title: "New Snippet — 1/4 Title"
    }, function (title) {
      if (!title || !title.trim()) return;
      var defaultLang = detectLanguage() || "plaintext";
      pickLanguage(defaultLang, function (lang) {
        nexion.notifications.showInput({
          message: "Tags (comma-separated, optional):",
          placeholder: "utility, performance",
          title: "New Snippet — 3/4 Tags"
        }, function (tagStr) {
          nexion.notifications.showTextarea({
            message: "Paste your code:",
            placeholder: "// code here",
            title: "New Snippet — 4/4 Code",
            width: 700,
            height: 500
          }, function (code) {
            if (!code || !code.trim()) return;
            var tags = (tagStr || "")
              .split(",")
              .map(function (t) { return t.trim(); })
              .filter(function (t) { return !!t; });
            var store = loadStore();
            store.snippets.push({
              id: uid(),
              title: title.trim(),
              language: lang,
              tags: tags,
              code: code,
              createdAt: nowISO(),
              updatedAt: nowISO(),
              usageCount: 0,
              lastUsedAt: null
            });
            saveStore(store);
            updatePanel();
            nexion.notifications.showInfo("Snippet **" + title.trim() + "** saved.");
          });
        });
      });
    });
  });

  nexion.commands.register("snippets.insert", function () {
    var lang = detectLanguage();
    var filter = null;
    if (lang) {
      var hasMatch = loadSnippets().some(function (s) { return s.language === lang; });
      if (hasMatch) filter = function (s) { return s.language === lang; };
    }
    var title = lang ? "Insert Snippet (" + lang + ")" : "Insert Snippet";
    pickSnippet(title, filter, doInsertFlow);
  });

  nexion.commands.register("snippets.search", function () {
    nexion.notifications.showInput({
      message: "Search (title, language, tags, code):",
      placeholder: "query...",
      title: "Search Snippets"
    }, function (query) {
      if (!query || !query.trim()) return;
      var q = query.toLowerCase();
      pickSnippet("Search: " + query, function (s) {
        return (s.title || "").toLowerCase().indexOf(q) >= 0
          || (s.language || "").toLowerCase().indexOf(q) >= 0
          || ((s.tags || []).some(function (t) { return t.toLowerCase().indexOf(q) >= 0; }))
          || (s.code || "").toLowerCase().indexOf(q) >= 0;
      }, doInsertFlow);
    });
  });

  nexion.commands.register("snippets.edit", function () {
    pickSnippet("Edit Snippet", null, function (s) {
      nexion.notifications.showTextarea({
        message: "Edit code for **" + s.title + "** _(" + s.language + ")_:",
        defaultValue: s.code,
        title: "Edit: " + s.title,
        width: 700,
        height: 500
      }, function (code) {
        if (code === null || code === undefined) return;
        var store = loadStore();
        for (var i = 0; i < store.snippets.length; i++) {
          if (store.snippets[i].id === s.id) {
            store.snippets[i].code = code;
            store.snippets[i].updatedAt = nowISO();
            break;
          }
        }
        saveStore(store);
        updatePanel();
        nexion.notifications.showInfo("Snippet updated.");
      });
    });
  });

  nexion.commands.register("snippets.delete", function () {
    pickSnippet("Delete Snippet", null, function (s) {
      nexion.notifications.showPicker({
        message: "Delete **" + s.title + "**?",
        items: [
          { label: "Yes, delete", value: "yes" },
          { label: "Cancel", value: "no" }
        ],
        title: "Confirm Delete"
      }, function (answer) {
        if (answer !== "yes") return;
        var store = loadStore();
        store.snippets = store.snippets.filter(function (x) { return x.id !== s.id; });
        saveStore(store);
        updatePanel();
        nexion.notifications.showInfo("Snippet deleted.");
      });
    });
  });

  nexion.commands.register("snippets.clear", function () {
    var snippets = loadSnippets();
    if (snippets.length === 0) {
      nexion.notifications.showInfo("No snippets to clear.");
      return;
    }
    nexion.notifications.showPicker({
      message: "Delete all **" + snippets.length + "** snippets?",
      items: [
        { label: "Yes, clear all", value: "yes" },
        { label: "Cancel", value: "no" }
      ],
      title: "Confirm Clear All"
    }, function (answer) {
      if (answer !== "yes") return;
      saveStore({ version: 1, snippets: [] });
      updatePanel();
      nexion.notifications.showInfo("All snippets cleared.");
    });
  });

  updatePanel();
}

function deactivate() {}
