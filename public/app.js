const $ = (id) => document.getElementById(id);
const samples = {
  "Tap and boiler": "hi mate, tap in kitchen leaking again, also can u look at the boiler? im in M20, home after 4 most days. Sarah",
  "Burst pipe": "URGENT burst pipe under the sink, water everywhere!! M14 5TP. Tom",
  "Not on price list": "Hello, how much to move a shower to the other wall? We're in SK4. Priya",
  "Smells of gas": "hi I can smell gas near the cooker, can you come today? Dan",
};
let customer = 1;
let editing = null;
let state = { messages: [], drafts: [], bookings: [] };

function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
function button(text, action, className = "") {
  const node = el("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}
function field(text, input) {
  const label = el("label", text);
  label.append(input);
  return label;
}

async function call(path, data) {
  document.body.classList.toggle("busy", true);
  $("compose").querySelector("button").disabled = true;
  $("error").textContent = "";
  try {
    const res = await fetch(path, data && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error);
    state = result;
    render();
    return true;
  } catch (error) {
    $("error").textContent = error instanceof TypeError ? "Can't reach the app. Check that it is still running." : error.message;
    return false;
  } finally {
    document.body.classList.toggle("busy", false);
    $("compose").querySelector("button").disabled = false;
  }
}

function editForm(draft) {
  const form = el("form");
  const price = (value) => Object.assign(document.createElement("input"), { type: "number", min: 1, step: 1, required: true, value: value ?? "" });
  const min = price(draft.min), max = price(draft.max), slot = el("select"), note = document.createElement("input");
  slot.append(new Option("Ask the customer", ""), ...draft.options.map((o) => new Option(o.label, o.value)));
  slot.value = draft.slot?.value ?? "";
  note.value = draft.note;
  note.maxLength = 300;
  const pair = el("div", "", "pair");
  pair.append(field("From (£)", min), field("To (£)", max));
  const actions = el("div", "", "actions");
  actions.append(el("button", "Save changes"), button("Cancel", () => { editing = null; render(); }, "quiet"));
  form.append(pair, field("Time", slot), field("Extra note", note), actions);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const saved = await call(`/api/drafts/${draft.id}/edit`, { min: min.valueAsNumber, max: max.valueAsNumber, slotStart: slot.value || null, note: note.value });
    if (saved) { editing = null; render(); }
  });
  return form;
}

function card(draft) {
  const node = el("article", "", "draft");
  node.append(el("h3", [draft.name ?? "New customer", draft.postcode].filter(Boolean).join(", ")));
  if (draft.gasSmell) node.append(el("p", "Possible gas leak. Send the safety reply now.", "alert"));
  else if (draft.urgent) node.append(el("p", "Urgent", "alert"));
  node.append(el("p", draft.services.join(", ") || "Not on your price list"));
  if (!draft.gasSmell) {
    node.append(el("p", draft.min === null ? "Needs your price" : `£${draft.min} to £${draft.max}`, "price"));
    node.append(el("p", draft.slot?.label ?? "No matching free time", "soft"));
  }
  if (draft.unlistedWork && draft.services.length) node.append(el("p", "They also want work that is not on your price list. Check the price.", "alert"));
  if (draft.readBy === "backup") node.append(el("p", "AI was unavailable, so this was read with basic rules. Check it carefully.", "alert"));
  if (draft.status === "sent") { node.append(el("p", "Sent. Waiting for the customer.", "soft")); return node; }
  if (editing === draft.id) { node.append(editForm(draft)); return node; }
  node.append(el("p", draft.reply, "reply"));
  const actions = el("div", "", "actions");
  const send = button("Send", () => call(`/api/drafts/${draft.id}/send`, {}));
  send.disabled = draft.min === null && !draft.gasSmell;
  actions.append(send);
  if (!draft.gasSmell) actions.append(button(draft.min === null ? "Add price" : "Edit", () => { editing = draft.id; render(); }, "quiet"));
  actions.append(button("Reject", () => call(`/api/drafts/${draft.id}/reject`, {}), "quiet"));
  node.append(actions);
  return node;
}

function render() {
  $("customer-title").textContent = `Customer ${customer}`;
  const mine = state.messages.filter((m) => m.sender === String(customer));
  $("chat").replaceChildren(...mine.map((m) => el("p", m.text, m.from)));
  $("chat").scrollTop = $("chat").scrollHeight;
  const open = state.drafts.filter((d) => d.status === "pending" || d.status === "sent").reverse();
  $("drafts").replaceChildren(...(open.length ? open.map(card) : [el("p", "No enquiries waiting.", "soft")]));
  $("bookings").replaceChildren(...state.bookings.map((b) => {
    const item = el("li", b.title);
    item.append(el("span", b.when));
    return item;
  }));
}

for (const [name, text] of Object.entries(samples)) {
  $("samples").append(button(name, () => { $("text").value = text; $("text").focus(); }, "quiet"));
}
$("compose").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (await call("/api/messages", { sender: String(customer), text: $("text").value })) $("text").value = "";
});
$("next").addEventListener("click", () => { customer++; render(); $("text").focus(); });
$("reset").addEventListener("click", async () => { if (await call("/api/reset", {})) { customer = 1; editing = null; render(); } });
call("/api/state");
