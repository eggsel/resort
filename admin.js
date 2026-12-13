const { SUPABASE_URL, SUPABASE_ANON_KEY, CURRENCY = "USD" } = window.CONFIG;
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY }).format(n);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const full = (c) => c ? `${c.first_name} ${c.last_name}` : "";

// fields: [column, label, input type]
const TABS = {
  dashboard: { title: "Dashboard" },
  reservations: { title: "Bookings", select: "*, customers(*), villas(name), payments(*)",
    cols: { Guest: (r) => full(r.customers), Villa: (r) => r.villas?.name, "Check-in": (r) => r.check_in_date, "Check-out": (r) => r.check_out_date, Guests: (r) => r.guest_count, Reference: (r) => r.payments[0]?.transaction_ref, Status: (r) => r.status },
    fields: [["check_in_date", "Check-in", "date"], ["check_out_date", "Check-out", "date"], ["guest_count", "Guests", "number"], ["cottage_option", "Cottage option"]],
    actions: [["confirmed", "Confirm"], ["completed", "Complete"], ["cancelled", "Cancel booking"]] },
  customers: { title: "Guests",
    cols: { Name: full, Email: (r) => r.email, Phone: (r) => r.phone_number, Address: (r) => r.home_address },
    fields: [["first_name", "First name"], ["last_name", "Last name"], ["email", "Email", "email"], ["phone_number", "Phone"], ["home_address", "Address"]] },
  payments: { title: "Payments", select: "*, reservations(customers(first_name,last_name))",
    cols: { Guest: (r) => full(r.reservations?.customers), Reference: (r) => r.transaction_ref, Method: (r) => r.payment_method, Amount: (r) => money(r.amount), Status: (r) => r.status },
    actions: [["paid", "Mark paid"], ["refunded", "Mark refunded"]] },
  supplies: { title: "Supplies", add: true,
    cols: { Item: (r) => r.name, Category: (r) => r.category, Stock: (r) => `${r.quantity} ${r.unit || ""}`, "Reorder at": (r) => r.reorder_level, Level: (r) => +r.quantity <= +r.reorder_level ? "Low stock" : "OK", Notes: (r) => r.notes },
    fields: [["name", "Item"], ["category", "Category"], ["quantity", "Quantity", "number"], ["unit", "Unit"], ["reorder_level", "Reorder at", "number"], ["notes", "Notes"]] },
  villas: { title: "Villas", add: true,
    cols: { Name: (r) => r.name, Capacity: (r) => r.capacity_guests, Bedrooms: (r) => r.bedroom_count, Amenities: (r) => (r.amenities || []).join(", ") },
    fields: [["name", "Name"], ["tagline", "Tagline"], ["capacity_guests", "Capacity", "number"], ["bedroom_count", "Bedrooms", "number"], ["amenities", "Amenities (comma separated)", "list"], ["image_url", "Image URL", "url"]] },
  experiences: { title: "Experiences", add: true,
    cols: { Title: (r) => r.title, Description: (r) => r.description, Icon: (r) => r.icon_name },
    fields: [["title", "Title"], ["description", "Description"], ["icon_name", "Icon (leaf, sail or fork)"]] }
};
const REQUIRED = ["name", "title", "first_name", "last_name", "email", "phone_number", "check_in_date", "check_out_date", "guest_count", "capacity_guests", "bedroom_count", "quantity", "reorder_level"];
let tab = "dashboard", rows = [];
const note = (t) => ($("#note").textContent = t);

async function fetchRows(name) {
  const { data, error } = await db.from(name).select(TABS[name].select || "*").order(name === "payments" ? "id" : "created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function show(name) {
  tab = name; const t = TABS[name];
  $("#title").textContent = t.title; $("#add").hidden = !t.add; $("#search").hidden = name === "dashboard"; $("#search").value = "";
  document.querySelectorAll("#tabs button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.tab === name));
  note(""); $("#view").textContent = "Loading…";
  try {
    if (name === "dashboard") return await dashboard();
    const data = await fetchRows(name);
    if (tab === name) { rows = data; table(); }
  } catch (e) { $("#view").textContent = ""; note("Could not load: " + e.message); }
}

function table() {
  const t = TABS[tab], q = $("#search").value.toLowerCase();
  const html = rows.map((r) => {
    const cells = Object.values(t.cols).map((f) => f(r));
    if (!cells.join(" ").toLowerCase().includes(q)) return "";
    const buttons = (t.actions || []).map(([s, l]) => r.status === s ? "" : `<button data-status="${s}" data-id="${r.id}">${l}</button>`).join("") +
      (t.fields ? `<button data-edit="${r.id}">Edit</button>` : "") + (tab === "payments" ? "" : `<button data-del="${r.id}">Delete</button>`);
    return `<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join("")}<td>${buttons}</td></tr>`;
  }).join("");
  $("#view").innerHTML = html ? `<div class="wrap"><table><tr>${Object.keys(t.cols).map((h) => `<th>${h}</th>`).join("")}<th>Actions</th></tr>${html}</table></div>` : "<p>Nothing to show.</p>";
}

function bars(title, totals, label = (n) => n) {
  const entries = Object.entries(totals), max = Math.max(1, ...entries.map((e) => e[1]));
  return `<h3>${title}</h3><div class="chart">${entries.map(([k, v]) => `<span>${esc(k)}</span><meter max="${max}" value="${v}"></meter><span>${label(v)}</span>`).join("") || "No data yet"}</div>`;
}

async function dashboard() {
  const [res, pay, sup] = await Promise.all(["reservations", "payments", "supplies"].map(fetchRows));
  if (tab !== "dashboard") return;
  const d = today(), live = res.filter((r) => r.status !== "cancelled"), paid = pay.filter((p) => p.status === "paid");
  const next = live.filter((r) => r.check_in_date >= d).sort((a, b) => a.check_in_date.localeCompare(b.check_in_date));
  const stats = [
    ["Pending bookings", res.filter((r) => r.status === "pending").length, "reservations"],
    ["Upcoming check-ins", next.length, "reservations"],
    ["Guests staying today", live.filter((r) => r.status === "confirmed" && r.check_in_date <= d && r.check_out_date > d).reduce((s, r) => s + r.guest_count, 0), "reservations"],
    ["Fees collected", money(paid.reduce((s, p) => s + +p.amount, 0)), "payments"],
    ["Low-stock supplies", sup.filter((s) => +s.quantity <= +s.reorder_level).length, "supplies"]];
  const count = (list, key, val = () => 1) => list.reduce((o, x) => ((o[key(x)] = (o[key(x)] || 0) + val(x)), o), {});
  $("#view").innerHTML = `<div class="stats">${stats.map(([l, v, go]) => `<button data-go="${go}"><b>${v}</b>${l}</button>`).join("")}</div>` +
    bars("Bookings by villa", count(live, (r) => r.villas?.name)) +
    bars("Fees collected by month", count([...paid].filter((p) => p.paid_at).sort((a, b) => a.paid_at.localeCompare(b.paid_at)), (p) => p.paid_at.slice(0, 7), (p) => +p.amount), money) +
    `<h3>Next arrivals</h3>` + (next.slice(0, 5).map((r) => `<p>${r.check_in_date}: ${esc(full(r.customers))}, ${esc(r.villas?.name)} (${r.status})</p>`).join("") || "<p>No upcoming arrivals.</p>");
}

function edit(row) {
  const t = TABS[tab];
  $("#fields").innerHTML = t.fields.map(([k, l, type = "text"]) => `<label>${l}<input name="${k}" type="${type === "list" ? "text" : type}" ${type === "number" ? 'min="0" step="any"' : ""} ${REQUIRED.includes(k) ? "required" : ""} value="${esc(type === "list" ? (row?.[k] || []).join(", ") : row?.[k])}"></label>`).join("");
  const dlg = $("#editor"); dlg.returnValue = "";
  dlg.onclose = async () => {
    if (dlg.returnValue !== "save") return;
    const v = Object.fromEntries(new FormData(dlg.querySelector("form")));
    t.fields.forEach(([k, , type]) => {
      if (type === "list") v[k] = v[k].split(",").map((s) => s.trim()).filter(Boolean);
      else if (v[k] === "") v[k] = null;
    });
    await save(row ? db.from(tab).update(v).eq("id", row.id) : db.from(tab).insert(v));
  };
  dlg.showModal();
}

async function save(query) {
  const { data, error } = await query.select();
  if (error || !data.length) return note("Not saved: " + (error?.message || "no permission"));
  show(tab);
}

$("#view").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const { go, edit: id, del, status } = b.dataset;
  if (go) show(go);
  if (id) edit(rows.find((r) => r.id === id));
  if (del && confirm(tab === "customers" ? "Delete this guest and all their bookings and payments?" : "Delete this record?")) save(db.from(tab).delete().eq("id", del));
  if (status) {
    const change = { status };
    if (status === "paid") change.paid_at = new Date().toISOString();
    save(db.from(tab).update(change).eq("id", b.dataset.id));
  }
});
$("#add").onclick = () => edit();
$("#search").oninput = table;
$("#tabs").innerHTML = Object.entries(TABS).map(([k, t]) => `<button data-tab="${k}">${t.title}</button>`).join("");
$("#tabs").onclick = (e) => e.target.dataset.tab && show(e.target.dataset.tab);

async function enter() {
  const { data: { session } } = await db.auth.getSession();
  let ok = false;
  if (session) {
    ok = (await db.rpc("is_admin")).data === true;
    if (!ok) { await db.auth.signOut(); $("#login-msg").textContent = "This account is not an admin."; }
  }
  $("#login").hidden = ok; $("#app").hidden = !ok;
  if (ok) show("dashboard");
}
$("#login").onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword(Object.fromEntries(new FormData(e.target)));
  if (error) return ($("#login-msg").textContent = error.message);
  e.target.reset(); $("#login-msg").textContent = ""; enter();
};
$("#out").onclick = async () => { await db.auth.signOut(); location.reload(); };
enter();
