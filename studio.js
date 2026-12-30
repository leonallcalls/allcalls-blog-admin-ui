"use strict";
const $ = (id) => document.getElementById(id),
  body = $("copy");
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const dateText = (d) =>
  d
    ? new Date(d + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No date";
const fields = ["category", "title", "author", "date"];
let me,
  db,
  docs = [],
  doc,
  tab = "All",
  mode,
  dirty = false,
  wait,
  notice,
  chain = Promise.resolve(true),
  generation = 0,
  position = 0;
const admin = () => me?.role === "admin";
function say(text) {
  $("toast").hidden = false;
  $("toast").textContent = text;
  clearTimeout(notice);
  notice = setTimeout(() => ($("toast").hidden = true), 3600);
}
function flip(fn) {
  if (
    document.startViewTransition &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return document.startViewTransition(fn).updateCallbackDone;
  fn();
  return Promise.resolve();
}
function show(next) {
  mode = next;
  for (const name of ["library", "writer", "reader"])
    $(name).hidden = name !== mode;
  if (mode === "reader") syncLayout();
  $("modes").hidden = mode === "library";
  $("writing").hidden = mode !== "writer";
  $("viewing").hidden = mode !== "reader";
  $("edit").setAttribute("aria-pressed", mode === "writer");
  $("preview").setAttribute("aria-pressed", mode === "reader");
  $("export").hidden = !admin();
  $("state").textContent =
    mode === "library"
      ? "Demo · " + me.role
      : dirty
      ? "Unsaved"
      : "On this device";
  window.scrollTo(0, 0);
}
function store(op, value) {
  return new Promise((resolve, reject) => {
    let tx = db.transaction(
        "drafts",
        op === "getAll" ? "readonly" : "readwrite"
      ),
      s = tx.objectStore("drafts"),
      r = value === undefined ? s[op]() : s[op](value);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () =>
      reject(Error("Local storage unavailable. Check available space."));
  });
}
function dialog(title, html, label, action, locked = false) {
  $("submit").disabled = false;
  $("heading").textContent = title;
  $("fields").innerHTML = html;
  $("error").textContent = "";
  $("submit").textContent = label;
  $("close").hidden = locked;
  $("modal").oncancel = (e) => {
    if (locked) e.preventDefault();
  };
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    $("submit").disabled = true;
    try {
      if ((await action()) !== false) $("modal").close();
    } catch (err) {
      $("error").textContent = err.message;
    } finally {
      $("submit").disabled = false;
    }
  };
  if (!$("modal").open) $("modal").showModal();
  $("fields").querySelector("input,textarea")?.focus();
}
$("close").onclick = () => $("modal").close();

for (const button of $("bar").querySelectorAll("button:has(.railIcon)")) {
  const label = button.textContent.trim().replace("←", "").trim();
  if (label) {
    button.title = label;
    button.setAttribute("aria-label", label);
  }
}
const root = document.body;
const positionKey = "studio.position";
let narrowExpanded = false;
const narrow = () =>
  matchMedia("(max-width: 760px), (max-height: 600px)").matches;
function dock(edge) {
  const side = ["left", "right"].includes(edge);
  root.dataset.edge = edge;
  root.classList.toggle("side", side);
  root.classList.toggle(
    "compact",
    side &&
      (narrow()
        ? !narrowExpanded
        : localStorage.getItem("studio.compact") === "true")
  );
  for (const option of $("positions").children)
    option.setAttribute("aria-pressed", option.value === edge);
  $("fold").hidden = !side;
  $("fold").setAttribute("aria-expanded", !root.classList.contains("compact"));
  $("fold").title = root.classList.contains("compact")
    ? "Expand toolbar"
    : "Collapse toolbar";
  $("fold").setAttribute("aria-label", $("fold").title);
  if (mode === "writer") requestAnimationFrame(resize);
}
function closeProfile() {
  $("profile").hidden = true;
  $("account").setAttribute("aria-expanded", "false");
}
$("account").onclick = () => {
  if (!$("profile").hidden) return closeProfile();
  $("profile").hidden = false;
  $("account").setAttribute("aria-expanded", "true");
  $("positions")
    .querySelector('[aria-pressed="true"]')
    .focus({ preventScroll: true });
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#profile,#account")) closeProfile();
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest?.("#profile,#account")) closeProfile();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("profile").hidden) {
    closeProfile();
    $("account").focus();
  }
});
$("positions").onclick = ({ target }) => {
  const edge = target.closest("button")?.value;
  if (!edge) return;
  narrowExpanded = false;
  localStorage.setItem(positionKey, edge);
  closeProfile();
  flip(() => dock(edge));
  $("account").focus({ preventScroll: true });
};
$("fold").onclick = () => {
  const expand = root.classList.contains("compact");
  if (narrow()) narrowExpanded = expand;
  else localStorage.setItem("studio.compact", String(!expand));
  flip(() => dock(root.dataset.edge));
};
window.addEventListener("resize", () => {
  if (!narrow()) narrowExpanded = false;
  if (me) dock(root.dataset.edge);
});
async function start() {
  $("signedOut").hidden = true;
  $("bar").hidden = false;
  $("account").textContent = admin() ? "AD" : "ED";
  $("who").textContent = admin() ? "Demo · Admin" : "Demo · Editor";
  $("role").textContent = admin() ? "Try editor view" : "Try admin view";
  dock(localStorage.getItem(positionKey) || "top");
  docs = await store("getAll");
  show("library");
  list();
}
$("role").onclick = async () => {
  closeProfile();
  if (!(await flush())) return;
  me = { role: admin() ? "editor" : "admin" };
  await start();
};
function signOut() {
  closeProfile();
  me = null;
  generation++;
  mode = "signedOut";
  doc = null;
  docs = [];
  proof = "";
  page.removeAttribute("srcdoc");
  for (const id of ["library", "writer", "reader", "bar"]) $(id).hidden = true;
  root.classList.remove("side", "compact");
  $("signedOut").hidden = false;
  sessionStorage.setItem("studio.signedOut", "1");
  $("login").focus();
}
$("logout").onclick = async () => {
  if (await flush()) signOut();
};
$("login").onclick = async () => {
  sessionStorage.removeItem("studio.signedOut");
  me = { role: "admin" };
  await start();
};
const articlesFor = (drafts, originals) => {
  const ids = new Set(drafts.map(({ id }) => id));
  return [...drafts]
    .sort((a, b) => b.updated - a.updated)
    .concat(originals.filter(({ id }) => !ids.has(id)));
};
const matches = (article, filter) =>
  filter === "All" || (article.status || "Archive") === filter;
const containsText = (article, query) =>
  [article.title, article.category, article.author]
    .join(" ")
    .toLowerCase()
    .includes(query);
function list() {
  const q = $("search").value.trim().toLowerCase();
  const combined = articlesFor(docs, archive);
  const match = matches;
  $("tabs").innerHTML = ["All", "Draft", "Review", "Approved"]
    .map(
      (t) =>
        '<button class="' +
        (tab === t ? "active" : "") +
        '" data-tab="' +
        t +
        '">' +
        t +
        " " +
        combined.filter((d) => match(d, t)).length +
        "</button>"
    )
    .join("");
  const hits = combined.filter((d) => matches(d, tab) && containsText(d, q));
  const card = (d, kind) =>
    '<button class="' +
    kind +
    '" data-id="' +
    esc(d.id) +
    '">' +
    (d.cover
      ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' +
        esc(imageSrc(d.cover)) +
        '">'
      : '<span class="blank"></span>') +
    '<span class="text"><span class="tag ' +
    (d.status || "").toLowerCase() +
    '">' +
    esc(d.status ? d.status + " · " : "") +
    esc(d.category || "Uncategorised") +
    '</span><span class="name">' +
    esc(d.title || "Untitled article") +
    '</span></span><span class="sub">' +
    esc(d.author || "Unassigned") +
    " &nbsp; · &nbsp; " +
    dateText(d.date) +
    "</span></button>";
  $("results").innerHTML = hits.length
    ? '<div class="grid">' +
      hits
        .slice(0, 3)
        .map((d) => card(d, "card"))
        .join("") +
      "</div>" +
      hits
        .slice(3)
        .map((d) => card(d, "item"))
        .join("")
    : "<p>No articles here yet.</p>";
  $("results").onclick = (e) => {
    let id = e.target.closest("button")?.dataset.id;
    if (id) openDoc(combined.find((d) => d.id === id));
  };
}
$("tabs").onclick = (e) => {
  if (e.target.dataset.tab) {
    tab = e.target.dataset.tab;
    list();
  }
};
$("search").oninput = list;
$("topics").innerHTML = [...new Set(archive.map((d) => d.category))]
  .map((t) => '<option value="' + esc(t) + '">')
  .join("");
$("new").onclick = () =>
  openDoc(
    {
      id: crypto.randomUUID(),
      title: "",
      author: "AllCalls Editorial",
      category: "",
      date: new Date().toLocaleDateString("sv-SE"),
      body: "",
      alt: "",
      summary: "",
      cover: "",
    },
    true
  );
function imageSrc(s) {
  return /^(assets-[\w./-]+\.(jpe?g|png|webp)|data:image\/jpeg;base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"<>]+)$/i.test(
    s
  ) && !s.includes("..")
    ? s
    : "";
}
function safeBody(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  for (const el of t.content.querySelectorAll("*")) {
    if (
      el.namespaceURI !== "http://www.w3.org/1999/xhtml" ||
      !"P DIV BR H2 H3 A EM I STRONG B U LI UL OL TABLE TR TH TD THEAD TBODY FIGURE FIGCAPTION HR SPAN IMG BLOCKQUOTE"
        .split(" ")
        .includes(el.tagName)
    ) {
      el.remove();
      continue;
    }
    for (const a of [...el.attributes]) {
      if (
        a.name === "href" &&
        el.tagName === "A" &&
        /^(https?:\/\/|mailto:|#|\/(?!\/))/i.test(a.value)
      )
        continue;
      if (a.name === "src" && el.tagName === "IMG" && imageSrc(a.value))
        continue;
      if (
        ![
          "alt",
          "class",
          "colspan",
          "rowspan",
          "scope",
          "id",
          "title",
        ].includes(a.name)
      )
        el.removeAttribute(a.name);
    }
    if (el.tagName === "IMG") el.referrerPolicy = "no-referrer";
  }
  return t.innerHTML;
}
function cover() {
  if (doc.cover) $("photo").src = imageSrc(doc.cover);
  else $("photo").removeAttribute("src");
  $("photo").alt = doc.alt;
  $("change").textContent = doc.cover ? "Change cover" : "＋ Add cover image";
}
function resize() {
  if (mode !== "writer") return;
  $("title").style.height = "auto";
  $("title").style.height = $("title").scrollHeight + 4 + "px";
}

function count() {
  let n = (body.innerText.trim().match(/\S+/g) || []).length;
  $("count").textContent =
    n + " words · " + Math.max(1, Math.ceil(n / 220)) + " min";
}
function reviewLabel() {
  $("review").querySelector("span").textContent = admin()
    ? doc.status === "Approved"
      ? "Approved ✓"
      : "Approve"
    : doc.status === "Review"
    ? "In review"
    : "Send for review";
  $("review").title = $("review").textContent.trim();
  $("review").setAttribute("aria-label", $("review").title);
}
function openDoc(d, fresh = false) {
  doc = { ...d };
  generation++;
  dirty = false;
  flip(() => {
    show("writer");
    fields.forEach((f) => ($(f).value = doc[f]));
    body.innerHTML = safeBody(doc.body);
    cover();
    resize();
    count();
    reviewLabel();
    if (fresh) {
      $("title").focus();
      $("state").textContent = "New draft";
    } else if (!doc.status) $("state").textContent = "Archive copy";
  });
}
function changed() {
  dirty = true;
  generation++;
  doc.status = "Draft";
  reviewLabel();
  $("state").textContent = "Saving…";
  clearTimeout(wait);
  wait = setTimeout(flush, 550);
}
$("sheet").oninput = (e) => {
  if (e.target === $("title")) resize();
  count();
  changed();
};
function flush() {
  clearTimeout(wait);
  if (!dirty) return chain;
  const version = generation;
  const run = async () => {
    if (!dirty || generation !== version) return true;
    fields.forEach((f) => (doc[f] = $(f).value.trim()));
    doc.body = safeBody(body.innerHTML);
    doc.updated = Date.now();
    const copy = { ...doc };
    try {
      await store("put", copy);
      docs = docs.filter((d) => d.id !== copy.id).concat(copy);
      if (generation === version) {
        dirty = false;
        $("state").textContent = "Saved locally";
      }
      return true;
    } catch (err) {
      $("state").textContent = "Save failed";
      say(err.message);
      return false;
    }
  };
  chain = chain.then(run, run);
  return chain;
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && dirty) flush();
});
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
};
$("home").onclick = $("back").onclick = async () => {
  if (!me || !(await flush())) return;
  tab = "All";
  $("search").value = "";
  flip(() => {
    show("library");
    list();
  });
};

const articleText = (node) =>
  Array.from(node.childNodes, (child) => child.textContent).join(" ");
const snippet = (text) => {
  const plain = text.replace(/\s+/g, " ").trim();
  return plain.length <= 160
    ? plain
    : plain.slice(0, 159).replace(/\s+\S*$/, "") + "…";
};
const publicImage = (src) => {
  if (!imageSrc(src || "")) return "";
  if (/^https:\/\//i.test(src)) {
    try {
      return url(src);
    } catch {
      return "";
    }
  }
  return src.startsWith("assets") && location.protocol === "https:"
    ? new URL(src, location.href).href
    : "";
};
const metadata = (d, text, canonical) => {
  const title = d.seoTitle || d.title || "Untitled article";
  const description = d.summary || snippet(text);
  return {
    title,
    description,
    canonical,
    socialTitle: d.socialTitle || title,
    socialText: d.socialText || description,
    image: publicImage(d.socialImage || d.cover),
  };
};
const localImage = (src) => !!src?.startsWith("data:image/jpeg;base64,");
const settings = ["seoTitle", "summary", "socialTitle", "socialText", "alt"];
$("details").onclick = () => {
  const original = archive.find((a) => a.id === doc.id);
  const canonical = "https://allcalls.io/articles/" + slug() + "/";
  const text = articleText(body);
  const input = (id, label, limit, rows = 0) => {
    const attrs = 'id="' + id + '" maxlength="' + limit + '"';
    return (
      "<label>" +
      label +
      (rows
        ? "<textarea " +
          attrs +
          ' rows="' +
          rows +
          '">' +
          esc(doc[id]) +
          "</textarea>"
        : "<input " + attrs + ' value="' + esc(doc[id]) + '">') +
      "</label>"
    );
  };
  let upload = localImage(doc.socialImage) ? doc.socialImage : "";
  const values = () => ({
    ...Object.fromEntries(settings.map((k) => [k, $(k).value.trim()])),
    socialImage: upload || $("socialImage").value.trim(),
  });
  dialog(
    "Search & Social",
    `
 <div class="presentation">
 <div>
 ${input("seoTitle", "Search title", 180)}
 ${input("summary", "Description", 600, 3)}
 <details><summary>Customize social card</summary>
 ${input("socialTitle", "Social title", 180)}
 ${input("socialText", "Social description", 600, 3)}
 <div class="imageActions" role="group" aria-label="Social image">
   <strong>Social image</strong>
   <button type="button" id="uploadImage">Upload</button>
   <button type="button" id="linkImage" aria-controls="socialImage">Link</button>
   <input hidden type="file" id="socialFile" accept="image/jpeg,image/png,image/webp">
 </div>
 <input id="socialImage" aria-label="Social image URL" inputmode="url" maxlength="2048" placeholder="https://" value="${esc(
   upload ? "" : doc.socialImage
 )}" hidden>
 <div class="imageStatus"><span id="imageSource" role="status"></span>
 <button type="button" id="useCover">Use cover</button></div>
 </details>
 ${input("alt", "Cover description", 500)}
 <p>Clear a search or social field to restore its default.</p>
 ${
   doc.status
     ? '<button type="button" id="discard">' +
       (original ? "Restore original" : "Discard draft") +
       "</button>"
     : ""
 }
 </div>
 <aside>
 <small>Search preview</small>
 <div class="result"><span>${esc(
   canonical
 )}</span><strong id="searchName"></strong><div id="searchText"></div></div>
 <small>Social preview · Open Graph &amp; X</small>
 <div class="social"><img id="socialCover" alt="" referrerpolicy="no-referrer"><div><span>allcalls.io</span><strong id="cardTitle"></strong><div id="cardText"></div></div></div>
 <p id="imageHint"></p>
 </aside></div>`,
    "Done",
    () => {
      const next = values();
      if (next.socialImage && !upload) {
        try {
          next.socialImage = url(next.socialImage);
          if (!publicImage(next.socialImage)) throw Error();
        } catch {
          $("socialImage").closest("details").open = true;
          $("socialImage").hidden = false;
          $("socialImage").focus();
          throw Error("Enter a public HTTPS image URL or leave it blank.");
        }
      }
      if (Object.keys(next).some((k) => next[k] !== (doc[k] || ""))) {
        doc = { ...doc, ...next };
        cover();
        changed();
      }
    }
  );
  const update = () => {
    const d = { ...doc, ...values(), title: $("title").value.trim() };
    const m = metadata(d, text, canonical);
    $("seoTitle").placeholder = d.title || "Article headline";
    $("summary").placeholder = snippet(text) || "First lines of the article";
    $("socialTitle").placeholder = m.title;
    $("socialText").placeholder = m.description;
    $("imageSource").textContent = upload
      ? "Local preview only"
      : d.socialImage
      ? "Linked image"
      : "Using article cover";
    $("useCover").hidden = !d.socialImage;
    $("linkImage").setAttribute("aria-expanded", !$("socialImage").hidden);
    $("searchName").textContent = m.title + " | AllCalls";
    $("searchText").textContent = m.description;
    $("cardTitle").textContent = m.socialTitle;
    $("cardText").textContent = m.socialText;
    const img = $("socialCover"),
      src = upload || m.image || imageSrc(d.cover || "");
    $("imageHint").textContent = upload
      ? "For sharing, link to a public image. Uploads stay in this browser."
      : m.image
      ? ""
      : "Add a public HTTPS image for social sharing. Local images only appear in the preview.";
    if (img.getAttribute("src") !== src) {
      img.hidden = !src;
      img.onerror = () => {
        img.hidden = true;
        $("imageHint").textContent = "Image unavailable. Check the address.";
      };
      if (src) img.src = src;
      else img.removeAttribute("src");
    }
  };
  const panel = $("fields").querySelector(".presentation");
  const link = $("socialImage"),
    file = $("socialFile");
  link.hidden = !link.value;
  $("linkImage").onclick = () => {
    link.hidden = !link.hidden;
    if (!link.hidden) link.focus();
    update();
  };
  $("useCover").onclick = () => {
    upload = link.value = $("error").textContent = "";
    link.hidden = true;
    update();
  };
  $("uploadImage").onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    const controls = [
      $("submit"),
      link,
      $("linkImage"),
      $("useCover"),
      $("uploadImage"),
    ];
    controls.forEach((el) => (el.disabled = true));
    $("error").textContent = "";
    try {
      const result = await convert(selected);
      if (!panel.isConnected) return;
      upload = result;
      link.value = "";
      link.hidden = true;
      update();
    } catch (error) {
      if (panel.isConnected) $("error").textContent = error.message;
    } finally {
      file.value = "";
      if (panel.isConnected) controls.forEach((el) => (el.disabled = false));
    }
  };
  panel.oninput = ({ target, inputType }) => {
    if (target === file) return;
    if (target === link) {
      if (link.value.trim()) upload = "";
      $("error").textContent = "";
      if (inputType === "insertFromPaste" || !link.value) update();
      return;
    }
    update();
  };
  link.onchange = update;
  update();
  if ($("discard"))
    $("discard").onclick = () => {
      dialog(
        original ? "Restore original?" : "Discard this draft?",
        "<p>This removes your local changes from this browser. This cannot be undone.</p>",
        original ? "Restore original" : "Discard",
        async () => {
          if (!(await flush()))
            throw Error("Could not save the current draft.");
          await store("delete", doc.id);
          docs = docs.filter((d) => d.id !== doc.id);
          tab = "All";
          $("search").value = "";
          show("library");
          list();
        }
      );
    };
};
function slug() {
  return archive.some((a) => a.id === doc.id)
    ? doc.id
    : $("title")
        .value.toLowerCase()
        .normalize("NFD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 95) || "article";
}
$("review").onclick = async () => {
  if (!(await flush())) return;
  if (
    !$("title").value.trim() ||
    !body.innerText.trim() ||
    !doc.category ||
    !doc.date ||
    !doc.author
  )
    return say("Add a title, category, author, date and article text.");
  if (!doc.cover || !doc.alt)
    return say("Add a cover and describe it in Search & Social.");
  const approved = admin();
  dialog(
    approved ? "Approve this article?" : "Ready for review?",
    "<p>" +
      esc(doc.title) +
      "</p><p>" +
      (approved
        ? "This marks the draft as approved for static export. Nothing is published."
        : "Switch to admin on this device to review the draft.") +
      "</p>",
    approved ? "Approve and preview" : "Submit for review",
    async () => {
      doc.status = approved ? "Approved" : "Review";
      dirty = true;
      generation++;
      if (!(await flush())) throw Error("Could not save");
      reviewLabel();
      if (approved) preview();
      else say("In review on this device");
    }
  );
};
let selection;
function remember() {
  const s = getSelection();
  if (s.rangeCount && body.contains(s.anchorNode) && body.contains(s.focusNode))
    selection = s.getRangeAt(0).cloneRange();
  else {
    selection = document.createRange();
    selection.selectNodeContents(body);
    selection.collapse(false);
  }
}
function format(cmd, value) {
  body.focus();
  const s = getSelection();
  s.removeAllRanges();
  s.addRange(selection);
  document.execCommand(cmd, false, value);
  count();
  changed();
}
$("tools").onmousedown = (e) => e.preventDefault();
$("tools").onclick = (e) => {
  let b = e.target.closest("[data-cmd]");
  if (b) {
    remember();
    format(b.dataset.cmd, b.dataset.value);
  }
};
body.onpaste = (e) => {
  e.preventDefault();
  document.execCommand(
    "insertText",
    false,
    e.clipboardData.getData("text/plain")
  );
};
body.ondrop = (e) => e.preventDefault();
function url(s) {
  const u = new URL(s);
  if (u.protocol !== "https:" || u.username || u.password)
    throw Error("Use an HTTPS address without account details.");
  return u.href;
}
$("link").onclick = () => {
  remember();
  const a = selection.startContainer.parentElement?.closest("a");
  if (a && body.contains(a)) selection.selectNodeContents(a);
  dialog(
    "Add a link",
    '<label>Link text<input required id="label" value="' +
      esc(selection.toString()) +
      '"></label><label>Destination<input type="url" required id="href" placeholder="https://" value="' +
      esc(a?.getAttribute("href")) +
      '"></label>',
    "Apply link",
    () => {
      const href = url($("href").value);
      $("modal").close();
      format(
        "insertHTML",
        '<a href="' + esc(href) + '">' + esc($("label").value) + "</a>"
      );
    }
  );
};
async function convert(f) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
    f.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPEG, PNG or WebP up to 5 MB.");
  const im = await createImageBitmap(f);
  if (im.width * im.height > 24000000) {
    im.close();
    throw Error("Choose an image under 24 megapixels.");
  }
  const c = document.createElement("canvas"),
    scale = Math.min(1, 1600 / Math.max(im.width, im.height));
  c.width = Math.max(1, Math.round(im.width * scale));
  c.height = Math.max(1, Math.round(im.height * scale));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(im, 0, 0, c.width, c.height);
  im.close();
  return c.toDataURL("image/jpeg", 0.86);
}
function addImage(hero, target) {
  if (!hero) remember();
  const old = hero ? doc.cover : target?.getAttribute("src") || "";
  dialog(
    hero ? "Cover image" : "Article image",
    '<label>Choose a file<input type="file" id="file" accept="image/jpeg,image/png,image/webp"></label><p>JPEG, PNG or WebP up to 5 MB. Images are resized to 1600 px and saved as JPEG.</p><label>Or paste an HTTPS image link<input id="url" type="url" placeholder="https://" value="' +
      esc(old.startsWith("https:") ? old : "") +
      '"></label><label>Describe the image<input id="desc" required value="' +
      esc(hero ? doc.alt : target?.alt) +
      '"></label>' +
      (old ? '<button type="button" id="remove">Remove image</button>' : ""),
    "Use image",
    async () => {
      const file = $("file").files[0],
        alt = $("desc").value.trim(),
        src = file
          ? await convert(file)
          : $("url").value
          ? url($("url").value)
          : old;
      if (!src || !imageSrc(src) || !alt)
        throw Error("Choose a file or URL and add a description.");
      if (src !== old) {
        const test = new Image();
        test.referrerPolicy = "no-referrer";
        test.src = src;
        try {
          await test.decode();
        } catch {
          throw Error(
            "Image could not load. Try a direct image URL or choose a file."
          );
        }
      }
      $("modal").close();
      if (hero) {
        doc.cover = src;
        doc.alt = alt;
        cover();
        changed();
      } else if (target) {
        target.src = src;
        target.alt = alt;
        changed();
      } else
        format(
          "insertHTML",
          '<img src="' +
            esc(src) +
            '" referrerpolicy="no-referrer" alt="' +
            esc(alt) +
            '"><p><br></p>'
        );
    }
  );
  if (old)
    $("remove").onclick = () => {
      if (hero) {
        doc.cover = "";
        doc.alt = "";
        cover();
      } else target.remove();
      changed();
      $("modal").close();
    };
}
$("cover").onclick = () => addImage(true);
$("image").onclick = () => addImage(false);
body.onclick = (e) => {
  if (e.target.tagName === "IMG") addImage(false, e.target);
  if (e.target.closest("a")) e.preventDefault();
};

function articleHead(d, m) {
  const tags = {
    "og:type": "article",
    "og:site_name": "AllCalls",
    "og:url": m.canonical,
    "og:title": m.socialTitle,
    "og:description": m.socialText,
    "og:image": m.image,
    "article:published_time": d.date,
    "article:section": d.category,
    "twitter:card": m.image ? "summary_large_image" : "summary",
    "twitter:title": m.socialTitle,
    "twitter:description": m.socialText,
    "twitter:image": m.image,
    ...(!d.socialImage && m.image
      ? { "og:image:alt": d.alt, "twitter:image:alt": d.alt }
      : {}),
  };
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: d.title,
    description: m.description,
    mainEntityOfPage: m.canonical,
    datePublished: d.date || undefined,
    author: d.author ? { "@type": "Person", name: d.author } : undefined,
    publisher: { "@type": "Organization", name: "AllCalls" },
    image: m.image || undefined,
  };
  return `<title>${esc(m.title)} | AllCalls</title>
 <meta name="description" content="${esc(m.description)}">
 <link rel="canonical" href="${esc(m.canonical)}">
 ${Object.entries(tags)
   .filter(([, v]) => v)
   .map(
     ([key, v]) =>
       `<meta ${
         key.startsWith("twitter:") ? "name" : "property"
       }="${key}" content="${esc(v)}">`
   )
   .join("\n")}
 <script type="application/ld+json">${JSON.stringify(schema).replaceAll(
   "<",
   "\\u003c"
 )}</script>`;
}
const pressStyles = `
.post-image img {display:block;aspect-ratio:5/3}
@media(min-width:850px){.post-heading h1{font-weight:400}}
@media(max-width:849px){
 .post-main:has(.post-image){padding-top:0;width:100%;max-width:none}
 .post-main:has(.post-image)>:not(.post-image){width:calc(100% - 2 * var(--gutter));margin-inline:auto}
 .post-heading:has(+ .post-main .post-image){border-bottom:0}
 .post-image img{border-radius:0}
 .post-image{margin-bottom:clamp(1.6rem,5vw,2.75rem)}
}`;
const editorial = `
.post-heading{background:#081e40;border:0;padding:clamp(2rem,5vw,5rem) 0}
.post-heading .eyebrow{color:#8eccff;letter-spacing:.16em;margin-top:2.5rem}
.post-heading h1{color:white;font-size:clamp(2.35rem,4.3vw,4.6rem);line-height:1.03;font-style:italic}
.post-meta{color:#dcE9ff;border-top:1px solid #ffffff44;margin-top:2rem;padding-top:1rem}
.post-meta time{color:inherit}
.post-heading .browse-button{background:transparent;color:white;padding:0;border:0}
.post-content{max-width:40rem;font:400 clamp(1.16rem,2vw,1.34rem)/1.7 var(--serif)}
.post-content>p:first-child:first-letter{float:left;font:500 3.6em/.85 var(--serif);padding:.09em .09em 0 0;color:#0157d8}
.post-content h2{border-top:1px solid var(--line);padding-top:1em}
@media(min-width:850px){
 article:has(.post-image){display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .post-heading{display:grid;align-items:center;padding-inline:4vw}
 .post-main:has(.post-image){display:contents}
 .post-image{position:relative;margin:0;min-height:30vw}
 .post-image img{position:absolute;inset:0;height:100%;border-radius:0}
 .post-content,.post-end{grid-column:1/-1;width:min(90%,40rem);margin:3rem auto}
}`;
const layoutStyle = (d) =>
  `<style id="article-layout">${
    d.layout === "editorial" ? editorial : ""
  }</style>`;
function render() {
  const d = doc,
    name = esc(d.title || "Untitled article");
  const m = metadata(
    d,
    articleText(body),
    "https://allcalls.io/articles/" + slug() + "/"
  );
  return (
    '<!doctype html><html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">' +
    articleHead(d, m) +
    "<style>" +
    paper +
    pressStyles +
    ".post-end{border-top:0}.post-end .browse-button{grid-column:1/-1;justify-self:center;max-width:100%}" +
    ".post-content img{height:auto} h1{overflow-wrap:anywhere}</style>" +
    layoutStyle(d) +
    "</head><body>" +
    '<header class="site-header"><div class="shell header-row"><a class="brand" href="https://allcalls.io/articles/"><img src="assets-allcalls.png" alt="AllCalls" width="480" height="100"><span>Press</span></a><nav class="site-nav"><a class="platform-link" href="https://allcalls.io/">AllCalls.io</a></nav></div></header>' +
    '<main><article><header class="post-heading"><div class="shell reading-width"><a class="browse-button browse-button-small" href="https://allcalls.io/articles/#articles">← Browse all articles</a><p class="eyebrow">' +
    esc(d.category) +
    "</p><h1>" +
    name +
    '</h1><p class="post-meta"><span>By ' +
    esc(d.author) +
    '</span><time datetime="' +
    esc(d.date) +
    '">' +
    dateText(d.date) +
    "</time></p></div></header>" +
    '<div class="shell reading-width post-main">' +
    (d.cover
      ? '<figure class="post-image"><img alt="' +
        esc(d.alt) +
        '" src="' +
        esc(imageSrc(d.cover)) +
        '"></figure>'
      : "") +
    '<div class="post-content">' +
    safeBody(d.body) +
    '</div><nav class="post-end"><a class="browse-button" href="https://allcalls.io/articles/">Browse all articles</a></nav></div></article></main>' +
    '<footer class="site-footer"><div class="shell footer-branding"><div><img src="assets-v3-footer-logo.png" width="480" height="404" alt="AllCalls"><p>Insurance Acquisition Infrastructure<br><strong>Made Easy.</strong></p></div><nav class="footer-social"><a href="https://www.linkedin.com/company/allcalls-io">LinkedIn</a><a href="https://www.instagram.com/allcalls.io/">Instagram</a><a href="https://www.facebook.com/people/AllCallsio/61564572215682/">Facebook</a></nav></div><div class="shell footer-bottom">© 2026 AllCalls. All rights reserved.</div></footer></body></html>'
  );
}

const readImage = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
async function standalone() {
  const html = render();
  const names = [
    ...new Set(
      Array.from(
        html.matchAll(/<img\b[^>]*?\bsrc="(assets-[\w./-]+)"/g),
        (m) => m[1]
      )
    ),
  ];
  const pairs = await Promise.all(
    names.map(async (name) => {
      if (!imageSrc(name)) throw Error("Invalid asset path");
      if (typeof offlineImages !== "undefined")
        return [name, offlineImages[name]];
      const res = await fetch(new URL(name, location.href), {
        mode: "same-origin",
      });
      if (!res.ok || !res.headers.get("Content-Type")?.startsWith("image/"))
        throw Error("Could not load " + name);
      return [name, await readImage(await res.blob())];
    })
  );
  return pairs.reduce(
    (out, [name, data]) =>
      out.replaceAll('src="' + name + '"', 'src="' + data + '"'),
    html
  );
}
let proof;
const page = $("page");
// Only Studio routes these links back to its library. Exports retain public URLs.
page.onload = () => {
  const frame = page.contentDocument;
  if (!frame) return;
  frame.addEventListener("pointerdown", closeProfile);
  for (const link of frame.querySelectorAll(
    ".post-heading .browse-button, .post-end .browse-button, .site-header .brand"
  )) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      $("home").click();
    });
  }
};
async function preview() {
  if (mode !== "writer" || !(await flush())) return;
  const revision = generation;
  try {
    const result = await standalone();
    if (revision !== generation || mode !== "writer") return;
    proof = result;
  } catch (err) {
    say(err.message);
    return;
  }
  position = scrollY;
  page.srcdoc = proof;
  await flip(() => {
    show("reader");
    $("export").disabled = false;
  });
}
const layoutOf = (article) => article.layout || "standard";
function syncLayout() {
  for (const button of $("layout").children)
    button.setAttribute("aria-pressed", button.value === layoutOf(doc));
}
$("layout").onclick = async ({ target }) => {
  const layout = target.closest("button")?.value;
  if (mode !== "reader" || !layout || layout === layoutOf(doc)) return;
  const style = page.contentDocument?.getElementById("article-layout");
  if (!style) return say("Reopen Preview from Write to switch templates.");
  const previous = doc;
  doc = { ...doc, layout };
  proof = proof.replace(layoutStyle(previous), layoutStyle(doc));
  changed();

  syncLayout();
  await flip(() => {
    style.textContent = layout === "editorial" ? editorial : "";
  });
};
$("preview").onclick = preview;
$("edit").onclick = () => {
  if (mode === "reader")
    flip(() => {
      show("writer");
      resize();
      scrollTo(0, position);
    });
};
$("devices").onclick = ({ target }) => {
  const device = target.closest("button")?.value;
  if (!device) return;
  page.dataset.device = device;
  for (const button of $("devices").children)
    button.setAttribute("aria-pressed", button.value === device);
};
$("export").onclick = () => {
  if (!admin()) return;
  let html = proof;
  if (doc.status !== "Approved")
    html = html.replace(
      "<head>",
      '<head><meta name="robots" content="noindex">'
    );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.download = slug() + (doc.status === "Approved" ? "" : "-proof") + ".html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
document.onkeydown = (e) => {
  if (!me || $("modal").open || !$("profile").hidden) return;
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && mode !== "library") {
    e.preventDefault();
    mode === "writer" ? preview() : $("edit").click();
  }
  if ((e.metaKey || e.ctrlKey) && e.key === "s" && mode === "writer") {
    e.preventDefault();
    flush().then((ok) => ok && say("Draft saved"));
  }
};
(async () => {
  db = await new Promise((ok, no) => {
    const r = indexedDB.open("AllCallsBlogAdminDemoV1", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("drafts", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  if (sessionStorage.getItem("studio.signedOut")) return signOut();
  me = { role: "admin" };
  await start();
})().catch((e) => say(e.message));
