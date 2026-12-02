import { walletController } from "./wallet.js";
const $ = (id) => document.getElementById(id);
const number = new Intl.NumberFormat("id-ID");
const format = (value) => number.format(BigInt(value));
const weight = (value) => value === "0" ? "—" : `${format(value)} kg`;
const stages = { Created: "Dibuat", InTransit: "Dalam perjalanan", Received: "Diterima", Treated: "Diolah" };
const roles = { generator: "Pabrik penghasil", oracle: "Oracle timbangan", transporter: "Pengangkut",
  processor: "Pengolah", auditor: "Auditor", regulator: "Regulator" };
const events = { ManifestCreated: "Manifest dibuat", WeightRecorded: "Berat dicatat",
  StatusChanged: "Status berubah", AnomalyDetected: "Anomali terdeteksi", ManuallyFlagged: "Ditandai auditor",
  FlagResolved: "Flag diselesaikan", TreatmentRecorded: "Pengolahan dicatat" };
const actions = {
  register: ["Daftarkan peran", ["targetRole", "address"]],
  create: ["Buat manifest", ["transporter", "processor", "wasteCode", "kg", "file"]],
  "pickup-weight": ["Catat berat pengambilan", ["kg", "file"]],
  pickup: ["Konfirmasi pengambilan", []],
  "received-weight": ["Catat berat penerimaan", ["kg"]],
  receive: ["Konfirmasi penerimaan", []],
  treat: ["Selesaikan pengolahan", ["file"]],
  resolve: ["Selesaikan flag", ["file"]],
};
const fileLabels = { create: "Dokumen manifest", "pickup-weight": "Bukti segel", treat: "Bukti pengolahan", resolve: "Catatan auditor" };
let network;
let current;
let busy = false;
let selection = 0;
let refreshing = false;
let guide;
let auditRows = [];
let receiptManifestId;
const wallet = walletController(api, walletChanged);
const sampleDocument = "ChainWaste - dokumen demonstrasi manifest B3";

async function api(path, data) {
  const response = await fetch(path, data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error), { code: payload.code });
  return payload;
}

function feedback(message, bad = false) {
  $("feedback").hidden = !message;
  if (bad && message) $("feedback").scrollIntoView({ block: "nearest" });
  $("feedback").textContent = message;
  $("feedback").classList.toggle("bad", bad);
}

function renderNetwork(state) {
  const health = state?.health ?? "offline";
  const connection = $("connection");
  connection.textContent = {
    online: `Besu lokal  ·  Blok ${state?.height ? format(state.height) : "—"}  ↗`,
    partial: "RPC terhubung · data belum lengkap",
    offline: "RPC Besu tidak terhubung",
  }[health];
  connection.classList.toggle("bad", health !== "online");
  $("validators").textContent = state?.validators?.length ?? "—";
  $("height").textContent = state?.height != null ? format(state.height) : "—";
  $("chain").textContent = state?.height != null ? state.chainId : "—";
  $("count").textContent = state?.count != null ? format(state.count) : "—";
  $("open-network").disabled = !state?.validators;
  $("open-recent").disabled = state?.count == null || state.count === "0";

  $("network-detail").textContent = "Alamat berikut adalah anggota set validator di blockchain. Status proses tiap node dapat dilihat di Docker.";
  $("validator-list").replaceChildren(...(state?.validators ?? []).map((address) => element("li", address)));
  $("submit-action").disabled = busy || health !== "online";
}

async function refreshNetwork() {
  if (refreshing) return;
  refreshing = true;
  try {
    const initial = !network;
    network = await api("/api/state");
    renderNetwork(network);
    if (initial) renderRole();
    if (network.count && network.count !== "0" && !current && !selection && !guide) {
      await selectManifest(network.count, true);
    }
  } catch {
    renderNetwork(null);
    if (!network) renderRole();
  } finally {
    refreshing = false;
  }
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function wasteLabel(code) {
  const bytes = code.slice(2).match(/.{2}/g).map((hex) => parseInt(hex, 16));
  return new TextDecoder().decode(Uint8Array.from(bytes)).replace(/\0+$/, "");
}

function renderManifest(item) {
  $("actors").hidden = false;
  $("actors").open = item.status === "Treated";
  $("parties").replaceChildren(...["generator", "transporter", "processor"].flatMap(key => [
    element("dt", roles[key]), element("dd", item[key]),
  ]));
  $("manifest-empty").hidden = true;
  $("manifest").hidden = false;
  $("manifest-id").textContent = `Manifest #${item.id}`;
  $("waste").textContent = wasteLabel(item.wasteCode);
  $("policy").hidden = !item.flagged || item.status !== "Received";
  $("policy-result").hidden = true;
  $("status").textContent = stages[item.status] ?? item.status;
  $("status").classList.toggle("bad", item.flagged);
  const names = Object.keys(stages);
  $("timeline").replaceChildren(...names.map((name, index) => {
    const step = element("li", stages[name], index <= names.indexOf(item.status) ? "complete" : "");
    if (name === item.status) step.setAttribute("aria-current", "step");
    return step;
  }));
  $("declared").textContent = weight(item.declaredWeightKg);
  $("pickup").textContent = weight(item.pickupWeightKg);
  $("received").textContent = weight(item.receivedWeightKg);
  const pickup = Number(item.pickupWeightKg);
  const received = Number(item.receivedWeightKg);
  const compared = ["Received", "Treated"].includes(item.status);
  const delta = pickup && received ? Math.abs(received - pickup) / pickup * 100 : 0;
  const percent = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
  const maxWeight = Math.max(Number(item.declaredWeightKg), pickup, received, 1);
  for (const [name, value] of Object.entries({ declared: Number(item.declaredWeightKg), pickup, received })) {
    $(`${name}-bar`).max = maxWeight;
    $(`${name}-bar`).value = value;
  }
  $("tolerance").textContent = `Toleransi ${percent.format(Number(item.toleranceBps) / 100)}%`;
  $("received-bar").classList.toggle("alert", compared && delta > Number(item.toleranceBps) / 100);
  $("anomaly").hidden = !item.flagged && !compared;
  $("anomaly").textContent = item.flagged
    ? `Pengolahan tertahan.${compared ? ` Selisih ${percent.format(delta)}%.` : ""} Auditor perlu menutup flag.`
    : `Selisih ${percent.format(delta)}% · ${delta > Number(item.toleranceBps) / 100 ? "flag telah diselesaikan" : "dalam toleransi"}.`;
  $("anomaly").classList.toggle("bad", item.flagged);
}

const flagEvents = new Set(["AnomalyDetected", "FlagResolved", "ManuallyFlagged"]);
const milestoneEvents = new Set(["ManifestCreated", "StatusChanged", "TreatmentRecorded"]);

function renderAudit() {
  const filter = $("audit-filter").value;
  const filtered = auditRows.filter(({ name }) =>
    filter === "all" || (filter === "flags" ? flagEvents : milestoneEvents).has(name));
  $("audit-count").textContent = auditRows.length ? `${filtered.length}/${auditRows.length}` : "";
  $("audit").replaceChildren(...(filtered.length ? filtered.map((row) => {
    const li = element("li");
    if (flagEvents.has(row.name)) li.dataset.kind = "flags";
    const actor = Object.entries(network?.actors ?? {}).find(([, address]) =>
      address.toLowerCase() === row.actor.toLowerCase());
    const date = new Date(row.at).toLocaleString("id-ID");
    li.append(element("strong", events[row.name] ?? row.name),
      element("small", `Blok ${format(row.block)} · ${date}`),
      element("code", actor ? `${roles[actor[0]]} · ${row.actor}` : row.actor),
      element("code", row.hash));
    return li;
  }) : [element("li", current ? "Tidak ada event untuk filter ini." : "Buka manifest untuk melihat event.", "empty")]));
}

async function refreshAudit(id) {
  const rows = await api(`/api/manifests/${id}/audit`);
  if (current?.id !== id) return;
  auditRows = rows;
  renderAudit();
}

async function selectManifest(id, preserveIndependentForm = false) {
  const request = ++selection;
  try {
    const item = await api(`/api/manifests/${encodeURIComponent(id)}`);
    if (request !== selection) return;
    if (item.id !== current?.id) {
      $("audit-filter").value = "all";
      $("verify-file").value = "";
    }
    current = item;
    $("context").textContent = `#${item.id}   /   ${wasteLabel(item.wasteCode)}   ·   ${stages[item.status]}`;
    if (!wallet.state && !guide && (!preserveIndependentForm || !editing)) {
      $("role").value = suggestedRole();
      renderRole();
    }
    if (receiptManifestId !== item.id) $("receipt").hidden = true;
    $("lookup-id").value = item.id;
    $("verification").hidden = true;
    $("verify-submit").disabled = false;
    $("refresh-audit").disabled = false;
    renderManifest(item);
    if (!preserveIndependentForm || !["generator", "regulator"].includes($("role").value)) renderRole();
    renderGuide();
    auditRows = [];
    $("audit-count").textContent = "";
    $("audit").replaceChildren(element("li", "Memuat event…", "empty"));
    await refreshAudit(item.id);
  } catch (error) {
    if (request === selection) {
      feedback(error.message, true);
      if (current?.id === id && auditRows.length === 0) {
        $("audit").replaceChildren(element("li", "Jejak audit gagal dimuat.", "empty"));
      }
    }
  }
}

function available(role) {
  if (role === "regulator") return ["register"];
  if (role === "generator") return ["create"];
  if (!current) return [];
  if (role === "auditor") return current.flagged ? ["resolve"] : [];
  if (current.flagged) return [];
  if (role === "oracle" && current.status === "Created" && current.pickupWeightKg === "0") return ["pickup-weight"];
  if (role === "oracle" && current.status === "InTransit" && current.receivedWeightKg === "0") return ["received-weight"];
  if (role === "transporter" && current.status === "Created" && current.pickupWeightKg !== "0") return ["pickup"];
  if (role === "processor" && current.status === "InTransit" && current.receivedWeightKg !== "0") return ["receive"];
  if (role === "processor" && current.status === "Received") return ["treat"];
  return [];
}

function renderRole() {
  const role = $("role").value;
  const active = wallet.state;
  const address = active ? active.address : network?.actors[role];
  $("signer").textContent = active ? "Penanda tangan · MetaMask" : "Akun demo · ditandatangani server lokal";
  $("address").textContent = address ? `${address.slice(0, 8)}…${address.slice(-4)}` : "";
  $("address").title = address ?? "";
  const assigned = ["transporter", "processor"].includes(role) && current?.[role];
  const reason = guide && ![role, "verify"].includes(nextStep()[2])
    ? "Ikuti langkah di panel panduan atau tutup panduan dengan × untuk memilih tindakan lain."
    : active && !active.roles.includes(role)
    ? active.message || "Wallet belum memiliki peran ini. Ganti akun MetaMask atau pilih akun demo melalui tombol wallet."
    : assigned && address?.toLowerCase() !== assigned.toLowerCase()
      ? "Manifest ditugaskan ke alamat lain: " + assigned : "";
  const availableActions = network && !reason ? available(role) : [];
  $("action-title").textContent = availableActions.length ? actions[availableActions[0]][0] : "Tindakan akun";
  $("action-hint").textContent = availableActions[0] === "create"
    ? "Transaksi ini membuat ID baru. Manifest yang sedang dibuka tetap tersimpan."
    : availableActions[0] === "register" ? "Peran diberikan kepada alamat publik yang kamu masukkan."
    : current ? "Untuk manifest #" + current.id : "";
  $("action-form").hidden = !availableActions.length;
  $("action-help").hidden = !!availableActions.length;
  $("action-help").textContent = reason || (current?.flagged
    ? "Pilih Auditor untuk menutup flag."
    : current?.status === "Treated" ? "Manifest selesai. Buka jejak audit atau verifikasi dokumennya."
    : `Lanjutkan dengan ${roles[suggestedRole()]}.`);
  $("action").replaceChildren(...availableActions.map((action) => {
    const option = element("option", actions[action][0]);
    option.value = action;
    return option;
  }));
  $("action").value = availableActions[0] ?? "";
  renderFields();
}

function renderFields() {
  const action = $("action").value;
  const fields = {
    transporter: ["Alamat pengangkut", "text", network?.actors.transporter],
    processor: ["Alamat pengolah", "text", network?.actors.processor],
    wasteCode: ["Kode limbah", "text", "B3-DEMO"],
    kg: ["Berat (kg)", "number", action === "received-weight" ? (guide?.id === current?.id && guide?.mode === "anomaly" ? "1000" : "9800") : "10000"],
    file: [fileLabels[action], "file", ""],
    address: ["Alamat wallet", "text", ""],
    targetRole: ["Peran tujuan", "select", ""],
  };
  $("fields").replaceChildren(...(actions[action]?.[1] ?? []).flatMap((name) => {
    const [title, type, initial] = fields[name];
    const label = element("label", title);
    label.htmlFor = `field-${name}`;
    const control = element(type === "select" ? "select" : "input");
    control.id = label.htmlFor;
    control.name = name;
    control.required = true;
    if (type === "select") {
      for (const [value, title] of Object.entries(roles).filter(([key]) => key !== "regulator")) {
        const option = element("option", title);
        option.value = value;
        control.append(option);
      }
    } else {
      control.type = type;
      control.value = initial ?? "";
    }
    if (type === "number") { control.min = 1; control.max = 100000; control.step = 1; }
    return [label, control];
  }));
  $("submit-action").textContent = wallet.state ? "Konfirmasi di MetaMask" : "Kirim transaksi demo";
  const file = $("field-file");
  if (file && guide && ((!guide.id && action === "create") || guide.id === current?.id)) {
    const sample = element("button", "Pakai berkas demo", "sample-file");
    sample.type = "button";
    sample.addEventListener("click", () => {
      const content = {
        create: sampleDocument,
        "pickup-weight": "Segel uji ChainWaste",
        resolve: "Auditor meninjau perbedaan berat dalam simulasi ChainWaste.",
        treat: "Pengolahan selesai dalam simulasi ChainWaste.",
      }[action];
      const transfer = new DataTransfer();
      transfer.items.add(new File([content], `chainwaste-${action}.txt`, { type: "text/plain" }));
      file.files = transfer.files;
    });
    $("fields").append(sample);
  }
}

function nextStep() {
  if (!guide.id) return ["Pabrik membuat manifest", "Pilih berkas demo, lalu kirim transaksi pembuatan.", "generator"];
  if (current?.id !== guide.id) return ["Buka manifest demo", "Panduan mengikuti manifest yang dibuat untuk skenario ini.", "manifest"];
  if (current.flagged) return ["Auditor meninjau anomali", "Tunjukkan selisih berat dan flag sebelum auditor mengirim catatan resolusi.", "auditor"];
  if (current.status === "Created" && current.pickupWeightKg === "0") {
    return ["Oracle mencatat pengambilan", "Gunakan 10.000 kg dan berkas segel demo.", "oracle"];
  }
  if (current.status === "Created") return ["Pengangkut menjemput limbah", "Konfirmasi pengambilan untuk mengubah status menjadi Dalam perjalanan.", "transporter"];
  if (current.status === "InTransit" && current.receivedWeightKg === "0") {
    return ["Oracle mencatat penerimaan", `Catat ${guide.mode === "anomaly" ? "1.000" : "9.800"} kg sesuai skenario.`, "oracle"];
  }
  if (current.status === "InTransit") return ["Pengolah menerima limbah", "Konfirmasi penerimaan dan perhatikan apakah kontrak membuka flag.", "processor"];
  if (current.status === "Received") return ["Pengolah mencatat penyelesaian", "Kirim transaksi dengan berkas bukti pengolahan.", "processor"];
  return ["Manifest selesai", "Tunjukkan jejak audit. Gunakan verifikasi untuk membandingkan hash dokumen.", "verify"];
}

function renderGuide() {
  $("guide").hidden = !guide;
  $("verify-demo").hidden = current?.docHash !== network?.sampleHash || !current;
  if (!guide) return;
  const [title, detail, target] = nextStep();
  $("guide-scenario").textContent = guide.mode === "anomaly" ? "Demo anomali berat" : "Demo alur normal";
  $("guide-title").textContent = title;
  $("guide-detail").textContent = detail;
  const total = guide.mode === "anomaly" ? 7 : 6;
  const sameManifest = current?.id === guide.id;
  const completed = !guide.id ? 0 : sameManifest
    ? 1 + Number(current.pickupWeightKg !== "0") + Number(current.status !== "Created")
      + Number(current.receivedWeightKg !== "0") + Number(["Received", "Treated"].includes(current.status))
      + Number(total === 7 && ["Received", "Treated"].includes(current.status) && !current.flagged)
      + Number(current.status === "Treated")
    : null;
  $("guide-progress").textContent = completed === null ? "" : `${completed} / ${total} transaksi`;
  $("guide-next").textContent = target === "verify" ? "Ke verifikasi"
    : target === "manifest" ? "Buka manifest" : `Ke akun ${roles[target]}`;
}

function openActions(role) {
  if (location.hash !== "#manifest-section") history.pushState(null, "", "#manifest-section");
  showPage();
  $("role").value = role;
  renderRole();
  $("actions").scrollIntoView({ block: "nearest" });
  $("role").focus({ preventScroll: true });
}

function startDemo(mode) {
  guide = { mode };
  $("demo-dialog").close();
  renderGuide();
  openActions("generator");
}

$("open-demo").addEventListener("click", () => $("demo-dialog").showModal());
$("open-network").addEventListener("click", () => $("network-dialog").showModal());
$("open-recent").addEventListener("click", async () => {
  const list = $("recent-list");
  list.replaceChildren(element("p", "Memuat manifest…"));
  $("recent-dialog").showModal();
  try {
    const rows = await api("/api/manifests/recent");
    list.replaceChildren(...rows.map((item) => {
      const button = element("button", undefined, "scenario");
      button.type = "button";
      button.append(element("strong", `Manifest #${item.id} · ${wasteLabel(item.wasteCode)}`),
        element("span", `${stages[item.status]} ${item.flagged ? "· Flag terbuka" : ""}`));
      button.addEventListener("click", () => {
        $("recent-dialog").close();
        feedback("");
        selectManifest(item.id);
      });
      return button;
    }));
  } catch (error) {
    list.replaceChildren(element("p", error.message));
  }
});
$("audit-filter").addEventListener("change", renderAudit);
$("check-treatment").addEventListener("click", async () => {
  const id = current?.id;
  if (!id) return;
  const button = $("check-treatment");
  const result = $("policy-result");
  button.disabled = true;
  result.hidden = false;
  result.textContent = "Memeriksa aturan kontrak…";
  try {
    await api("/api/check-treatment", { id });
    if (current?.id === id && !$("policy").hidden) {
      result.textContent = "Kontrak kini mengizinkan pengolahan. Muat ulang manifest untuk melihat status terkini.";
    }
  } catch (error) {
    if (current?.id === id && !$("policy").hidden) {
      result.textContent = error.code === "FlagStillOpen"
        ? "Ditolak oleh smart contract · FlagStillOpen. Simulasi tanpa transaksi."
        : error.message;
    }
  } finally {
    button.disabled = false;
  }
});
$("copy-receipt").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("receipt-hash").textContent);
    $("copy-receipt").textContent = "Hash disalin";
  } catch {
    feedback("Pilih dan salin hash dari receipt.", true);
  }
});
$("demo-normal").addEventListener("click", () => startDemo("normal"));
$("demo-anomaly").addEventListener("click", () => startDemo("anomaly"));
$("end-demo").addEventListener("click", () => { guide = undefined; renderGuide(); renderRole(); });
$("guide-next").addEventListener("click", () => {
  const target = nextStep()[2];
  if (target === "verify") {
    location.hash = "verify-section";
    showPage();
    $("verify-file").focus({ preventScroll: true });
  } else if (target === "manifest") {
    selectManifest(guide.id);
  } else {
    openActions(target);
  }
});

function base64(file) {
  if (file.size > 1_048_576) throw new Error("Batas file 1 MiB.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () => reject(new Error("File tidak bisa dibaca."));
    reader.readAsDataURL(file);
  });
}

$("role").addEventListener("change", renderRole);
$("action").addEventListener("change", renderFields);
$("lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  feedback("");
  selectManifest($("lookup-id").value);
});
$("refresh-audit").addEventListener("click", () => {
  if (current) refreshAudit(current.id).catch((error) => feedback(error.message, true));
});
$("action-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || network?.health !== "online") return;
  const signer = wallet.state;
  const activeGuide = guide;
  const action = $("action").value;
  const role = $("role").value;
  const data = new FormData(event.target);
  const manifestId = current?.id;
  busy = true;
  $("submit-action").disabled = true;
  for (const control of ["role", "open-demo", "guide-next", "end-demo", "wallet-open", "new"]) $(control).disabled = true;
  $("receipt").hidden = true;
  feedback("Mengirim transaksi dan menunggu konfirmasi blok…");
  try {
    const payload = Object.fromEntries(data);
    if (data.has("file")) payload.file = await base64(data.get("file"));
    const input = { ...payload, role, id: manifestId };
    const receipt = signer
      ? await wallet.send(signer, action, input, feedback)
      : await api(`/api/actions/${action}`, input);
    receiptManifestId = receipt.id;
    $("receipt-summary").textContent = `${receipt.id ? `Manifest #${receipt.id} · ` : ""}Blok ${format(receipt.block)} · ${format(receipt.gasUsed)} gas`;
    $("receipt-hash").textContent = receipt.hash;
    $("copy-receipt").textContent = "Salin hash";
    $("receipt").hidden = false;
    feedback(receipt.events.map(({ name }) => events[name] ?? name).join(" · ") || "Transaksi tercatat.");
    if (activeGuide && activeGuide === guide && !activeGuide.id && action === "create") {
      activeGuide.id = receipt.id;

    }
    if (receipt.id) {
      $("audit-filter").value = "all";
      await selectManifest(receipt.id);
      if (guide?.id === receipt.id && current?.id === receipt.id) {
        $("role").value = suggestedRole();
        renderRole();
      }
    }
    await refreshNetwork();
    if (guide && !wallet.state) $("guide").scrollIntoView({ block: "nearest" });
  } catch (error) {
    feedback(error.code === 4001 ? "Transaksi dibatalkan di MetaMask." : error.message, true);
  } finally {
    busy = false;
    for (const control of ["role", "open-demo", "guide-next", "end-demo", "wallet-open", "new"]) $(control).disabled = false;
    $("submit-action").disabled = network?.health !== "online" || $("connection").classList.contains("bad");
  }
});
let verificationRequest = 0;
$("verify-file").onchange = () => {
  verificationRequest++;
  $("verification").hidden = true;
  $("verify-submit").disabled = !current;
};
async function verifyFile(file) {
  const request = ++verificationRequest;
  if (!current || !file) return;
  const id = current.id;
  $("verify-submit").disabled = true;
  $("verification").hidden = true;
  try {
    const result = await api("/api/verify", { id, file: await base64(file) });
    if (current.id !== id || request !== verificationRequest) return;
    $("verification").textContent = `${result.matches ? "Hash cocok" : "Hash berbeda"}\nOn-chain: ${result.expected}\nFile: ${result.actual}`;
    $("verification").classList.toggle("bad", !result.matches);
    $("verification").hidden = false;
  } catch (error) {
    feedback(error.message, true);
  } finally {
    $("verify-submit").disabled = !current;
  }
}
$("verify").addEventListener("submit", (event) => {
  event.preventDefault();
  verifyFile($("verify-file").files[0]);
});
$("verify-original").addEventListener("click", () => verifyFile(new Blob([sampleDocument])));
$("verify-changed").addEventListener("click", () => verifyFile(new Blob([`${sampleDocument} (diubah)`])));

let editing = false;
$("actions").addEventListener("input", () => { editing = true; });
function suggestedRole() {
  if (!current) return "generator";
  return ["auditor", "oracle", "transporter", "processor"].find(role => available(role).length) ?? "processor";
}
function showPage() {
  const titles = { "manifest-section": "Pelacakan limbah B3", "audit-section": "Riwayat transaksi",
    "verify-section": "Pemeriksaan dokumen", network: "Jaringan & kontrak" };
  const key = location.hash.slice(1);
  const page = Object.hasOwn(titles, key) ? key : "manifest-section";
  document.querySelectorAll("[data-page]").forEach(node => { node.hidden = node.dataset.page !== page; });
  document.querySelectorAll("nav a").forEach(link => {
    if (link.hash === "#" + page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("title").textContent = titles[page];
  $("tools").hidden = page === "network";
  if (page === "network") loadContracts();
  window.scrollTo(0, 0);
}
async function loadContracts() {
  try {
    const config = await api("/api/deployment");
    $("rpc").textContent = `RPC ${config.rpcUrl} · Chain ID ${config.chainId}`;
    $("contracts").replaceChildren(...Object.entries(config.contracts).map(([name, address]) => {
      const row = element("div", undefined, "contract");
      const copy = element("button", "Salin alamat");
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(address); copy.textContent = "Disalin"; }
        catch { feedback("Pilih dan salin alamat secara manual.", true); }
      };
      const link = element("a", "Unduh ABI ↓");
      link.href = "/api/abi/" + encodeURIComponent(name);
      row.append(element("strong", name), element("code", address), copy, link);
      return row;
    }));
  } catch (error) { feedback(error.message, true); }
}
function walletChanged() {
  const w = wallet.state;
  $("wallet-open").textContent = !w ? "Hubungkan MetaMask" : w.address
    ? `MetaMask · ${w.address.slice(0,6)}…${w.address.slice(-4)}` : "MetaMask terkunci";
  $("wallet-info").textContent = !w ? "Akun demo aktif." : w.message ||
    w.address + " · " + (w.roles.map(role => roles[role]).join(", ") || "Belum punya peran");
  $("connect").textContent = w?.address ? "Cek ulang peran" : "Hubungkan MetaMask";
  if (guide && Object.hasOwn(roles, nextStep()[2])) $("role").value = nextStep()[2];
  else if (w?.roles.length && !w.roles.includes($("role").value)) $("role").value = w.roles[0];
  renderRole();
}
$("wallet-open").onclick = () => $("wallet-dialog").showModal();
$("connect").onclick = async () => {
  $("connect").disabled = $("local").disabled = true;
  try { await wallet.connect(); }
  finally { $("connect").disabled = $("local").disabled = false; }
};
$("local").onclick = () => { wallet.local(); $("wallet-dialog").close(); };
$("new").onclick = () => {
  editing = true;
  guide = undefined;
  renderGuide();
  openActions("generator");
};
document.querySelectorAll('a[href^="#"]').forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  showPage();
}));
window.addEventListener("hashchange", showPage);
showPage();
walletChanged();
refreshNetwork();
setInterval(refreshNetwork, 3_000);
