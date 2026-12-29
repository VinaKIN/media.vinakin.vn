import { useState } from "react";
import {
  filledPlaces,
  Places,
  placesOf,
  RecordFields,
  useReadFields,
  useTwinGuard,
  Words,
} from "../../../shared/record/RecordFields";
import { fullAddress } from "../../../shared/data/logic/entry";
import { Drafted, FormError, useKept } from "../../../shared/ui/form";
import { parseCustomer } from "../../../lib/crm/customer-demo";
import { reps } from "../../../lib/crm/presentation";
import { type Row } from "../../../lib/crm/sales-model";
import { type Command } from "../../../lib/crm/sales-store";
import { ClientPicker } from "../ClientPicker";
import { Handover } from "../SalesChecks";
import { Dialog, Field, read } from "../SalesUI";
import { useSales } from "../useSales";

// Name, phone and email as the directory accepts them, said under each box.
export function checkPerson(data: Partial<Row>) {
  const ok = parseCustomer({
    name: data.name,
    phone: data.phone,
    email: data.email,
    address: data.address,
    taxId: data.taxId,
  });
  if (!ok.success)
    throw new FormError(
      Object.fromEntries(
        ok.error.issues.map((x) => [String(x.path[0]), x.message]),
      ),
    );
}
// Fields the customer directory keeps itself; the rest goes to the sales copy.
const listed =
  "name phone email contact city address group rep source taxId note";

export function CustomerForm({ r }: { r?: Row }) {
  const [turn, next] = useState(0);
  return (
    <Drafted key={turn} id={"customer:" + (r?.id ?? "new")}>
      <CustomerBody r={r} again={() => next(turn + 1)} />
    </Drafted>
  );
}
function CustomerBody({ r, again }: { r?: Row; again: () => void }) {
  const m = useSales(),
    copied = m.db[m.params.copy],
    source = r ?? (copied?.kind === "customer" ? copied : undefined),
    id = r?.id ?? m.next("customer"),
    readAll = useReadFields("customer"),
    guard = useTwinGuard("customer", r?.id);
  const person = r
    ? m.rows("contact").find((x) => x.customer === r.id && x.main && x.active)
    : undefined;
  const [kept, keep] = useKept(() => ({
    places: placesOf(source),
    brands: source?.brands ?? [],
    tags: source?.tags ?? [],
    parent: source?.parent ?? "",
  }));
  return (
    <Dialog
      title={r ? "Cập nhật khách hàng" : "Thêm khách hàng"}
      wide
      save="Lưu khách hàng"
      again={!r}
      onSave={(f, more) => {
        const data = readAll(f),
          saleId = m.teamOptions && m.leader ? read(f, "rep") : "",
          rep = m.teamOptions ? m.sellerRep ?? r?.rep ?? "" :
            m.leader ? read(f, "rep") || source?.rep || reps[0] : reps[0];
        checkPerson(data);
        guard(data);
        Object.assign(data, { kind: "customer", rep });
        if (f.has("legal")) data.legal = read(f, "legal");
        if (f.has("brands")) data.brands = kept.brands;
        if (f.has("tags")) data.tags = kept.tags;
        if (f.has("parent"))
          // Keep a parent the current role cannot see.
          data.parent =
            kept.parent ||
            (r?.parent && !m.db[r.parent] ? r.parent : undefined);
        if (f.has("placesShown")) {
          data.places = filledPlaces(kept.places);
          if (!data.places.length) data.shipping = "";
        }
        const contact: Partial<Row> | undefined = read(f, "personName")
          ? {
              kind: "contact",
              name: read(f, "personName"),
              position: read(f, "personTitle"),
              phone: read(f, "personPhone"),
              email: read(f, "personEmail"),
            }
          : undefined;
        if (contact) {
          try {
            checkPerson(contact);
          } catch (e) {
            const { phone, email } = (e as FormError).fields ?? {};
            throw new FormError({
              ...(phone && { personPhone: phone }),
              ...(email && { personEmail: email }),
            });
          }
          data.contact = contact.name;
        } else if (!r) data.contact = "";
        if (r) {
          if (saleId && saleId !== r.assignedSaleId) data.assignedSaleId = saleId;
          const cmds: Command[] = [{ id, action: "save", data }];
          if (
            contact &&
            (!person ||
              (["name", "position", "phone", "email"] as const).some(
                (k) => (person[k] ?? "") !== contact[k],
              ))
          )
            cmds.push({
              id: person?.id ?? m.next("contact"),
              action: "save",
              data: { ...contact, customer: id, main: true },
            });
          if (m.run(cmds, "Đã lưu " + id))
            m.set({ view: id, edit: "", from: "", op: "" }, true);
          return;
        }
        const parsed = parseCustomer({
          ...data,
          type: data.group,
          notes: data.note,
        });
        if (!parsed.success) {
          const [first] = parsed.error.issues;
          throw new FormError({ [String(first.path[0])]: first.message });
        }
        const rest = Object.fromEntries(
          Object.entries(data).filter(
            ([k]) => k !== "kind" && !listed.split(" ").includes(k),
          ),
        );
        if (m.addCustomers([parsed.data], rest, { person: contact, saleId })) {
          if (more) again();
          else m.close();
        }
      }}
    >
      {m.leader && r && <Handover row={r} />}
      <RecordFields
        kind="customer"
        row={source}
        self={r?.id}
        slots={{
          legal: (f) => (
            <Field
              name="legal"
              label={f.label}
              required={f.need}
              options={[
                ...new Set([
                  ...m.choices("legal"),
                  ...(source?.legal ? [source.legal] : []),
                ]),
              ]}
              value={source?.legal ?? f.preset}
            />
          ),
          rep: (f) => (
            <Field
              name="rep"
              label={f.label}
              options={m.teamOptions ?? (m.leader ? reps : [reps[0]])}
              required={!!(m.teamOptions && m.leader && r?.assignedSaleId)}
              disabled={!m.leader}
              hint={m.teamOptions && m.leader && !r?.assignedSaleId ?
                "Để trống để giữ khách trong hàng chờ phân công của đội." : undefined}
              value={m.teamOptions ? (m.leader ? r?.assignedSaleId ?? "" : m.teamOptions[0]?.[0]) : source?.rep || reps[0]}
            />
          ),
          parent: (f) => (
            <ClientPicker
              name="parent"
              label={f.label}
              value={kept.parent}
              onPick={(parent) => keep({ ...kept, parent })}
              required={f.need}
              only={(x) => x.id !== id && !x.mergedInto}
              add={false}
            />
          ),
          brands: (f) => (
            <Words
              name="brands"
              label={f.label}
              list="brand"
              value={kept.brands}
              onChange={(brands) => keep({ ...kept, brands })}
            />
          ),
          tags: (f) => (
            <Words
              name="tags"
              label={f.label}
              list="tag"
              value={kept.tags}
              onChange={(tags) => keep({ ...kept, tags })}
            />
          ),
          places: () => (
            <>
              <input type="hidden" name="placesShown" value="1" />
              <Places
                value={kept.places}
                onChange={(places) => keep({ ...kept, places })}
              />
            </>
          ),
          person: (f) => (
            <>
              <Field
                name="personName"
                label="Người liên hệ"
                value={person?.name ?? source?.contact}
                required={f.need}
              />
              <Field
                name="personTitle"
                label="Chức danh"
                value={person?.position}
              />
              <Field
                name="personPhone"
                type="tel"
                label="Điện thoại liên hệ"
                value={person?.phone}
              />
              <Field
                name="personEmail"
                type="email"
                label="Email liên hệ"
                value={person?.email}
              />
            </>
          ),
        }}
      />
    </Dialog>
  );
}
export const placeText = (x: { address: string; ward: string; city: string }) =>
  fullAddress(x.address, x.ward, x.city);

export function ContactForm({ r }: { r?: Row }) {
  const [turn, next] = useState(0);
  return <ContactBody key={turn} r={r} again={() => next(turn + 1)} />;
}
function ContactBody({ r, again }: { r?: Row; again: () => void }) {
  const m = useSales(),
    from = m.db[m.params.from],
    copied = m.db[m.params.copy],
    source = r ?? (copied?.kind === "contact" ? copied : undefined),
    [customer, pick] = useState(
      source?.customer ??
        (from?.kind === "customer" ? from.id : from?.customer) ??
        "",
    ),
    id = r?.id ?? m.next("contact"),
    readAll = useReadFields("contact"),
    guard = useTwinGuard("contact", r?.id);
  return (
    <Dialog
      title={r ? "Cập nhật liên hệ" : "Thêm liên hệ"}
      again={!r}
      onSave={(f, more) => {
        const data = readAll(f);
        checkPerson(data);
        guard(data);
        if (
          !m.run(
            {
              id,
              action: "save",
              data: { ...data, kind: "contact", customer },
            },
            "Đã lưu " + id,
          )
        )
          return;
        if (more) again();
        else m.set({ view: id, edit: "", from: "", op: "" }, true);
      }}
    >
      <RecordFields
        kind="contact"
        row={source}
        self={r?.id}
        slots={{
          customer: () => (
            <ClientPicker
              name="customer"
              value={customer}
              onPick={pick}
              required
              disabled={!!r}
            />
          ),
        }}
      />
    </Dialog>
  );
}
