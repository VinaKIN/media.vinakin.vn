// Runs before the CRM on the trial address only. Keeps this browser's trial
// data equal to the shared copy on the computer.
(function (start) {
  "use strict";
  var own = Storage.prototype,
    get = own.getItem,
    put = own.setItem,
    drop = own.removeItem,
    shared =
      /^vk\.(crm\.(demo\.(sales|customers)|filters|layout)\.v1|group\.demo\.v1|chat\.(agenda\.v1|hub\.v1\..+))$/,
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
      changed++;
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
      say("Máy khác vừa sửa trước. Đã tải bản mới nhất, bạn làm lại giúp nhé.");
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
  var first = get.call(localStorage, joinedKey) !== start.id;
  Object.keys(localStorage).forEach(function (key) {
    if (!shared.test(key)) return;
    var mine = get.call(localStorage, key);
    if (!Object.hasOwn(start.values, key)) {
      try {
        send(key, null, mine);
      } catch {}
    } else if (first && mine !== start.values[key])
      try {
        put.call(localStorage, "vk.trial.before." + key, mine);
      } catch {}
  });
  apply(start.values);
  put.call(localStorage, joinedKey, start.id);

  setInterval(function () {
    if (!document.hidden) check();
  }, 1500);
  ["visibilitychange", "pageshow", "online", "focus"].forEach(function (name) {
    addEventListener(name, function () {
      if (!document.hidden) check();
    });
  });
})(/*start*/);
