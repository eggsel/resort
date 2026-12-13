const { SUPABASE_URL, SUPABASE_ANON_KEY, RESERVATION_FEE, CURRENCY = "USD" } = window.CONFIG;
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, storageKey: "public-site" } });
const $ = (s) => document.querySelector(s);
const esc = (t = "") => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICONS = {
  leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l7-7"/>',
  sail: '<path d="M12 3v13M12 3l6 11h-6M4 19h16l-2 2H6z"/>',
  fork: '<path d="M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M17 3c-2 2-2 6 0 8v10"/>'
};

async function loadExperiences() {
  const { data, error } = await db.from("experiences").select("*").order("created_at");
  if (error) { $("#experience-list").textContent = "Experiences could not load. Refresh to try again."; return console.error(error); }
  $("#experience-list").innerHTML = data.map((e) => `
    <article class="card">
      <svg viewBox="0 0 24 24">${ICONS[e.icon_name] || ICONS.leaf}</svg>
      <h3>${esc(e.title)}</h3><p>${esc(e.description)}</p>
    </article>`).join("");
}

async function loadVillas() {
  const { data, error } = await db.from("villas").select("*").order("created_at");
  if (error) { $("#villa-select").innerHTML = "<option value=''>Could not load villas</option>"; $("#villa-list").textContent = "Villas could not load. Refresh to try again."; return console.error(error); }
  $("#villa-list").innerHTML = data.map((v) => `
    <article class="villa">
      <img src="${esc(v.image_url)}" alt="${esc(v.name)}" loading="lazy">
      <h3>${esc(v.name)}</h3><p>${esc(v.tagline)}</p>
      <p>${v.bedroom_count} bedroom(s), up to ${v.capacity_guests} guests</p>
      <p>${esc((v.amenities || []).join(", "))}</p>
      <button type="button" class="pick" data-id="${v.id}">Book this villa</button>
    </article>`).join("");
  $("#villa-select").innerHTML = "<option value=''>Select a villa</option>" +
    data.map((v) => `<option value="${v.id}" data-cap="${v.capacity_guests}">${esc(v.name)}</option>`).join("");
}

function setMsg(text, type = "") { const m = $("#msg"); m.textContent = text; m.className = "center " + type; }

async function submitBooking(e) {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f));
  if (!f.checkValidity()) return f.reportValidity();
  if (v.check_out_date <= v.check_in_date) return setMsg("Check-out must be after check-in.", "err");
  const cap = +$("#villa-select").selectedOptions[0].dataset.cap;
  if (+v.guest_count > cap) return setMsg(`This villa sleeps up to ${cap} guests.`, "err");
  if (v.website) return; // honeypot: only bots fill this hidden field

  const btn = f.querySelector(".submit"); btn.disabled = true; setMsg("Securing your stay…");
  try {
    // One database function saves guest, reservation and payment together, or nothing.
    const { data: ref, error } = await db.rpc("create_reservation", { p: v });
    if (error) throw error;
    f.reset(); $("#fee").value = fmt(RESERVATION_FEE); $("#nights").textContent = "";
    setMsg(`Reservation received. Your reference is ${ref}. Save it for follow-up.`, "ok");
  } catch (err) {
    console.error(err);
    // P0001 = a message written for guests inside the database function
    setMsg(err.code === "P0001" ? err.message : "Your reservation was not saved. Check your connection and try again.", "err");
  } finally { btn.disabled = false; }
}

const fmt = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY }).format(n);
$("#fee").value = fmt(RESERVATION_FEE);
$("#year").textContent = new Date().getFullYear();

// Local dates (toISOString would give yesterday's date in the early morning in Asia)
const ymd = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const inDate = $("[name=check_in_date]"), outDate = $("[name=check_out_date]");
inDate.min = ymd(new Date());
outDate.min = ymd(new Date(Date.now() + 864e5));
function updateNights() {
  if (inDate.value) outDate.min = ymd(new Date(Date.parse(inDate.value) + 864e5));
  const n = (Date.parse(outDate.value) - Date.parse(inDate.value)) / 864e5;
  $("#nights").textContent = n > 0 ? `${n} night${n > 1 ? "s" : ""}` : "";
}
inDate.addEventListener("change", updateNights);
outDate.addEventListener("change", updateNights);

$("#villa-list").addEventListener("click", (e) => {
  const b = e.target.closest(".pick"); if (!b) return;
  $("#villa-select").value = b.dataset.id;
  $("#reserve").scrollIntoView();
});

const nav = $(".nav"), menu = $(".menu");
const solid = () => nav.classList.toggle("solid", scrollY > 60);
addEventListener("scroll", solid, { passive: true }); solid();
const setMenu = (open) => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", open); };
menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
$("#links").addEventListener("click", () => setMenu(false));

$("#booking").addEventListener("submit", submitBooking);
loadExperiences(); loadVillas();
