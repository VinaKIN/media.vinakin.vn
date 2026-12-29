export const studioCss = `
#vk-picker[data-layout] .vk-app-group:not([hidden]){display:flex;flex-direction:column}
#vk-picker[data-layout] [hidden]{display:none!important}
#vk-picker .vk-manage-page:not([hidden]),button.vks-launch{display:flex;align-items:center;justify-content:center;gap:7px;padding:8px 13px;border-radius:9px;background:#eaf2ff;color:#144e9e;border:1px solid #bed6ff;font:600 14px/1.4 system-ui;cursor:pointer}
#vk-picker .vk-manage-page{width:100%;margin:8px 0}
#vk-picker .vk-custom-tables:not([hidden]){display:grid;gap:5px;margin-block:8px;max-height:156px;overflow:auto}
#vk-picker .vk-custom-tables a{padding:9px 12px;border-radius:8px;text-decoration:none;color:inherit;background:color-mix(in srgb,currentColor 6%,transparent);overflow-wrap:anywhere}
#vk-picker .vk-custom-tables a:hover{background:color-mix(in srgb,currentColor 12%,transparent)}
button.vks-launch{position:fixed;bottom:74px;right:16px;z-index:50;box-shadow:0 3px 14px #1f355029}
:root .vn-head .vn-mark b[data-vk-brand]{max-width:9em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
:root dialog.vks-dialog[open]{--fg:#192f4a;--muted:#526880;--stroke:#d4dfed;--surface:white;--area:#f1f6fb;--accent:#185abc;--soft:#e7f0ff;color-scheme:light;
  position:fixed;inset:0;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;box-sizing:border-box;overflow:hidden;margin:auto;padding:0;background:var(--surface);color:var(--fg);width:min(790px,96vw);max-width:none;height:min(780px,94dvh);max-height:none;border:1px solid var(--stroke);border-radius:18px;box-shadow:0 24px 70px #07142659;font:14px/1.45 system-ui,sans-serif;text-align:left}
:root[data-theme=dark] dialog.vks-dialog[open],html:has(.shell:not(.light)) dialog.vks-dialog[open]{--fg:#eef6ff;--muted:#b1c7e2;--stroke:#305070;--surface:#102b49;--area:#0b203a;--accent:#98c7ff;--soft:#193e65;color-scheme:dark}
dialog.vks-dialog::backdrop{background:#081d3e88;backdrop-filter:blur(4px)}
.vks-dialog *{box-sizing:border-box}
.vks-dialog :is(p,small){color:var(--muted);font:400 13px/1.5 system-ui;margin:6px 0 12px;display:block}
.vks-dialog small{margin:3px 0 0}
.vks-dialog h3{font:650 15px/1.4 system-ui;color:var(--fg);margin:16px 0 7px}
.vks-dialog strong{font:700 20px/1.3 system-ui;color:var(--fg)}
.vks-dialog :is(button,input[type=text],select,.vks-grid a){min-height:38px;min-width:0;border-radius:9px;background:var(--surface);border:1px solid var(--stroke);font:inherit;color:var(--fg);padding:7px 10px;margin:0;box-shadow:none}
.vks-dialog button{width:auto;display:inline-flex;gap:6px;align-items:center;justify-content:center;cursor:pointer;white-space:nowrap}
.vks-dialog :is(button:hover:not(:disabled),button[aria-pressed=true],a[href]:hover){color:var(--accent);background:var(--soft)}
.vks-dialog :is(button:disabled,[aria-disabled=true]){opacity:.5;cursor:default}
.vks-dialog :is(input[type=text],select){width:100%;display:block}
.vks-dialog label{display:block;font:inherit;color:inherit}
.vks-dialog input[type=file]{max-width:100%;margin-bottom:12px}
.vks-dialog input[type=checkbox]{appearance:auto;width:17px;height:17px;flex:none;margin:0;accent-color:#155dcc}
.vks-dialog :is(.vks-top,.vks-foot,.vks-entry,.vks-tabs,.vks-sample){display:flex;align-items:center;gap:10px;padding:16px 22px}
.vks-dialog :is(.vks-top,.vks-entry){justify-content:space-between}
.vks-dialog .vks-tabs{overflow:auto;padding:0 22px 12px;border-bottom:1px solid var(--stroke);gap:6px}
.vks-dialog .vks-tabs button{border:none;font-weight:600}
.vks-dialog .vks-body{overflow:auto;overscroll-behavior:contain;padding:16px 22px 22px}
.vks-dialog .vks-sample{color:white;border-radius:12px;padding:12px;overflow:hidden}
.vks-dialog .vks-sample span:first-child{display:grid;place-items:center;width:34px;height:34px;flex:none;background:white center/contain no-repeat;border-radius:7px;font-weight:bold;color:#155dcc}
.vks-dialog .vks-sample :is(b,span){text-overflow:ellipsis;overflow:hidden;white-space:nowrap;color:inherit}
.vks-dialog .vks-sample small{margin-left:auto;white-space:nowrap;color:white}
.vks-dialog .vks-row{display:grid;grid-template-columns:32% minmax(0,1fr) 38px 38px;align-items:center;gap:8px;padding:5px 0;border-top:1px solid var(--stroke)}
.vks-dialog .vks-row label{display:flex;align-items:center;gap:9px}
.vks-dialog .vks-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.vks-dialog .vks-grid i{height:16px;width:16px;border-radius:50%}
.vks-dialog .vks-grid a{text-decoration:none;padding:14px}
.vks-dialog .vks-grid a svg{float:right}
.vks-dialog .vks-entry{padding:12px 0;border-bottom:1px solid var(--stroke)}
.vks-dialog .vks-foot{justify-content:flex-end;border-top:1px solid var(--stroke);background:var(--area);flex-wrap:wrap}
.vks-dialog .vks-foot span{margin-right:auto;color:var(--muted);max-height:64px;overflow:auto}
.vks-dialog .vks-foot .vks-save:not(:hover),.vks-dialog .vks-foot .vks-save:hover{background:#155dcc;border-color:#155dcc;color:white}
@media(max-width:600px){
 :root dialog.vks-dialog[open]{width:100vw;height:100dvh;border-radius:0}
 .vks-dialog :is(.vks-top,.vks-foot,.vks-body,.vks-tabs){padding-inline:13px}
 .vks-dialog .vks-tabs{display:grid;grid-template-columns:1fr 1fr;gap:2px}
 .vks-dialog .vks-row{grid-template-columns:minmax(0,1fr) 40px 40px;gap:6px;padding:9px 0}
 .vks-dialog .vks-row label,.vks-dialog .vks-foot span{grid-column:1/-1;width:100%}
 .vks-dialog .vks-grid{grid-template-columns:1fr}
 .vks-dialog .vks-sample small{display:none}
 .vks-dialog .vks-foot{padding-bottom:max(14px,env(safe-area-inset-bottom))}
 .vks-dialog :is(input[type=text],select){font-size:16px}
}
`;
