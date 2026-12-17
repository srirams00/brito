/* All views stay inside one document, including on file:// URLs. */
(() => {
  "use strict";
  const app = document.querySelector("main");
  const header = document.querySelector("#site-header");
  const footer = document.querySelector("#site-footer");
  const dialog = document.querySelector("#site-dialog");
  const dialogContent = document.querySelector("#dialog-content");
  const routes = Object.create(null);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
  const icon = window.hallBookIcon;
  const link = route => "#/" + route.replace(/^\/+/, "");
  const brand = () => '<a class="brand" href="#/home" aria-label="HallBook home"><img src="assets/logo/hallbook.svg" alt="">HallBook</a>';
  function today() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  }
  function formatDate(value, withTime = false) {
    if (!value) return "—";
    const date = new Date(value.length === 10 ? value + "T00:00" : value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("en-IN", {day:"numeric",month:"short",year:"numeric",...(withTime ? {hour:"numeric",minute:"2-digit"} : {})});
  }
  function toast(message, type = "success") {
    const notice = document.createElement("div");
    notice.className = "notice " + (type === "error" ? "error" : "");
    notice.innerHTML = icon(type === "error" ? "info" : "check-circle",18);
    notice.append(document.createTextNode(message));
    document.querySelector("#notices").append(notice);
    setTimeout(() => notice.remove(), 5500);
  }
  function modal(title, html) {
    document.querySelector("#dialog-title").textContent = title;
    dialogContent.innerHTML = html;
    if (!dialog.open) dialog.showModal();
  }
  function closeModal() { if (dialog.open) dialog.close(); }
  function confirm(title, message, label = "Confirm") {
    modal(title, '<p>' + esc(message) + '</p><div class="dialog-actions"><button class="btn btn-outline" data-dismiss>Go back</button><button class="btn btn-primary" data-accept>' + esc(label) + '</button></div>');
    return new Promise(resolve => {
      let accepted = false;
      dialogContent.querySelector("[data-accept]").onclick = () => { accepted = true; closeModal(); };
      dialogContent.querySelector("[data-dismiss]").onclick = closeModal;
      dialog.addEventListener("close", () => resolve(accepted), {once:true});
    });
  }
  document.querySelector("#dialog-close").onclick = closeModal;
  dialog.addEventListener("click", event => { if (event.target === dialog && event.offsetX >= 0 && !dialog.getBoundingClientRect().toJSON) return; if (event.target === dialog) { const b = dialog.getBoundingClientRect(); if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) closeModal(); } });
  function go(route) { if (location.hash === link(route)) render(); else location.hash = link(route); }
  window.HB = {
    app, routes, esc, icon, link, brand, go, toast, modal, closeModal, confirm, today,
    date: value => formatDate(value), dateTime: value => formatDate(value,true),
    money: value => "₹" + Number(value || 0).toLocaleString("en-IN",{maximumFractionDigits:2})
  };
  const nav = [["home","Home"],["halls","Browse Halls"],["availability","Check Availability"],["about","About Us"],["contact","Contact"]];
  function renderChrome(path, session, dashboard) {
    header.hidden = footer.hidden = dashboard;
    header.classList.remove("is-open");
    if (dashboard) return;
    const links = nav.map(([route, label]) => '<a href="' + link(route) + '"' + (path === route || (path === "hall-details" && route === "halls") ? ' class="active" aria-current="page"' : '') + '>' + label + '</a>').join("");
    const account = session
      ? '<a href="#/' + (session.role === "admin" ? "admin" : "user") + '/dashboard" class="btn btn-primary">' + icon("grid",15) + ' ' + (session.role === "admin" ? "Admin Panel" : "My Dashboard") + '</a>'
      : '<a href="#/login" class="btn btn-outline">' + icon("user",15) + ' User Login</a><a href="#/admin/login" class="btn btn-primary">' + icon("shield",15) + ' Admin Login</a>';
    header.innerHTML = '<div class="container nav-row">' + brand() + '<nav id="site-nav" class="site-nav" aria-label="Main navigation">' + links + '</nav><div class="nav-actions">' + account + '<button class="icon-button mobile-toggle" aria-label="Open navigation" aria-controls="site-nav" aria-expanded="false">' + icon("menu",20) + '</button></div></div>';
    const toggle = header.querySelector(".mobile-toggle");
    toggle.onclick = () => {
      const open = header.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded",open);
      toggle.setAttribute("aria-label",open ? "Close navigation" : "Open navigation");
      toggle.innerHTML = icon(open ? "x" : "menu",20);
    };
    footer.innerHTML = '<div class="container"><div class="footer-grid"><div>' + brand() + '<p>A curated marriage hall directory and enquiry platform managed centrally by HallBook.</p></div><div><h3>Explore</h3><a href="#/halls">Browse halls</a><a href="#/availability">Check availability</a><a href="#/about">About us</a></div><div><h3>Accounts</h3><a href="#/login">Customer login</a><a href="#/register">Customer registration</a><a href="#/admin/login">Admin login</a></div><div><h3>Hall Owners &amp; Help</h3><a href="#/contact?type=list-hall">List your hall</a><a href="#/contact">Contact HallBook</a><a href="mailto:hello@hallbook.test">hello@hallbook.test</a></div></div><div class="footer-note"><span>© ' + new Date().getFullYear() + ' HallBook</span><span>Local academic demonstration · SQLite &amp; Flask REST API</span></div></div>';
  }
  // Serialize route rendering so a slower request cannot replace the latest view.
  let rendering = false;
  let pending = false;
  async function render() {
    if (rendering) { pending = true; return; }
    rendering = true;
    closeModal();
    const raw = location.hash.replace(/^#\/?/,"") || "home";
    const split = raw.indexOf("?");
    const path = split < 0 ? raw : raw.slice(0,split);
    const params = new URLSearchParams(split < 0 ? "" : raw.slice(split+1));
    try {
      const session = HBApi.getSession();
      const adminPage = path.startsWith("admin/") && path !== "admin/login";
      const userPage = path.startsWith("user/") || path === "enquiry" || path === "booking";
      const isCustomer = session?.role === "customer" || session?.role === "user";
      if (adminPage && session?.role !== "admin") {
        go("admin/login?next=" + encodeURIComponent(raw));
        return;
      }
      if (userPage && !isCustomer) {
        go("login?next=" + encodeURIComponent(raw));
        return;
      }
      renderChrome(path,session,adminPage || path.startsWith("user/"));
      app.setAttribute("aria-busy","true");
      app.innerHTML = '<p class="initial-loading" role="status">Loading…</p>';
      if (routes[path]) await routes[path](params);
      else app.innerHTML = '<section class="container public-page empty-state"><h1>Page unavailable</h1><a href="#/home" class="btn btn-primary">Return home</a></section>';
      const heading = app.querySelector("h1");
      document.title = (path === "home" ? "Wedding & event venues" : heading?.textContent || "Venue booking") + " | HallBook";
      window.scrollTo({top:0,behavior:"instant"});
    } catch (error) {
      app.innerHTML = '<section class="container public-page empty-state"><h1>Unable to open this view</h1><p>' + esc(error.message) + '</p><a class="btn btn-primary" href="#/home">Return home</a></section>';
    } finally {
      app.removeAttribute("aria-busy");
      rendering = false;
      if (pending) { pending = false; render(); }
    }
  }
  document.querySelector(".skip-link").onclick = event => { event.preventDefault(); app.focus(); };
  window.addEventListener("hashchange", render);
  document.addEventListener("DOMContentLoaded", render);
})();
