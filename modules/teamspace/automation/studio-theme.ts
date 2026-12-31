// Scoped to the automation room. The common app header stays outside its shadow root.
export const studioTheme = `
.aw {
  --studio-ink:#122e50;--studio-accent:#af7a30;--studio-edge:#d7e1ed;
  --studio-muted:#506882;--studio-mist:#f4f7fb;--studio-surface:#fff;
  background:linear-gradient(148deg,#f5f7fa,#edf2f7 58%,#f4f6f9);
}
.aw .layout{grid-template-columns:226px minmax(0,1fr)}
.aw aside{background:var(--studio-surface);padding:18px 13px;gap:3px}
.aw aside .cap{font-size:11px;letter-spacing:1.35px;color:var(--studio-muted);font-weight:650}
.aw .sidebtn{border-radius:10px;min-height:42px;transition:background .18s,color .18s}
.aw aside .sidebtn.on{background:linear-gradient(114deg,#0e2847,#1c4269);box-shadow:inset 3px 0 #dcb577,0 4px 12px #132b4d15}
.aw .sidebtn.on svg{color:#ffe1a7}
.aw main{font-variant-numeric:tabular-nums}
.aw .heading{margin-bottom:18px;flex-wrap:wrap;row-gap:14px}
.aw .studio-title{display:flex;align-items:center;gap:13px}
.aw[data-view=flows] .table .tag{white-space:nowrap}
.aw[data-view=flows] .table :is(th,td){padding-inline:11px}
.aw .studio-hero .grow{max-width:55%}
.aw .studio-hero .studio-ratio{margin-left:auto}
.aw .studio-hero .grow p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.aw .studio-panel .table th{white-space:nowrap}
.aw .studio-panel .table :is(td,th){padding-inline:12px}
.aw .studio-panel .table .link{min-height:36px}
.aw .studio-panel .table .link:not(.title){white-space:nowrap}
.aw .studio-title .crumb{margin-bottom:3px;color:var(--studio-muted);font-weight:500}
.aw .studio-title h1{font-weight:710;letter-spacing:-.7px;color:var(--studio-ink)}
.aw .studio-mark{width:48px;height:48px;display:grid;place-items:center;flex:none;border-radius:15px;
 color:#9d6a22;background:linear-gradient(120deg,#fffaf0,#f5ead6);border:1px solid #e6d6bb}
.aw .heading .primary,.aw button.primary{background:linear-gradient(116deg,#1a4979,#103257);color:#fff;border-color:#183f67;box-shadow:0 2px 6px #0b315221}
.aw .heading .primary:hover,.aw button.primary:hover{background:#25578f;color:white}
.aw .box{border-color:var(--studio-edge);box-shadow:0 2px 5px #112e4c04,0 6px 22px #112e4c04}
.aw main>.stack,.aw #overviewBoard,.aw .studio-panel,.aw main>.stack>*{min-width:0}
.aw .studio-hero{
  min-height:122px;gap:21px;border:1px solid #193d60;border-radius:19px;padding:20px 26px;
  background:radial-gradient(ellipse at 75% 120%,#25557970,transparent 55%),linear-gradient(112deg,#102945,#153c61 68%,#112e4d);
  box-shadow:0 7px 18px #102a4810
}
.aw .studio-hero .studio-kicker{font-size:12px;letter-spacing:.35px;font-weight:600;color:#f2d293;margin-bottom:4px}
.aw .studio-hero h2{font-size:22px;letter-spacing:-.5px;line-height:1.24}
.aw .studio-hero p{overflow-wrap:anywhere;line-height:1.45;color:#d7e7fa}
.aw .studio-rate{display:grid;place-items:center;position:relative;flex:none;width:78px;aspect-ratio:1;
 border-radius:50%;background:conic-gradient(#eed098 var(--success),#ffffff25 0)}
.aw .studio-rate:before{content:"";position:absolute;inset:5px;background:#132f4d;border-radius:inherit}
.aw .studio-rate strong{position:relative;font-size:16px;color:#ffebc2;letter-spacing:-.4px}
.aw .studio-lines{position:absolute;right:326px;width:min(29%,330px);color:#76a7d388;z-index:-1;opacity:.8;pointer-events:none}
.aw .studio-ratio{display:grid;justify-items:end;color:#dceaff;font-size:12px;padding-right:20px;border-right:1px solid #ffffff30}
.aw .studio-ratio b{font-size:20px;color:white}
.aw .studio-hero .gold{background:linear-gradient(125deg,#ffedc1,#eec680);border-color:#f1ce8a;color:#142e49;min-height:42px}
.aw .studio-hero .gold:hover{background:#ffefce;color:#132e46}
.aw .metric.box,.aw .tile.box,.aw .node.box{transition:box-shadow .18s,border-color .18s,transform .18s}
.aw .metric.box:hover,.aw .tile.box:hover,.aw .node.box[draggable=true]:hover{transform:translateY(-2px);box-shadow:0 6px 18px #18385c12;border-color:#9ab4cc}
.aw .metric.box{border-radius:15px;padding:17px 18px}
.aw .metric .row{font-weight:600}
.aw .metric .num{font-size:30px;letter-spacing:-1.1px}
.aw .metric small{color:var(--studio-muted)}
.aw .studio-shortcuts{gap:6px}
.aw .studio-shortcuts button{font-size:13px;color:var(--studio-muted);min-height:36px;padding:6px 10px}
.aw .studio-shortcuts button:hover{background:var(--studio-surface)}
.aw #overviewBoard .vk-board{margin:0}
.aw #overviewBoard .vb-controls{margin-bottom:14px}
.aw #overviewBoard .studio-panel>.box{height:100%;min-width:0}
.aw .studio-panel h2{font-size:16px;color:var(--studio-ink)}
.aw .studio-panel .appstats .split{margin-bottom:5px}
.aw .studio-panel .appstats{gap:4px}
.aw .studio-panel .appstats button{min-height:40px}
.aw .studio-panel .bar{height:6px}
.aw .studio-panel .bar i{transform-origin:left;animation:studio-fill .34s ease-out both}
.aw .studio-chart{margin:10px 0 3px}
.aw .studio-chart svg{max-height:212px}
.aw .studio-list{display:grid;margin:12px 0;gap:3px}
.aw .studio-list button{width:100%;text-align:left;gap:10px;color:var(--studio-muted);padding:6px 8px;min-height:40px}
.aw .studio-list button strong{color:var(--studio-ink)}
.aw .studio-empty{display:grid;gap:8px;min-height:140px;place-content:center;justify-items:center;text-align:center;padding:14px;color:var(--studio-muted)}
.aw .studio-states,.aw .studio-map-info{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
.aw .studio-map-info{gap:14px;margin:0 0 14px;font-size:13px;color:var(--studio-muted)}
.aw .studio-states button{background:var(--studio-surface);border:1px solid var(--studio-edge);border-radius:10px;font-size:13px;gap:9px;padding:7px 12px;min-height:38px;color:var(--studio-muted)}
.aw .studio-states button[aria-pressed=true]{background:#15395d;color:#fff;border-color:#15395d}
.aw .studio-states b{font-size:12px;line-height:18px;text-align:center;min-width:20px;border-radius:6px;background:#7995af22;padding:0 4px}
.aw .studio-states .dot{width:7px;height:7px;background:#5594db}
.aw .studio-states .dot.green{background:#22ae8b}.aw .studio-states .dot.orange{background:#dfa64d}
.aw .studio-states .dot.red{background:#e57777}.aw .studio-states .dot.purple{background:#9879d4}
.aw .tablehead{gap:10px}.aw .table th{color:var(--studio-muted);font-size:12px}
.aw .table td{vertical-align:middle}
.aw main .box .table:last-child{border-radius:0 0 14px 14px}
.aw main .table tbody tr{transition:background .16s}
.aw .table td .row{min-width:128px}
.aw .tabs{background:#dfe8f1;border-radius:12px}
.aw .tabs button.active{color:#173d62}
.aw .tiles h3{color:var(--studio-ink);font-size:16px;letter-spacing:-.2px}
.aw .tiles .tile{border-radius:16px;padding:20px}
.aw .tiles .tile .split{padding-top:12px;border-top:1px solid var(--studio-edge)}
.aw .config{min-width:0}
.aw[data-view=diagram] .node{width:min(435px,100%);gap:8px;flex-wrap:wrap}
.aw[data-view=diagram] .node .grow{min-width:min(130px,80%);overflow-wrap:anywhere}
.aw[data-view=diagram] .node button{white-space:normal;text-align:left;word-break:break-word}
.aw[data-view=diagram] .canvas{background-color:var(--studio-mist)}
.aw[data-view=settings] .tabs{width:fit-content}
.aw.file-over main:after{content:"Thả tệp để xem trước luồng  ·  XLSX, CSV";position:fixed;top:40%;left:50%;transform:translateX(-50%);width:min(90%,390px);border:1px solid #f2ce97;border-radius:15px;padding:24px;color:white;background:#102e50;box-shadow:0 10px 50px #112d5660;pointer-events:none;z-index:10;font-weight:600;text-align:center}
@keyframes studio-fill{from{transform:scaleX(.04)}to{transform:scaleX(1)}}
@media(min-width:1201px){
  .aw .studio-home:not(:has([data-edit=true])) .studio-shortcuts{margin-bottom:-55px;width:fit-content;align-self:start;position:relative;top:2px;z-index:2}
  .aw .studio-home:not(:has([data-edit=true])) #overviewBoard{margin-top:-12px}
  .aw .studio-home .vk-board[data-edit=false] .vb-controls{margin-left:auto;max-width:53%;justify-content:end}
  .aw .studio-home .vb-config>div{left:auto;right:0}
}
@media(max-width:1200px){.aw .layout{grid-template-columns:190px minmax(0,1fr)}.aw .studio-lines{display:none}.aw .studio-hero{gap:15px;padding:18px}.aw .metric.box{padding:14px}}
@media(max-width:980px){.aw .layout,.aw.mini .layout{grid-template-columns:minmax(0,1fr)}.aw .studio-ratio{display:none}.aw .studio-rate{width:68px}.aw .studio-rate strong{font-size:14px}}
@media(max-width:680px){
  .aw .studio-hero .grow{max-width:100%}
  .aw .studio-panel .table td,.aw[data-view=flows] .table td{padding-inline:0}
  .aw .studio-panel .table .link{min-height:40px}
  .aw .studio-hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:13px;padding:16px}
  .aw .studio-hero h2{font-size:18px}.aw .studio-hero button.gold{grid-column:1/-1;width:100%}
  .aw .studio-rate{width:61px}.aw .studio-rate strong{font-size:13px}
  .aw .studio-hero p{font-size:12px}.aw .studio-title{gap:10px}.aw .studio-mark{width:42px;height:42px}
  .aw .studio-shortcuts{gap:2px}.aw .studio-shortcuts button{padding:4px;min-height:40px}
  .aw .heading .tools{width:100%}.aw .heading .tools>*{flex:1 1 auto}
  .aw .heading select{max-width:100%}.aw .heading .tools select#source{width:44%}
  .aw .metric.box{padding:12px}.aw .metric .num{font-size:25px}
  .aw .studio-panel .pad,.aw .tiles .tile{padding:14px}.aw .studio-chart .chart{height:auto}
  .aw .studio-states{gap:5px}.aw .studio-states button,.aw .tabs button{min-height:40px;font-size:12px;padding:6px 9px}
  .aw .tabs{flex-wrap:wrap}.aw .studio-panel td .row{min-width:0}
}
:host-context(.wa-dark) .aw{--studio-ink:#eaf2ff;--studio-muted:#c6d8ee;--studio-surface:#152f4a;--studio-edge:#34516d;--studio-mist:#0e2841;background:#10243a}
:host-context(.wa-dark) .aw .studio-mark{color:#f5cc88;background:#233d57;border-color:#405269}
:host-context(.wa-dark) .aw .tabs button.active{color:#fff;background:#225584}
:host-context(.wa-dark) .aw .studio-states button[aria-pressed=true]{background:#245889;color:#f3f7fd}
:host-context(.wa-dark) .aw .vk-board{--vb-ink:#e7f2ff;--vb-line:#456383;--vb-pale:#132f4b}
:host-context(.wa-dark) .aw .vk-board :is(.vb-config>div,.vb-controls summary,.vb-controls button,.vb-handle button){background:#193a5d;color:#edf4ff}
:host-context(.wa-dark) .aw .vk-board :is(.vb-handle label,.vb-config p,.vb-handle span,.vb-controls span){color:#d2e5fd}
@media(prefers-reduced-motion:reduce){.aw *, .aw *:before,.aw *:after{animation:none!important;transition:none!important;transform:none}.aw .metric.box:hover,.aw .tile.box:hover,.aw .node.box:hover{transform:none}}
`;
