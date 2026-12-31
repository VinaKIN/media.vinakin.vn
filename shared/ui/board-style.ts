// Also embedded in the portable, single-file previews.
export const boardStyle = `
.vk-board {min-width:0;max-width:100%;container-type:inline-size;margin:12px 0 18px;--vb-line:#c9d8ea;--vb-ink:#163553;--vb-pale:#f3f7fc}
.vk-board .vb-sample{display:grid;place-items:center;background:var(--vb-pale);color:var(--vb-ink);min-height:110px;border:1px dashed var(--vb-line);border-radius:12px}
.vk-board .vb-controls,.vk-board .vb-handle,.vk-board .vb-hint>div {display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.vk-board .vb-controls {margin:0 0 10px;color:inherit;min-width:0;position:relative;z-index:3}
.vk-board .vb-controls>span {font-size:12px;opacity:.83;margin-inline-start:4px}
.vk-board .vb-controls>span:empty {display:none}
.vk-board .vb-controls button,.vk-board .vb-controls summary,.vk-board .vb-handle button {
display:inline-flex;gap:6px;align-items:center;justify-content:center;border:1px solid var(--vb-line);background:#fff;color:var(--vb-ink);border-radius:9px;cursor:pointer;
line-height:1.3;font-family:inherit;font-size:13px;font-weight:600;padding:6px 10px;min-height:35px;box-shadow:none;white-space:normal}
.vk-board .vb-controls summary::-webkit-details-marker {display:none}
.vk-board .vb-controls button:hover,.vk-board .vb-handle button:hover,.vk-board .vb-controls summary:hover{background:#edf4ff;color:#124c98}
.vk-board .vb-handle button {padding:6px;min-width:34px}
.vk-board .vb-controls button.vb-save{background:#145ec1;color:white;border-color:#145ec1}
.vk-board .vb-controls button:focus-visible,.vk-board .vb-handle :focus-visible,.vk-board summary:focus-visible{outline:3px solid #d49d48;outline-offset:2px}
.vk-board .vb-controls .vb-config{position:static;margin:0;padding:0;border:none;display:block}
.vk-board .vb-config>div{position:absolute;z-index:5;top:calc(100% + 6px);left:0;box-sizing:border-box;width:min(350px,100%);border-radius:12px;border:1px solid var(--vb-line);background:white;color:var(--vb-ink);padding:14px;box-shadow:0 8px 32px #0b294526;font-size:14px}
.vk-board .vb-config p {margin:5px 0 10px;color:#536982;font-size:13px}
.vk-board .vb-config button {margin:3px}
.vk-board .vb-hint {padding:12px 14px;background:var(--vb-pale);color:var(--vb-ink);border:1px solid var(--vb-line);margin-bottom:12px;border-radius:12px;font-size:13px}
.vk-board .vb-hint label {display:inline-flex;flex-direction:row;align-items:center;gap:5px;font-size:13px;margin:5px 10px 0 0;cursor:pointer;color:var(--vb-ink)}
.vk-board .vb-hint input[type=checkbox]{display:inline-block;position:static;opacity:1;width:16px;height:16px;min-height:0;accent-color:#125dc1}
.vk-board .vb-grid.vb-grid {display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;min-width:0;margin:0}
.vk-board .vb-grid>.vb-tile {grid-column:span var(--vb-span);min-width:0;display:flex;flex-direction:column;border-radius:12px;max-width:100%}
.vk-board .vb-tile>.vb-content {min-width:0;flex:1;overflow:auto;border-radius:12px}
.vk-board .vb-tile>.vb-content>*:only-child{min-width:0;box-sizing:border-box;margin:0;height:100%;width:100%}
.vk-board[data-edit=true] .vb-tile {outline:1px solid #86b1e5;background:#84aaea0a}
.vk-board .vb-tile[data-over=true] {outline:3px solid #b38944}
.vk-board .vb-handle {padding:8px;background:#eaf2ff;color:#183969;border-radius:12px 12px 0 0}
.vk-board .vb-handle span{display:flex;gap:4px;align-items:center;flex:1 0 120px;font-size:13px;font-weight:700;cursor:grab;user-select:none}
.vk-board .vb-handle span svg{flex-shrink:0}
.vk-board .vb-handle button:disabled{opacity:.45;cursor:default}
.vk-board .vb-handle label {display:flex;align-items:center;flex-direction:row;color:#183969;gap:6px;font-weight:600;font-size:12px}
.vk-board .vb-handle input[type=range]{width:102px;min-height:24px;padding:0;cursor:ew-resize;accent-color:#1d5cc4}
@container(max-width:960px){.vk-board .vb-grid>.vb-tile{grid-column:span 3}.vk-board .vb-grid>.vb-tile[data-wide=true]{grid-column:span 6}}
@container(max-width:680px){.vk-board .vb-grid>.vb-tile{grid-column:1 / -1}.vk-board .vb-controls button,.vk-board .vb-controls summary,.vk-board .vb-handle button{min-height:40px;min-width:40px}.vk-board .vb-hint label{min-height:34px}}
@media print{.vk-board .vb-controls,.vk-board .vb-hint,.vk-board .vb-handle{display:none}.vk-board .vb-tile{break-inside:avoid}}
`;
