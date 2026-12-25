// Runs before the CRM on the trial address only. Keeps this browser's trial
// data equal to the shared copy on the computer.
(function (start) {
  "use strict";
  // Tells the chat that photos and files can be kept on the computer.
  window.vkTrial = true;
  var own = Storage.prototype,
    get = own.getItem,
    put = own.setItem,
    drop = own.removeItem,
    shared =
      /^vk\.(crm\.(demo\.(sales|customers)|filters|layout)\.v1|group\.demo\.v1|chat\.(agenda\.v1|rooms\.v1|hub\.v1\..+|prefs\.v1\..+))$/,
    // Messages come and go all the time: no notice for them.
    silent = /^vk\.chat\.(rooms|prefs)\./,
    joinedKey = "vk.trial.joined",
    rev = start.rev,
    down = false,
    busy = false,
    bar,
    timer;

  // http on the local network has no secure context, so these two are missing.
  if (!crypto.randomUUID)
    crypto.randomUUID = function () {
      var b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 15) | 64;
      b[8] = (b[8] & 63) | 128;
      var h = Array.from(b, function (x) {
        return x.toString(16).padStart(2, "0");
      }).join("");
      return [
        h.slice(0, 8),
        h.slice(8, 12),
        h.slice(12, 16),
        h.slice(16, 20),
        h.slice(20),
      ].join("-");
    };
  if (!navigator.clipboard)
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: function (text) {
          var open = document.querySelectorAll("dialog[open]"),
            box = document.createElement("textarea"),
            back = document.activeElement;
          box.value = text;
          box.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
          (open[open.length - 1] || document.body).append(box);
          box.select();
          var done = document.execCommand("copy");
          box.remove();
          if (back && back.focus) back.focus();
          return done ? Promise.resolve() : Promise.reject(Error("copy"));
        },
      },
    });

  function say(text, stay) {
    if (!document.body) return;
    if (!bar) {
      bar = document.createElement("div");
      bar.setAttribute("popover", "manual");
      bar.setAttribute("role", "status");
      bar.style.cssText =
        "position:fixed;inset:auto 12px 12px;margin:0 auto;width:fit-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:10px 14px;border:1px solid #d9b26a;border-radius:10px;background:#10243f;color:#fff;font:14px/1.45 Arimo,Arial,sans-serif";
      document.body.append(bar);
    }
    clearTimeout(timer);
    bar.textContent = text;
    // Shown again each time, so it lies above a popup that is open.
    if (bar.hidePopover) {
      if (bar.matches(":popover-open")) bar.hidePopover();
      bar.showPopover();
    }
    if (!stay) timer = setTimeout(hide, 4000);
  }
  function hide() {
    if (bar && bar.hidePopover && bar.matches(":popover-open"))
      bar.hidePopover();
  }
  function local(key, value) {
    if (value === null) drop.call(localStorage, key);
    else put.call(localStorage, key, value);
  }
  function apply(values) {
    var changed = 0;
    Object.keys(values).forEach(function (key) {
      if (get.call(localStorage, key) === values[key]) return;
      local(key, values[key]);
      if (!silent.test(key)) changed++;
      dispatchEvent(new StorageEvent("storage", { key: key }));
    });
    return changed;
  }

  // The computer accepts the write first. If it cannot, the CRM is told that
  // saving failed and keeps the old data.
  function send(key, base, value) {
    if (down) {
      say("Mất kết nối với máy tính. Chưa lưu được, dữ liệu cũ vẫn giữ.", true);
      throw Error("offline");
    }
    var r = new XMLHttpRequest();
    try {
      r.open("POST", "/__sync/write", false);
      r.setRequestHeader("content-type", "application/json");
      r.send(JSON.stringify({ key: key, base: base, value: value }));
    } catch (e) {
      down = true;
      say("Mất kết nối với máy tính. Chưa lưu được, dữ liệu cũ vẫn giữ.", true);
      throw e;
    }
    if (r.status === 200) return;
    if (r.status === 409) {
      var now = {};
      now[key] = JSON.parse(r.responseText).value;
      apply(now);
      if (!silent.test(key))
        say(
          "Máy khác vừa sửa trước. Đã tải bản mới nhất, bạn làm lại giúp nhé.",
        );
    } else say("Máy tính không nhận thay đổi này. Dữ liệu cũ vẫn giữ.");
    throw Error("refused");
  }
  function change(key, value) {
    var base = get.call(localStorage, key);
    if (base === value) return;
    send(key, base, value);
    local(key, value);
  }
  own.setItem = function (key, value) {
    if (this === localStorage && shared.test(key))
      change(String(key), String(value));
    else put.call(this, key, value);
  };
  own.removeItem = function (key) {
    if (this === localStorage && shared.test(key)) change(String(key), null);
    else drop.call(this, key);
  };

  function check() {
    if (busy) return;
    busy = true;
    var stop = new AbortController(),
      late = setTimeout(function () {
        stop.abort();
      }, 4000);
    fetch("/__sync/state?since=" + rev + "&id=" + start.id, {
      cache: "no-store",
      signal: stop.signal,
    })
      .then(function (r) {
        if (!r.ok) throw Error("state");
        return r.json();
      })
      .then(function (s) {
        if (s.id !== start.id) return location.reload();
        rev = s.rev;
        var changed = apply(s.values);
        if (down) {
          down = false;
          say("Đã kết nối lại. Dữ liệu là bản mới nhất.");
        } else if (changed) say("Vừa cập nhật từ máy khác.");
      })
      .catch(function () {
        if (!down)
          say("Mất kết nối với máy tính. Tạm thời chưa lưu được.", true);
        down = true;
      })
      .finally(function () {
        clearTimeout(late);
        busy = false;
      });
  }

  // First visit: what this device had is kept aside before the shared copy
  // replaces it, or becomes the shared copy when there is none yet.
  var joined = get.call(localStorage, joinedKey),
    first = joined !== start.id;
  Object.keys(localStorage).forEach(function (key) {
    if (!shared.test(key)) return;
    var mine = get.call(localStorage, key);
    if (!Object.hasOwn(start.values, key)) {
      try {
        // A copy of an earlier trial must not come back after a fresh start.
        if (first && joined) {
          put.call(localStorage, "vk.trial.before." + key, mine);
          drop.call(localStorage, key);
        } else send(key, null, mine);
      } catch {}
    } else if (first && mine !== start.values[key])
      try {
        put.call(localStorage, "vk.trial.before." + key, mine);
      } catch {}
  });
  apply(start.values);
  put.call(localStorage, joinedKey, start.id);

  // The notice stands above the page in normal flow, so it covers nothing.
  function el(name, text, css) {
    var x = document.createElement(name);
    if (text) x.textContent = text;
    if (css) x.style.cssText = css;
    return x;
  }
  var font = "font:14px/1.45 Arimo,Arial,sans-serif;",
    button =
      font +
      "min-height:40px;padding:0 14px;border:1px solid #d9b26a;border-radius:8px;background:#10243f;color:#fff;cursor:pointer;",
    field =
      font +
      "font-size:16px;display:block;width:100%;box-sizing:border-box;margin:4px 0 12px;padding:8px 10px;border:1px solid #56719a;border-radius:8px;background:#0b1a30;color:#fff;";
  function strip() {
    var top = el(
        "div",
        "",
        font +
          "box-sizing:border-box;min-height:48px;padding:4px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;background:#f3d9a4;color:#1d1403;",
      ),
      open = el("button", "Gửi góp ý", button);
    top.id = "vk-trial-strip";
    top.setAttribute("role", "note");
    open.type = "button";
    open.onclick = opinion;
    top.append(el("b", "Bản dùng thử, không nhập dữ liệu thật"), open);
    document.documentElement.insertBefore(top, document.body);
    var css = el(
      "style",
      ".vc-app:not([data-keyboard]){height:calc(100dvh - var(--vk-strip,0px))!important}" +
        "@media print{#vk-trial-strip{display:none!important}}",
    );
    document.head.append(css);
    // Chat fills the whole screen, so it gives up the height of the notice.
    var fit = function () {
      document.documentElement.style.setProperty(
        "--vk-strip",
        top.offsetHeight + "px",
      );
    };
    fit();
    addEventListener("resize", fit);
  }
  function opinion() {
    var box = el(
        "dialog",
        "",
        font +
          "width:min(460px,calc(100vw - 24px));box-sizing:border-box;margin:auto;padding:18px;border:1px solid #d9b26a;border-radius:12px;background:#10243f;color:#fff;",
      ),
      form = el("form"),
      title = el("h2", "Gửi góp ý", "margin:0 0 12px;font-size:18px;"),
      what = el("textarea", "", field + "min-height:120px;resize:vertical;"),
      who = el("input", "", field),
      note = el("p", "", "margin:0 0 12px;min-height:20px;"),
      row = el("div", "", "display:flex;justify-content:flex-end;gap:8px;"),
      close = el("button", "Đóng", button),
      go = el(
        "button",
        "Gửi",
        button + "background:#d9b26a;color:#1d1403;font-weight:700;",
      ),
      one = el("label", "Bạn thấy chỗ nào chưa ổn? *"),
      two = el("label", "Tên bạn (không bắt buộc)");
    box.setAttribute("aria-label", "Gửi góp ý");
    what.required = true;
    what.maxLength = 2000;
    who.maxLength = 80;
    note.setAttribute("role", "status");
    note.textContent = "Góp ý kèm tên màn hình đang mở và vai trò đang chọn.";
    close.type = "button";
    close.onclick = function () {
      box.close();
    };
    box.onclose = function () {
      box.remove();
    };
    one.append(what);
    two.append(who);
    row.append(close, go);
    form.append(title, one, two, note, row);
    form.onsubmit = function (e) {
      e.preventDefault();
      if (!what.value.trim()) return what.focus();
      go.disabled = true;
      var role = "";
      try {
        role = JSON.parse(sessionStorage.getItem("vk.group.position")) || "";
      } catch {
        role = sessionStorage.getItem("vk.group.position") || "";
      }
      fetch("/__sync/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: what.value,
          by: who.value,
          role: String(role).slice(0, 20),
          page: (location.pathname + location.search).slice(0, 300),
        }),
      })
        .then(function (r) {
          if (!r.ok) throw Error(r.status);
          box.close();
          say("Đã gửi góp ý. Cảm ơn bạn.");
        })
        .catch(function (x) {
          go.disabled = false;
          note.textContent =
            x.message === "429"
              ? "Đang có nhiều góp ý. Bạn chờ một phút rồi gửi lại."
              : "Chưa gửi được. Nội dung vẫn còn, bạn thử lại nhé.";
        });
    };
    box.append(form);
    document.body.append(box);
    box.showModal();
    what.focus();
  }
  // After the page has finished starting up, so React finds what it expects.
  if (document.readyState === "complete") strip();
  else addEventListener("load", strip);

  setInterval(function () {
    if (!document.hidden) check();
  }, 1500);
  ["visibilitychange", "pageshow", "online", "focus"].forEach(function (name) {
    addEventListener(name, function () {
      if (!document.hidden) check();
    });
  });
})(/*start*/);
