import examples from "../preview/examples.json";

// The catalog, payslip and guided tour share one set of public examples.
export const rows = [...examples.company, ...examples.available].map((row) => [
  row.id, row.name, row.source, row.type, row.nature, row.unit, row.f,
]);
export const lines = examples.slip.map(({ label, mapping }) => [label, mapping]);
