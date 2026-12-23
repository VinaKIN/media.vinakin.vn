// Assumed company profile of each sample customer. Derived from the position
// only, so it never moves the random sequence behind the phase 1 figures.
import {
  industries,
  legalForms,
  payTerms,
  scales,
  tagColors,
  type Row,
} from "./sales-model";

// A few records are left incomplete, malformed or duplicated on purpose:
// the customer page has to show what needs checking.
const noTax = [4, 13, 22, 31],
  noPhone = [7, 18],
  badPhone = 9,
  twin = [20, 32],
  noIndustry = [5, 16, 27];
const parents: Record<number, number> = { 12: 0, 13: 1, 17: 1, 24: 0 };
const trade: Record<string, number> = {
  "Đại lý": 0,
  "Nhà thầu": 1,
  "Chủ đầu tư": 4,
  "Doanh nghiệp": 2,
};
const code = (i: number) =>
  i < 12 ? "KH-" + (101 + i) : "KHM-" + String(i - 11).padStart(2, "0");

export function profile(
  i: number,
  group: string,
  name: string,
  city: string,
): Partial<Row> {
  const legal = legalForms[i % 5 === 3 ? 1 : i % 13 === 11 ? 2 : 0];
  return {
    shortName: name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase(),
    legal,
    industry: noIndustry.includes(i) ? undefined : industries[trade[group]],
    scale: scales[i % 7 === 0 ? 2 : i % 3 === 0 ? 0 : 1],
    // No province uses the 00 prefix, so none of these can be a real tax code.
    taxId:
      legal === "Cá nhân" || noTax.includes(i)
        ? undefined
        : "0000000" + (200 + i),
    phone: noPhone.includes(i)
      ? undefined
      : i === badPhone
        ? "0900 00"
        : "0900 000 " + (200 + (i === twin[1] ? twin[0] : i)),
    email: i % 8 === 6 ? undefined : "khach" + (i + 1) + "@example.test",
    address: "Số " + (10 + i) + " đường Mẫu, " + city,
    shipping:
      i % 3 === 0
        ? "Số " + (10 + i) + " đường Mẫu, " + city
        : i % 10 === 8
          ? undefined
          : "Kho mẫu " + (i + 1) + ", " + city,
    terms: payTerms[i % 3],
    parent: i in parents ? code(parents[i]) : undefined,
    tags: i % 9 === 0 ? [tagColors[(i / 9) % 4]] : undefined,
  };
}
