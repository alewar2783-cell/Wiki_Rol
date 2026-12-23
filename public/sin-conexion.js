// El lector de la pantalla «Sin conexión» (T4, NFR-04c): lista y abre las páginas que esta persona guardó en el dispositivo.
// Es un archivo suelto a propósito: sin internet no se puede cargar nada de la app. Lo guarda public/sw-offline.js.
// REGLA: lo guardado se dibuja SIEMPRE como texto (textContent), nunca como HTML. Así nada de una copia puede ejecutarse.
// El nombre de la base, los almacenes y el vencimiento son los de src/lib/offline/policy.ts; lo comprueba
// src/lib/offline/reader.test.ts. Si cambiás este archivo, subí la versión de SHELL_CACHE en public/sw-offline.js.
(function (root) {
  var DB_NAME = "wiki-sin-internet";
  var DB_VERSION = 1;
  var COPIES = "copias";
  var META = "estado";
  var META_KEY = "state";
  var MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  var CLOCK_SLACK_MS = 24 * 60 * 60 * 1000;

  // Las que se pueden mostrar: de la cuenta que prendió la opción y comprobadas hace 7 días o menos. La última abierta, primero.
  function readableCopies(copies, account, now) {
    return copies
      .filter(function (copy) {
        var age = now - copy.checkedAt;
        return copy.account === account && age <= MAX_AGE_MS && age >= -CLOCK_SLACK_MS;
      })
      .sort(function (a, b) {
        return b.openedAt - a.openedAt;
      });
  }

  // Qué copia pide una dirección: la misma con que se visitó, o la que lleva su id (entero, o los 8 últimos caracteres).
  // No depende de cómo se escriba el título en la dirección.
  function copyForPath(copies, pathname) {
    var path = safeDecode(pathname).toLowerCase().replace(/\/+$/, "");
    var world = /^\/w\/([^/]+)\/p\/(?:.*\/)?([^/]+)$/.exec(path);
    if (!world) return null;
    for (var i = 0; i < copies.length; i += 1) {
      if (safeDecode(copies[i].path).toLowerCase() === path) return copies[i];
    }
    var short = /(?:^|-)([0-9a-f]{8})$/.exec(world[2]);
    for (var j = 0; j < copies.length; j += 1) {
      if (copies[j].worldSlug.toLowerCase() !== world[1]) continue;
      if (copies[j].id === world[2]) return copies[j];
      if (short && copies[j].id.slice(-8) === short[1]) return copies[j];
    }
    return null;
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      DB_NAME: DB_NAME,
      DB_VERSION: DB_VERSION,
      COPIES: COPIES,
      META: META,
      META_KEY: META_KEY,
      MAX_AGE_MS: MAX_AGE_MS,
      readableCopies: readableCopies,
      copyForPath: copyForPath,
    };
    return;
  }

  var document = root.document;
  var listBox = document.getElementById("copias");
  var listItems = document.getElementById("copias-lista");
  var notSaved = document.getElementById("no-guardada");
  var reader = document.getElementById("lectura");
  var readerBody = document.getElementById("lectura-texto");
  var notice = document.getElementById("aviso");
  var dates = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" });
  var copies = [];

  function done(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(request.error);
      };
    });
  }

  // Sin crearla: si la base no existe es que nunca se prendió la opción
  function openDb() {
    var request = root.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = function () {
      request.transaction.abort();
    };
    return done(request);
  }

  async function load() {
    var db = await openDb();
    try {
      var tx = db.transaction([COPIES, META], "readonly");
      var found = await Promise.all([
        done(tx.objectStore(META).get(META_KEY)),
        done(tx.objectStore(COPIES).getAll()),
      ]);
      return found[0] ? readableCopies(found[1], found[0].account, Date.now()) : [];
    } finally {
      db.close();
    }
  }

  // Abrirla cuenta como uso: al llegar al tope se borran las que hace más que no se abren
  async function markOpened(id) {
    var db = await openDb();
    try {
      var store = db.transaction(COPIES, "readwrite").objectStore(COPIES);
      var copy = await done(store.get(id));
      if (copy) {
        copy.openedAt = Date.now();
        await done(store.put(copy));
      }
    } finally {
      db.close();
    }
  }

  function element(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function when(copy) {
    return "Copia del " + dates.format(new Date(copy.checkedAt));
  }

  var UNKNOWN = "¡El personaje no sabe esto!";
  var TAGS = { h1: "h2", h2: "h3", h3: "h4", quote: "blockquote", code: "pre" };

  function drawBlock(block) {
    var node;
    switch (block.kind) {
      case "divider":
        node = element("hr");
        break;
      case "table":
        node = element("div", "", "tabla");
        node.appendChild(drawTable(block));
        break;
      case "toggle":
        node = element("details");
        node.appendChild(element("summary", block.text || "…"));
        break;
      case "panel":
        node = element("section", "", "panel");
        if (block.text) node.appendChild(element("p", block.text));
        break;
      case "group":
        node = element("div");
        break;
      case "bullet":
        node = element("p", "• " + block.text, "item");
        break;
      case "number":
        node = element("p", block.n + ". " + block.text, "item");
        break;
      case "todo":
        node = element("p", (block.checked ? "Hecho: " : "Pendiente: ") + block.text, "item");
        break;
      case "note":
        node = element("p", block.text, "nota");
        break;
      default:
        node = element(TAGS[block.kind] || "p", block.text);
    }
    (block.children || []).forEach(function (child) {
      node.appendChild(drawBlock(child));
    });
    if (!block.unknown) return node;
    var marked = element("div", "", "no-sabe");
    marked.appendChild(element("p", UNKNOWN, "nota"));
    marked.appendChild(node);
    return marked;
  }

  function drawTable(block) {
    var table = element("table");
    (block.rows || []).forEach(function (cells, index) {
      var row = element("tr");
      cells.forEach(function (cell) {
        row.appendChild(element(block.header && index === 0 ? "th" : "td", cell));
      });
      table.appendChild(row);
    });
    return table;
  }

  function drawFacts(facts) {
    var list = element("dl");
    var section = null;
    facts.forEach(function (fact) {
      if (fact.section && fact.section !== section) {
        list.appendChild(element("div", fact.section, "apartado"));
      }
      section = fact.section;
      list.appendChild(element("dt", fact.label + (fact.unknown ? " (" + UNKNOWN + ")" : "")));
      list.appendChild(element("dd", fact.value));
    });
    return list;
  }

  function showCopy(copy) {
    readerBody.replaceChildren(
      element("p", copy.worldName, "mundo"),
      element("h1", copy.title),
      element("p", when(copy), "fecha"),
    );
    if (copy.unknown) readerBody.appendChild(element("p", UNKNOWN, "nota"));
    if (copy.facts.length) readerBody.appendChild(drawFacts(copy.facts));
    copy.blocks.forEach(function (block) {
      readerBody.appendChild(drawBlock(block));
    });
    document.title = copy.title + " · Sin conexión";
    notice.hidden = true;
    listBox.hidden = true;
    reader.hidden = false;
    root.scrollTo(0, 0);
    markOpened(copy.id).catch(function () {});
  }

  function showList() {
    listItems.replaceChildren.apply(
      listItems,
      copies.map(function (copy) {
        var item = element("li");
        var button = element("button", "", "copia");
        button.type = "button";
        button.appendChild(element("strong", copy.title));
        button.appendChild(element("span", copy.worldName + " · " + when(copy)));
        button.addEventListener("click", function () {
          // Con su dirección en la barra: «Reintentar» o recargar abre la página de verdad
          root.history.pushState({ copy: copy.id }, "", copy.path);
          showCopy(copy);
        });
        item.appendChild(button);
        return item;
      }),
    );
    document.title = "Sin conexión · Wiki Rol";
    reader.hidden = true;
    notice.hidden = false;
    listBox.hidden = copies.length === 0;
  }

  // Lo que pide la dirección, si está guardado; si no, la lista
  function show() {
    var state = root.history.state;
    var wanted =
      state && state.copy
        ? copies.find(function (copy) {
            return copy.id === state.copy;
          })
        : state && state.list
          ? null
          : copyForPath(copies, root.location.pathname);
    if (wanted) return showCopy(wanted);
    notSaved.hidden = !/^\/w\/[^/]+\/p\//.test(root.location.pathname);
    showList();
  }

  document.getElementById("volver").addEventListener("click", function () {
    root.history.pushState({ list: true }, "");
    notSaved.hidden = true;
    showList();
  });
  root.addEventListener("popstate", show);

  // Volvió internet: se abre la página de verdad, y la app comprueba si las copias siguen valiendo. El aviso «online» puede
  // llegar antes de que la red funcione y no se repite: primero se prueba, y si falla se vuelve a probar más tarde. Si no,
  // la persona quedaría leyendo, con internet, una copia de algo que quizá ya no puede ver.
  var RETRIES_MS = [3000, 20000, 60000]; // el último se repite
  var timer;

  function retryLater(attempt) {
    root.clearTimeout(timer);
    if (root.navigator.onLine === false) return; // sin red: ya va a avisar «online»
    timer = root.setTimeout(
      function () {
        reconnect(attempt + 1);
      },
      RETRIES_MS[Math.min(attempt, RETRIES_MS.length - 1)],
    );
  }

  function reconnect(attempt) {
    root.clearTimeout(timer);
    root
      .fetch("/sin-conexion.html", { method: "HEAD", cache: "no-store" })
      .then(function (response) {
        if (!response.ok) return retryLater(attempt);
        if (root.location.pathname === "/sin-conexion.html") root.location.replace("/");
        else root.location.reload();
      })
      .catch(function () {
        retryLater(attempt);
      });
  }

  root.addEventListener("online", function () {
    reconnect(0);
  });
  retryLater(0); // esta pantalla también aparece si el dispositivo cree tener red pero el pedido falló

  load()
    .catch(function () {
      return []; // nunca se guardó nada, o el navegador no deja leerlo
    })
    .then(function (found) {
      copies = found;
      show();
    });
})(typeof self !== "undefined" ? self : this);
