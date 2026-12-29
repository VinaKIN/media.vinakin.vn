export const skin = `
*{box-sizing:border-box}

:host{--ink:#132e4a;--dark:#0e2645;--tg:#4d647f;--line:#dce4ec;--a:#175bba;--bg:#e9edf1;--soft:#f5f8fc;--g:#006950;--gold:#ffdda1;--o:#995009;--red:#b02b3c;--shadow:0 2px 8px #132e4a07}

.payrollUX{margin:0;font:14px/1.5 "Segoe UI",Arial,sans-serif;color:var(--ink);background:var(--bg);font-variant-numeric:tabular-nums}
h1,h2,h3,p,ol{margin:0}
h1,h2,h3,b,strong{font-weight:650}
h1{font-size:27px;line-height:1.25;letter-spacing:-.65px}
h2{font-size:18px;letter-spacing:-.24px}
h3{font-size:15px}
small,.muted{font-size:12.5px;color:var(--tg)}
small{display:block}
button,input,textarea,select,slot::slotted(input){font:inherit;color:inherit;background:white;border:1px solid #cdd8e5;border-radius:9px;min-height:39px;max-width:100%;padding:8px 12px;min-width:0}
input,select,textarea,slot::slotted(input){box-sizing:border-box;width:100%}
button,select,summary{cursor:pointer}
button{text-align:center;font-weight:600;font-size:13px;display:inline-flex;align-items:center;justify-content:center;gap:7px;line-height:1.4}
button:not(:disabled):hover{background:#e8f1ff;color:#0d50a8;border-color:#90b7e5}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,slot::slotted(input:focus-visible){outline:3px solid #71acf4;outline-offset:2px}
button:disabled{opacity:.5;cursor:not-allowed}
svg{display:block;flex:none}
input[type=checkbox]{width:17px;height:17px;min-height:0;accent-color:var(--a);margin:0 7px 0 0;vertical-align:middle}
label{display:block;font-size:13px;font-weight:600}
label>input:not([type=checkbox]),label>select,label>textarea{display:block;margin-top:5px;font-weight:400;font-size:14px}
textarea{resize:vertical}
label.check{display:flex;align-items:center;font-weight:500;min-height:32px;cursor:pointer}

header strong{font-size:19px;letter-spacing:.1px}
header .logo svg{width:26px;height:26px}
header button,header select{background:#ffffff0a;color:white;border-color:#ffffff42}
header select{font-size:13px;max-width:185px}
header .demo:before{content:'';width:6px;height:6px;background:currentColor;border-radius:50%}

.flex,.row,.tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.row{justify-content:space-between}
.grow{flex:1;min-width:0}
.end{justify-content:flex-end}
.push{margin-left:auto}
.stack{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:15px}
.split{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(308px,1fr);gap:16px;align-items:start}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
.full{grid-column:1/-1}
.app{display:grid;grid-template-columns:210px minmax(0,1fr);max-width:1540px;margin:auto;min-height:calc(100vh - 64px)}
aside{padding:18px 13px 32px;background:#f8f9fb;border-right:1px solid var(--line)}
nav .eyebrow{margin:15px 10px 8px;font-size:10.5px}
nav button{background:transparent;border:1px solid transparent;justify-content:flex-start;width:100%;text-align:left;padding:11px 10px;font-weight:500;color:#39516c;margin-bottom:3px}
nav button.sel{background:#deebff;color:#104eaa;font-weight:650}
nav button svg{margin-right:3px}
.navhint{margin:25px 5px 0;border-top:1px solid var(--line);padding:16px 5px;color:var(--tg);font-size:12px;line-height:1.6}
.navhint b{display:block;color:var(--ink);margin-bottom:4px}
main{padding:23px 25px 32px;min-width:0}
.top{display:flex;align-items:center;gap:13px;justify-content:space-between;flex-wrap:wrap;margin-bottom:19px}
.top small{margin:0 0 4px}
.eyebrow{font-size:11px;font-weight:700;letter-spacing:1.15px;text-transform:uppercase;color:#62768d}
.card{background:white;box-shadow:var(--shadow);border-radius:15px;border:1px solid #dfe6ed;padding:19px;min-width:0;overflow-wrap:anywhere}
.primary{background:#155bbc;color:white;border-color:#155bbc}
.primary:not(:disabled):hover{background:#12448f;color:white;border-color:#12448f}
.link{color:var(--a);background:transparent;border:none;min-height:30px;padding:3px 5px}
.danger{color:var(--red);border-color:#edbec5}
.secondary{background:#eaf2ff;border-color:#eaf2ff;color:#174f9e}
.iconbtn{padding:8px}
.pill,.chip{border-radius:7px;display:inline-flex;align-items:center;gap:5px;font-weight:600;font-size:12px;padding:4px 8px;line-height:1.4}
.gray{background:#edf1f7;color:#425b78}
.blue{color:#104f9a;background:#e7f1ff}
.green{color:#00674d;background:#ddf5eb}
.amber{color:#8d4d09;background:#fff2dd}
.red{color:#a1243a;background:#ffebef}
.callout{display:block;font-size:13px;line-height:1.6;padding:12px 14px;border-radius:10px;overflow-wrap:anywhere}
.callout b{display:block;margin-bottom:3px}
.money{font-size:26px;line-height:1.27;letter-spacing:-.65px;overflow-wrap:anywhere}
.hero{background:linear-gradient(112deg,#102945 6%,#174782 100%);color:white;border-radius:16px;overflow:hidden;padding:23px;position:relative}
.hero .eyebrow{color:var(--gold)}
.hero small{color:#e4edff}
.hero .money{font-size:30px;display:block;margin:6px 0}
.gold{background:var(--gold);color:#132d4e;border:0}
.hero h2{font-size:22px;margin:3px 0}
.dash{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.stat{text-align:left;display:flex;gap:12px;justify-content:flex-start;align-items:center;background:white;padding:16px 17px;border-radius:13px;border:1px solid #dfe6ee;min-width:0}
.stat b{font-size:24px;font-weight:650;display:block;line-height:1.2;margin-top:4px}
.stat small{font-weight:500}
.stat.on{border-color:#3874c9;box-shadow:inset 0 0 0 1px #3874c9}
.medal{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;flex:none}
.sep{border-top:1px solid var(--line);padding-top:14px}
.listrow{display:flex;align-items:center;gap:11px;padding:13px 0;min-width:0}
.listrow+.listrow{border-top:1px solid #e4e9f1}
.listrow>div{min-width:0;overflow-wrap:anywhere}
.listrow small{margin-top:3px}
.positive{color:var(--g)}
.negative{color:#b12e3e}
.right{text-align:right}
.tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.tabs button{padding:7px 10px;font-size:13px;min-height:35px;background:var(--soft);color:#355375;border-color:transparent}
.tabs button.on,.onbtn{background:#e2eeff;border-color:#83a9df;color:#104fa4}
.data{padding:0;overflow:hidden}
.data .tools{padding:15px 17px}
.tools input,.tools slot::slotted(input){flex:1;min-width:175px;font-size:13px}
.tools select{width:auto;max-width:210px;font-size:13px}
.table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px}
.table th,.table td{padding:12px 15px;text-align:left;vertical-align:middle;overflow-wrap:anywhere;border-bottom:1px solid #e7ecf2}
.table th{background:#f3f6fa;color:var(--tg);font-size:12px;font-weight:600}
.table td b{font-size:13.5px}
.table td small{font-size:12px;margin-top:3px}
.table .rowname{font-size:13.5px;display:block;text-align:left;border:0;padding:0;min-height:28px;color:var(--ink);overflow-wrap:anywhere}
.table .rowname:hover{color:var(--a);text-decoration:underline;background:none}
.table tr:hover{background:#f8fbff}
.table tr.chosen{background:#f1f6ff}
.table tr.chosen td:first-child{box-shadow:inset 3px 0 var(--a)}
code,.code{font:12px/1.55 Consolas,"Courier New",monospace;overflow-wrap:anywhere;white-space:normal;color:#264e85}
.code{padding:11px;border-radius:9px;background:#f0f5fc;display:block}
.pager{padding:12px 16px}
.pager button{min-height:33px;padding:5px 10px}
.hero .link{color:white}
.note{font-size:13px;line-height:1.6;color:var(--tg)}
.subtle{background:var(--soft);border-radius:11px;padding:13px 15px;min-width:0;overflow-wrap:anywhere}
.summary{padding:14px 0;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-top:1px solid var(--line)}
.compact{gap:9px}
.compact .listrow{padding:9px 0}
.compact p{color:var(--tg);font-size:13px}
.col-xs{max-width:165px}
.foot{padding-top:17px;margin-top:4px;border-top:1px solid var(--line)}
.step{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
.step span{padding:7px 11px;background:#fff;border-radius:8px;font-size:12px;border:1px solid var(--line)}
.step .active{color:#134f9b;border-color:#94b6e3;background:#e1eeff}
.step .past{background:#dff4ec;color:#126a55}
.blank{padding:32px 18px;text-align:center;color:var(--tg)}
.blank h3{margin-bottom:6px}
.paid{color:var(--g);font-weight:650}
.tour-person{display:flex;gap:12px;align-items:center}
.tour-person>b{display:grid;place-items:center;color:var(--gold);background:#122e50;width:36px;height:36px;border-radius:50%}
.tour-sheet{max-height:64dvh;overflow:auto;border:1px solid var(--line);scrollbar-width:thin;scroll-padding-top:35px}
.tour-sheet table{width:100%;table-layout:fixed;border-spacing:0;font-size:13px}
.tour-sheet th{position:sticky;top:0;z-index:1;text-transform:uppercase;text-align:left;font-size:11px;line-height:1.4;background:var(--soft);padding:7px 9px}
.tour-sheet td{border-top:1px solid var(--line);padding:9px;vertical-align:top}
.tour-sheet summary{display:block;line-height:1.5}
.tour-sheet small{font-weight:400;font-size:11.5px;margin-top:2px}
.tour-sheet th:last-child,.tour-sheet td:last-child{text-align:right;width:34%}
.tour-sheet td:last-child{color:var(--g);font-weight:600}
.tour-sheet tbody tr:last-child{background:var(--soft)}
@media(max-width:520px){.tour-sheet th:last-child{width:39%}.tour-sheet td{padding-inline:6px;font-size:12px}.tour-sheet th{font-size:10px;padding-inline:6px}}
.slipline{border-top:1px solid var(--line);padding:11px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(95px,36%);gap:9px;align-items:start}
.slipline .title{margin-top:2px}
.slipline small{margin-top:3px}
.slipline summary{font-weight:500}
.slipline select{width:100%}
.slipline .amount{text-align:right;font-weight:650}
.slipgroup{margin-top:13px;font-size:13px;letter-spacing:.3px;background:#f1f5fb;padding:9px;color:#335781;border-radius:7px}
.lock{color:var(--tg);letter-spacing:2px}
.quote{padding:18px;border:1px solid var(--line);border-top:4px solid #204f8c;border-radius:9px;line-height:1.65}
.quote p{margin-top:9px}
.pair{display:grid;grid-template-columns:161px minmax(0,1fr);gap:14px;align-items:start}
.sidemenu{display:grid;gap:5px}
.sidemenu button{text-align:left;justify-content:flex-start}
.caption{color:var(--tg);font-size:12px}
.hint{color:#1456a6;font-weight:600}
.pos{display:flex;flex-wrap:wrap;gap:5px}
.pos button{font-size:12px;min-height:28px;padding:5px 8px}
.stepn{border-radius:50%;flex:none;width:28px;height:28px;display:grid;place-items:center;font-size:13px;font-weight:600}
.divider{height:1px;background:var(--line)}
.notice:empty{display:none}
.notice{margin-bottom:15px;border:1px solid #b8d4f8}
.navi{display:none}
details summary{font-weight:600;cursor:pointer}
details[open] summary{margin-bottom:9px}
dialog{border:0;border-radius:16px;color:inherit;background:white;box-shadow:0 20px 70px #0a234a35;width:min(735px,94vw);max-height:91vh;padding:0;overflow:auto}
dialog::backdrop{background:#10274660;backdrop-filter:blur(2px)}
.modalhead{position:sticky;z-index:1;top:0;padding:14px 20px;background:white;border-bottom:1px solid var(--line)}
.modalbody{padding:18px 21px}
.modalbar{position:sticky;bottom:0;background:white;padding:14px 20px;border-top:1px solid var(--line);z-index:1}
.review{border-left:3px solid #df9c47}
.error{color:var(--red);font-size:13px}
.error:empty{display:none}
.drag{align-self:center;cursor:grab;color:var(--tg)}
.quiet{color:var(--tg);font-size:13px}
.docstep{border-left:3px solid #2066bd;padding-left:14px}
.pinned{position:sticky;top:14px}
.hidden,[hidden]{display:none!important}
.mono{font-family:Consolas,monospace;font-size:13px!important}
.scroller{display:grid;gap:8px}
.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.tap{text-align:left;display:block;width:100%;padding:8px 12px}
.tap small{font-weight:400}
.tile{padding:16px;text-align:left;justify-content:flex-start;display:block}
.tile b{font-size:16px}
.tile small{margin-top:5px;font-weight:400}
.fill{width:100%}
footer{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:18px;color:var(--tg);font-size:12px}

@media(max-width:1210px){.app{grid-template-columns:188px minmax(0,1fr)}
main{padding:19px 16px}
.card{padding:15px}
.data{padding:0}
.stat{padding:14px 11px;gap:8px}
.medal{width:35px;height:35px}
.table td,.table th{padding:10px 11px}
.table .col-src{display:none}
.tools select{max-width:180px}
.split{grid-template-columns:minmax(0,1.4fr) minmax(280px,1fr)}
.grid3{grid-template-columns:repeat(2,minmax(0,1fr))}
nav button{padding:10px 6px;font-size:13px}
}
@media(max-width:1010px){.app{grid-template-columns:minmax(0,1fr);min-height:0}
aside{display:none}
.navi{display:block}
header select{max-width:170px}
.top{margin-top:13px}
.navi select{font-weight:600}
.pinned{position:static}
main{padding-top:12px}
.table .col-src{display:table-cell}
}
@media(max-width:800px){.dash{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.split{grid-template-columns:minmax(0,1fr)}
.pair{grid-template-columns:minmax(0,1fr)}
.sidemenu{display:flex;flex-wrap:wrap}
.table .col-src{display:none}
.money{font-size:23px}
.step span{padding:7px 9px}
input,textarea,select,label>input:not([type=checkbox]),label>textarea,label>select{font-size:16px}
.tools input,.tools slot::slotted(input),.tools select{font-size:15px}
.tools select{max-width:100%}
.hero{padding:18px}
h1{font-size:24px}
.split.tofront>:nth-child(2){grid-row:1}
}
@media(max-width:610px){header strong{font-size:17px}
header .demo{font-size:11px}
main{padding:12px 10px 22px}
.grid,.grid3{grid-template-columns:minmax(0,1fr);gap:11px}
.card{padding:14px}
.data{padding:0}
.table,.table tr,.table td,.table tbody{display:block}
.table thead{display:none}
.table tr{border-top:1px solid var(--line);padding:13px 14px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
.table td{border:0;padding:0}
.table td:first-child{grid-column:1/-1}
.table td:last-child{align-self:center}
.table .col-src{display:none}
.table .rowname{font-size:14px}
.data .tools{padding:13px;align-items:stretch;display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tools input,.tools slot::slotted(input){grid-column:1/-1;min-width:0}
.tools select{width:100%;min-height:44px}
.stat{padding:11px;align-items:center;gap:8px}
.stat b{font-size:21px}
.stat small{font-size:12px}
.stat .medal{width:30px;height:30px}
.stat .medal svg{width:17px}
.dash{gap:8px}
.top{margin-bottom:13px;gap:10px}
.top .toolbar{flex:1 1 100%}
.top .toolbar>button{flex:auto}
.stack{gap:12px}
.table .rowname{min-height:30px}
.card .listrow{flex-wrap:wrap}
.listrow>.grow{min-width:125px}
.modalbody{padding:14px}
.modalbar,.modalhead{padding:12px}
.modalbar button{flex:auto}
.slipline{font-size:13px}
.step{gap:5px}
.step span{font-size:11px;padding:6px 8px}
.flex,.row{gap:8px}
.hero .money{font-size:25px}
.pinned{position:static}
.pair .sidemenu button{flex:1 1 42%}
.navi select{min-height:44px}
button{min-height:42px}
.slipline .title{margin-top:0}
.summary{padding-top:11px}
.tools .iconbtn{grid-column:span 2}
.foot{align-items:stretch}
.foot button{flex:auto}
}
@media(max-width:370px){.stat .medal{display:none}
.top h1{font-size:22px}
.table .pill{font-size:11px}
.tools select{font-size:14px}
.modalhead h2{font-size:16px}
}

.table td.right .link{white-space:nowrap;min-width:55px;gap:4px;justify-content:flex-end}

.table td.right{padding-right:13px}

.table tr:hover td{background:#f6f9fc}

.golden{border-top:3px solid #dfbd81}

.mapped{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;padding:12px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}

.mapped .link{text-align:left;padding-left:0;max-width:100%;word-break:break-word;white-space:normal}

.mapped h3{margin-bottom:5px}

@media(min-width:611px){.table td.right{text-align:right}
.table th:last-child{text-align:right}
}
@media(max-width:610px){.table td.right{display:none}
.table td:first-child .rowname{display:flex;justify-content:space-between;width:100%;max-width:100%}
.table td:first-child .rowname:after{content:'›';font-size:22px;color:var(--a)}
.table tr{align-items:center}
.rowname{min-height:35px}
}

:host{--bg:#edf1f5;--shadow:0 3px 9px #17365a05;--line:#dfe7ef}


.payrollUX{letter-spacing:.02px}
main{padding:26px 30px 36px}
aside{padding-top:23px;background:#fafbfc}
nav button{border-radius:10px;padding-block:12px;font-weight:550}
nav button.sel{background:#16395e;color:white;box-shadow:0 2px 6px #162c4a19}

nav button.sel svg{color:#ffdfa6}
.top{margin-bottom:21px}
.navhint{border-top:1px solid #e4e9ef}

#decision{width:min(450px,92vw);padding:24px}
#whyErr{color:var(--red)}

.card{border-radius:16px;box-shadow:var(--shadow)}
.hero{background:linear-gradient(107deg,#102a47 5%,#16416d 100%)}
.periodhero{padding:24px 27px;border:1px solid #ffffff1c;box-shadow:0 4px 11px #21344f14}

.periodhero .eyebrow{font-size:11px;letter-spacing:1.65px}
.periodhero h2{font-size:24px;margin:4px 0 3px;letter-spacing:-.6px}
.hero small{color:#dbe9fa}
.hero .gold{background:#ffe1a8;color:#282c36;border-color:#ffe1a8;min-height:43px;padding:10px 17px}

.periodintro{display:flex;align-items:center;gap:21px}
.ring{display:grid;place-items:center;flex:none;width:84px;height:84px;border-radius:50%;background:conic-gradient(#ffe0a2 var(--pct),#ffffff28 var(--pct));position:relative}
.ring span{display:flex;height:73px;width:73px;border-radius:50%;align-items:baseline;justify-content:center;padding-top:16px;background:#112d4d;font-size:26px;font-weight:650}
.ring small{font-size:14px;color:#c5d3e3;font-weight:500}

.sourceDot{display:inline-block;height:7px;width:7px;background:#149071;border-radius:50%;vertical-align:middle;margin-right:8px}
.sourceDot.need{background:#d98921}
.listrow .grow>small{margin-top:2px}

.card .listrow:has(.sourceDot) small{padding-left:15px}
.card .listrow:has(.sourceDot.need) .link{background:#fff3dd;color:#885409;padding:7px 12px}

[data-scene="period"] .split>.card{padding:21px 23px}
[data-scene="period"] .split>.stack>.card:first-child{border-top:3px solid #d9b16b}
[data-scene="period"] .split>.stack>.card:first-child .money{font-size:30px;letter-spacing:-1px}

[data-scene="period"] .step{padding:6px;background:#fff;border-radius:13px;border:1px solid var(--line)}
[data-scene="period"] .step span{border:0}

.dialogtitle{overflow-wrap:anywhere}
dialog.drawer{height:100dvh;max-height:100dvh;width:min(580px,100vw);margin:0 0 0 auto;max-width:100vw;border-radius:16px 0 0 16px}
dialog.drawer[open]{display:flex;flex-direction:column}
.drawer .modalbody{flex:1;overflow:auto}
.drawer .modalhead,.drawer .modalbar{flex:none}

#match button{overflow-wrap:anywhere;white-space:normal}
#match{flex-wrap:wrap}

.tools{gap:8px}
.tools input,.tools slot::slotted(input){min-width:210px}
.tools select{max-width:150px}
.tools button{padding:8px 11px}
.tools{padding-bottom:9px}
.selbar{padding:8px 16px 13px;color:var(--tg);font-size:13px}
.selbar select{width:auto;min-height:33px;font-size:12px;padding:5px 8px}
.selbar.marked{background:#ebf4ff;padding-block:10px}

.tablezone{overflow:auto;max-height:65vh;scrollbar-width:thin}

.catalog{min-width:calc(265px + 130px * var(--cols))}
.catalog .tick{width:42px;vertical-align:middle;text-align:center;padding-right:0}
.catalog th:last-child{width:90px}
.catalog .cell-info{width:32%}
.catalog .cell-formula{width:190px}
.catalog tr{cursor:pointer}
.catalog .cell-info .mono{font-size:11.5px;letter-spacing:.04px}
.catalog thead th{position:sticky;z-index:1;top:0}

.catalog tr.chosen td{background:#eaf3ff}
.catalog tr.recent td{background:#e4f8ef}

.catalog th.cell-info,.catalog td.cell-info{position:sticky;left:0;background-color:white}
.catalog th.cell-info{background:#f3f6fa;z-index:2}

.catalog tr:hover td{background:#f3f8ff}
.catalog td.tick input{margin:0}
.compact-mode .catalog td{padding-block:6px}
.compact-mode .listrow{padding-block:7px}
.rail{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;font-size:12px}

.rail span{background:#eff3f7;border-radius:7px;padding:8px;text-align:center}
.rail .now{background:#14395e;color:white}
.modalbody p{overflow-wrap:anywhere}
.note{line-height:1.6}
.mono{overflow-wrap:anywhere}

@media(max-width:1200px){main{padding:21px}
.periodhero .row{gap:17px}
.tools input,.tools slot::slotted(input){flex-basis:240px}
.tools select{max-width:190px}
}
@media(max-width:850px){.periodhero{padding:18px}
.ring{width:66px;height:66px}
.ring span{width:56px;height:56px;font-size:21px;padding-top:12px}
.periodintro{gap:15px}
.periodhero h2{font-size:21px}
.tools{flex-wrap:wrap}
}
@media(max-width:610px){main{padding:13px 11px 26px}
.tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.tools input,.tools slot::slotted(input){min-width:0}
.tools select{max-width:none}
.tools button{grid-column:auto}
.periodhero .gold{width:100%}
.periodhero h2{font-size:19px;line-height:1.28}
.periodhero{padding:16px}
button, .link, .rowname{min-height:40px}
.selbar{padding:8px 12px}
.selbar .push{display:none}
.selbar select{margin-left:auto}
.tablezone{max-height:none}
.catalog{min-width:0}
.catalog .tick{width:auto;text-align:left;grid-column:1;padding:8px 0}
.table.catalog tr{grid-template-columns:24px minmax(0,1fr);gap:4px 8px;align-items:start}
.table.catalog td{grid-column:2}
.table.catalog td.tick{grid-column:1;grid-row:1}
.catalog td.cell-info{width:auto;position:static;background:none}
.catalog .rowname{justify-content:flex-start;padding:0;text-align:left}
.catalog td:not(.cell-info,.tick,.right){width:auto;display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px}
.catalog td:not(.cell-info,.tick,.right):before{content:attr(data-label);color:#506880;font-size:12px}
.catalog td small{margin:0}
.catalog .right{display:none}
.catalog td.cell-info .mono{display:block}
.compact-mode .table.catalog td{padding:0}
.tools .iconbtn{grid-column:auto}
.rail{grid-template-columns:1fr 1fr}
dialog.drawer{border-radius:0}
.modalbar{flex-wrap:wrap}
.modalbar .flex{flex-wrap:wrap;width:100%}
.periodhero .eyebrow{font-size:10px}
.sourceDot{margin-right:6px}
[data-scene="period"] .split>.card{padding:16px}
.hero small{font-size:12px}
.step{display:flex;flex-wrap:wrap}
.step span{flex:1 1 100px}
.pager .flex{gap:6px}
.pager button{padding:6px 9px}
}
@media(max-width:360px){.periodintro{display:block}
.periodintro .ring{display:none}
.tools button{padding:6px}
.tools input,.tools slot::slotted(input){width:100%}
.step span{flex-basis:80px}
.listrow>.grow{min-width:80px}
}

nav button.sel:not(:disabled):hover{background:#20466e;color:#fff}

.periodintro .eyebrow{color:#ffe1a8}
.bar{height:9px;background:#dce5f0;border-radius:8px;overflow:hidden}
.bar>div{height:100%;background:linear-gradient(90deg,#124783,#247db7);border-radius:8px}

.card.attention{border-color:#c2954e;box-shadow:0 0 0 3px #e6bb7035}

[data-scene=period] .step{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}

[data-scene=period] .step>span{text-align:center;display:flex;justify-content:center;align-items:center;min-height:36px}

[data-scene=period] .step span.active{background:#e4edfa;color:#0a488f;font-weight:650}

@media(max-width:610px){
[data-scene=period] .step{display:flex;flex-wrap:nowrap;align-items:stretch;overflow-x:auto;padding:4px;gap:3px}

[data-scene=period] .step>span{flex:1 1 0;min-width:0;line-height:1.3;overflow-wrap:anywhere;font-size:11px;padding:4px 2px}

[data-scene=period] .toolbar{display:none}

.table.catalog .tick input{width:21px;height:21px}

}


/* Hiệu ứng dùng riêng trong không gian Tiền lương. */
.payrollUX{--motion-fast:145ms;--motion-ui:200ms;--motion-entry:220ms;--motion-curve:cubic-bezier(.22,.65,.25,1)}

.payrollUX :is(button,input,select,textarea,.card,.catalog td,.listrow,.step>span){
transition:background-color var(--motion-fast),color var(--motion-fast),border-color var(--motion-fast),box-shadow var(--motion-fast),transform var(--motion-fast) var(--motion-curve)}

.payrollUX button:active:not(:disabled){transform:scale(.98)}

.payrollUX .entrance,.payrollUX dialog[open]{animation:vkPayEnter var(--motion-entry) var(--motion-curve)}

.payrollUX dialog.drawer[open]{animation:vkPaySlide var(--motion-entry) var(--motion-curve)}

.payrollUX .recent,.payrollUX .notice:not(:empty),.payrollUX .landing{animation:vkPayGlow var(--motion-ui) var(--motion-curve)}

.payrollUX .landing{background:#fff3d9;box-shadow:inset 0 3px #c19140;border-radius:9px}

.payrollUX details[open]>:not(summary){animation:vkPayEnter var(--motion-ui) var(--motion-curve)}

.payrollUX .hero .gold:hover,.payrollUX .stat:hover,.payrollUX .tile:hover{transform:translateY(-2px);box-shadow:0 5px 16px #12304814}

.payrollUX .chosenHint{box-shadow:0 0 0 2px #296cb8}

@keyframes vkPayEnter{from{opacity:.25;transform:translateY(5px)}
to{opacity:1;transform:translateY(0)}
}
@keyframes vkPaySlide{from{opacity:.4;transform:translateX(28px)}
to{opacity:1;transform:translateX(0)}
}
@keyframes vkPayGlow{from{opacity:.65;transform:translateY(-2px)}
to{opacity:1;transform:translateY(0)}
}
.payrollUX.calm *,.payrollUX.calm *::before,.payrollUX.calm *::after{animation:none!important;transition:none!important;transform:none!important;scroll-behavior:auto!important}

@media(prefers-reduced-motion:reduce){.payrollUX *,.payrollUX *::before,.payrollUX *::after{animation:none!important;transition:none!important;transform:none!important;scroll-behavior:auto!important}
}

:host{display:block;min-width:0;height:100%;color-scheme:light}

.payrollUX{height:100%;overflow:auto;overscroll-behavior:contain;text-align:left}

.app{min-height:calc(100% - 52px)}

.paybar,.profile{display:flex;align-items:center;gap:10px;flex-wrap:wrap}

.paybar{background:#fff;border-bottom:1px solid var(--line);padding:8px max(20px,calc((100% - 1490px)/2));min-height:52px}

.profile select{width:auto;min-height:35px;padding:6px 9px}

.profile span{font-size:12px;font-weight:650;color:#765021;background:#fff3da;border-radius:6px;padding:5px 9px}

.paybar a{margin-left:auto;text-decoration:none;font-size:13px;font-weight:600;color:var(--a);padding:6px 0}

.paybar a:hover{text-decoration:underline}

#help{min-height:34px;padding:7px}

@media(max-width:610px){.paybar{padding:6px 10px;gap:6px}
.profile{gap:5px}
.profile span{font-size:11px;padding:5px}
.profile select{max-width:110px;min-height:40px;font-size:13px}
.paybar a{font-size:12px}
.paybar a span{display:none}
#help{min-height:40px;padding:5px}
}
@media(max-width:365px){.profile span{display:none}
}
:host-context(.vk-pay-night){--bg:#0d2138;--ink:#ecf3ff;--tg:#b5c9e0;--soft:#142e4a;--line:#37506c;--a:#a6d0ff;--g:#83e1bb;--red:#ffadb7;color-scheme:dark}

:host-context(.vk-pay-night) :is(aside,.card,.paybar,.modalhead,.modalbar,dialog,.stat,.tile,.table td,.table th,select,input,textarea,.step,.step span,.tabs button,button:not(.primary,.gold,.link,.secondary)),:host-context(.vk-pay-night) slot::slotted(input){background-color:#162e49;color:var(--ink);border-color:var(--line)}

:host-context(.vk-pay-night) :is(nav button.sel,.table tr:hover td,.table tr.chosen td,.stat.on,.onbtn,.tabs button.on,.tile.onbtn,.selbar.marked,.table tr.recent td){background:#235183!important;color:white}

:host-context(.vk-pay-night) :is(.code,code,.rowname,.eyebrow,.step span,.navhint){color:#c8e1fa}

:host-context(.vk-pay-night) :is(.code,code,.rail span,.subtle,.slipgroup){background:#0f233b;color:#c8e1fa}

:host-context(.vk-pay-night) .link{color:#a6d0ff}

:host-context(.vk-pay-night) :is(.green,.amber,.blue,.gray,.red,.pill) small{color:#33455b}

:host-context(.vk-pay-night) .profile span{color:#ffe0a8;background:#473e35}

`;
