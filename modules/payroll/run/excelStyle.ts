import type { SheetDesign } from "../../../shared/data/logic/sheet";
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const colors = ["16355C", "057268", "F2F6FA", "E3F4FF", "FFFFFF"];
const cell = (
  font: number,
  fill: number,
  align: string,
  num = 0,
  open = false,
) =>
  '<xf fontId="' +
  font +
  '" fillId="' +
  fill +
  '" borderId="0" xfId="0" numFmtId="' +
  num +
  '" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1" applyProtection="1"><alignment vertical="center" horizontal="' +
  align +
  '" wrapText="1" indent="1"/><protection locked="' +
  (open ? 0 : 1) +
  '"/></xf>';
const styles =
  declaration +
  '<styleSheet xmlns="' +
  ns +
  '"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts><fonts count="3">' +
  ["1A344F", "FFFFFF", "045389"]
    .map(
      (v, i) =>
        "<font>" +
        (i === 1 ? "<b/>" : "") +
        '<sz val="11"/><color rgb="FF' +
        v +
        '"/><name val="Calibri"/></font>',
    )
    .join("") +
  '</fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  colors
    .map(
      (v) =>
        '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
        v +
        '"/><bgColor indexed="64"/></patternFill></fill>',
    )
    .join("") +
  '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  cell(1, 2, "left") +
  cell(1, 3, "right") +
  cell(0, 4, "left", 49) +
  cell(0, 6, "left", 49) +
  cell(2, 5, "right", 164, true) +
  cell(2, 5, "right", 2, true) +
  cell(0, 4, "right") +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function payrollStyle(
  fixed: number,
  days: number,
  hr: boolean,
): SheetDesign {
  return {
    styles,
    worksheet: ({ rows }, index, escape, column) => {
      const guide = index === 1,
        end = column(rows[0].length - 1) + rows.length;
      const widths = guide ? [30, 88] : [19, 27, 22, 28, 32, 17, 18];
      const cols = rows[0]
        .map(
          (_, x) =>
            '<col min="' +
            (x + 1) +
            '" max="' +
            (x + 1) +
            '" width="' +
            (widths[x] ?? 21) +
            '" customWidth="1"/>',
        )
        .join("");
      const cells = rows
        .map(
          (r, y) =>
            '<row r="' +
            (y + 1) +
            '" ht="' +
            (!y ? 34 : guide ? 46 : 28) +
            '" customHeight="1">' +
            r
              .map((v, x) => {
                const edit = !guide && x >= fixed;
                const numeric = y && !guide && x >= 5;
                const style = !y
                  ? edit
                    ? 2
                    : 1
                  : edit
                    ? hr
                      ? 6
                      : 5
                    : numeric
                      ? 7
                      : y % 2
                        ? 3
                        : 4;
                const tag =
                  '<c r="' + column(x) + (y + 1) + '" s="' + style + '"';
                return numeric
                  ? tag + "><v>" + Number(v) + "</v></c>"
                  : tag +
                      ' t="inlineStr"><is><t xml:space="preserve">' +
                      escape(v) +
                      "</t></is></c>";
              })
              .join("") +
            "</row>",
        )
        .join("");
      const range = column(fixed) + "2:" + end;
      const validations = guide
        ? ""
        : '<sheetProtection sheet="1" autoFilter="0" selectLockedCells="0" selectUnlockedCells="0"/><autoFilter ref="A1:' +
          end +
          '"/><dataValidations count="1"><dataValidation type="' +
          (hr ? "decimal" : "whole") +
          '" operator="between" allowBlank="1" showErrorMessage="1" showInputMessage="1" errorTitle="Kiểm tra giá trị" error="' +
          (hr
            ? "Nhập số ngày trong công chuẩn."
            : "Dùng số nguyên đồng không âm.") +
          '" promptTitle="VinaKIN" prompt="Bỏ trống để giữ số cũ. Nhập 0 để xóa khoản." sqref="' +
          range +
          '"><formula1>0</formula1><formula2>' +
          (hr ? days : 99999999999) +
          "</formula2></dataValidation></dataValidations>";
      return (
        declaration +
        '<worksheet xmlns="' +
        ns +
        '"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ' +
        (guide
          ? 'ySplit="1" topLeftCell="A2" activePane="bottomLeft"'
          : 'xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight"') +
        ' state="frozen"/></sheetView></sheetViews><cols>' +
        cols +
        "</cols><sheetData>" +
        cells +
        "</sheetData>" +
        validations +
        "</worksheet>"
      );
    },
  };
}
