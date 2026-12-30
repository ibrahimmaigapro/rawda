"use strict";
// Déverrouille l'application. Le code n'est jamais envoyé : tout se passe dans le téléphone.
(async () => {
  const f = document.getElementById("verrou"), msg = document.getElementById("erreur"), bouton = f.querySelector("button");
  const base = () => new Promise((ok, non) => { const r = indexedDB.open("rawda-verrou", 1); r.onupgradeneeded = () => r.result.createObjectStore("cle"); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
  const lire = async () => { const b = await base(); return new Promise((ok, non) => { const r = b.transaction("cle").objectStore("cle").get("k"); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); }); };
  const garder = async k => { const b = await base(); return new Promise((ok, non) => { const t = b.transaction("cle", "readwrite"); t.objectStore("cle").put(k, "k"); t.oncomplete = ok; t.onerror = () => non(t.error); }); };
  const coffre = async () => { const r = await fetch("coffre.bin"); if (!r.ok) throw new Error("reseau"); return new Uint8Array(await r.arrayBuffer()); };
  // coffre = sel (16 octets) + iv (12 octets) + contenu chiffré AES-256-GCM
  const ouvrir = async (c, k) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: c.subarray(16, 28) }, k, c.subarray(28))));
  const deriver = async (c, code) => crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: c.subarray(0, 16), iterations: 600000 }, await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  // Images des cours : chiffrées une par une, gardées dans le téléphone après la première ouverture.
  const images = (p, k) => {
    const lire1 = async nom => { const u = new URL(`i/${nom}.bin`, location.href).href, b = "caches" in window ? await caches.open("images-rawda") : null; let r = await b?.match(u); if (!r) { r = await fetch(u); if (!r.ok) throw new Error("image"); await b?.put(u, r.clone()).catch(() => {}); } return r; };
    window.RAWDA_IMAGE = async f => { const d = new Uint8Array(await (await lire1(p.images[f])).arrayBuffer()); return URL.createObjectURL(new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.subarray(0, 12) }, k, d.subarray(12))], { type: "image/webp" })); };
    // Tranquillement, en arrière-plan : tout télécharger pour que les cours marchent sans internet.
    setTimeout(async () => { try { const N = Object.values(p.images), b = await caches.open("images-rawda"), bons = new Set(N.map(n => new URL(`i/${n}.bin`, location.href).href)); for (const q of await b.keys()) if (!bons.has(q.url)) await b.delete(q); for (const n of N) { if (!navigator.onLine) return; if (!(await b.match(new URL(`i/${n}.bin`, location.href).href))) { await lire1(n); await new Promise(r => setTimeout(r, 120)); } } } catch { /* on réessaiera à la prochaine ouverture */ } }, 6000);
  };
  const lancer = (p, k) => { images(p, k); document.getElementById("style-verrou").remove(); f.remove(); const s = document.createElement("style"); s.textContent = p.css; document.head.append(s); const j = document.createElement("script"); j.textContent = p.js; document.body.append(j); };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  let c = null;
  try { c = await coffre(); const k = await lire(); if (k) return lancer(await ouvrir(c, k), k); } catch { /* pas encore de code, ou code changé : on le demande */ }
  f.hidden = false;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone) document.getElementById("installer").hidden = false;
  f.addEventListener("submit", async e => {
    e.preventDefault(); msg.textContent = ""; bouton.disabled = true; bouton.textContent = "Ouverture…";
    try {
      c = c || await coffre(); const k = await deriver(c, document.getElementById("code").value.toLowerCase().replace(/[^a-z0-9]/g, "")), p = await ouvrir(c, k);
      await garder(k).catch(() => {}); return lancer(p, k);
    } catch (x) { msg.textContent = x.message === "reseau" || x instanceof TypeError ? "Pas de connexion internet. Réessaie une fois connectée." : "Ce n’est pas le bon code. Vérifie chaque lettre."; }
    bouton.disabled = false; bouton.textContent = "Ouvrir";
  });
})();
