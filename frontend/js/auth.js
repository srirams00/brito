/* Shared account forms and customer / single-administrator sign-in screens. */
(function () {
  "use strict";

  const { esc, link } = HB;

  function field(name, label, options = {}) {
    const {
      type = "text", value = "", required = true, autocomplete = "off",
      wide = false, attributes = "", hint = "", choices
    } = options;
    const id = `account-${name}`;
    const common = `id="${id}" name="${name}" ${required ? "required" : ""}
      ${hint ? `aria-describedby="${id}-hint"` : ""} ${attributes}`;
    let control;
    if (choices) {
      control = `<select ${common}>${choices.map(([key, text]) =>
        `<option value="${esc(key)}" ${String(value) === String(key) ? "selected" : ""}>${esc(text)}</option>`
      ).join("")}</select>`;
    } else if (type === "textarea") {
      control = `<textarea ${common} rows="3" autocomplete="${autocomplete}">${esc(value)}</textarea>`;
    } else {
      control = `<input ${common} type="${type}" value="${esc(value)}" autocomplete="${autocomplete}">`;
      if (type === "password") {
        control = `<div class="hb-password">${control}<button type="button" data-toggle-password="${id}"
          aria-label="Show ${label.toLowerCase()}" aria-pressed="false">Show</button></div>`;
      }
    }
    return `<div class="field hb-field ${wide ? "hb-wide" : ""}">
      <label for="${id}">${esc(label)}</label>${control}
      ${hint ? `<small id="${id}-hint">${esc(hint)}</small>` : ""}
    </div>`;
  }

  function contactFields(account = {}, isAdmin = false) {
    const mobile = {
      type: "tel",
      value: account.phone,
      autocomplete: "tel-national",
      attributes: 'inputmode="tel" pattern="[0-9]{10}" maxlength="10" title="Enter a 10-digit mobile number."'
    };
    return [
      field("name", isAdmin ? "Administrator name" : "Full name", {
        value: account.name, autocomplete: "name", attributes: 'minlength="2" maxlength="100"'
      }),
      isAdmin ? field("businessName", "Platform / Office name", {
        value: account.businessName, autocomplete: "organization", attributes: 'maxlength="120"'
      }) : "",
      field("email", "Email address", { type: "email", value: account.email, autocomplete: "email" }),
      field("phone", "Mobile number", mobile),
      field("city", "City", { value: account.city, autocomplete: "address-level2", attributes: 'maxlength="100"' }),
      field("address", isAdmin ? "Office address" : "Address", {
        value: account.address, autocomplete: "street-address", wide: true, attributes: 'maxlength="300"'
      })
    ].join("");
  }

  function bindForm(form, action, waitingText) {
    const submit = form.querySelector('[type="submit"]');
    const errorBox = form.querySelector("[data-form-error]");
    form.addEventListener("input", (event) => {
      event.target.setCustomValidity?.("");
      errorBox.textContent = "";
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const original = submit.textContent;
      errorBox.textContent = "";
      submit.disabled = true;
      submit.textContent = waitingText;
      form.setAttribute("aria-busy", "true");
      try {
        await action(Object.fromEntries(new FormData(form)), form);
      } catch (error) {
        errorBox.textContent = error.message || "Something went wrong. Please try again.";
        errorBox.focus();
      } finally {
        submit.disabled = false;
        submit.textContent = original;
        form.removeAttribute("aria-busy");
      }
    });
  }

  const errorArea = '<div data-form-error class="hb-form-error" role="alert" tabindex="-1"></div>';
  HB.accountForms = { field, contactFields, bindForm, errorArea };

  function redirectAfterLogin(role, proposed) {
    const base = (proposed || "").split("?")[0];
    const isCustomer = role === "customer" || role === "user";
    if (Object.hasOwn(HB.routes, base) && (
      (role === "admin" && base.startsWith("admin/") && base !== "admin/login") ||
      (isCustomer && (base === "enquiry" || base === "booking" || base.startsWith("user/")))
    )) return proposed;
    return role === "admin" ? "admin/dashboard" : "user/dashboard";
  }

  function authView(role, registering, params) {
    const isAdmin = role === "admin";
    const canRegister = !isAdmin && registering;
    const roleName = isAdmin ? "Administrator" : "Customer";
    const next = params.get("next") || "";
    const nextQuery = next ? `?next=${encodeURIComponent(next)}` : "";
    const isLocalDemo = ["file:", "http:", "https:"].includes(location.protocol) && (!location.hostname || ["127.0.0.1", "localhost"].includes(location.hostname));
    const title = canRegister ? "Create your customer account" : `${roleName} login`;
    const email = canRegister ? "" : params.get("email") || "";
    const demoEmail = isAdmin ? "admin@gmail.com" : "user@hallbook.test";
    const demoPassword = isAdmin ? "Admin123" : "User123";

    let inputs;
    if (canRegister) {
      inputs = `${contactFields({}, false)}
        ${field("password", "Password", { type: "password", autocomplete: "new-password", attributes: 'minlength="8"', hint: "At least 8 characters with letters and numbers." })}
        ${field("confirmPassword", "Confirm password", { type: "password", autocomplete: "new-password" })}
        <div class="hb-consent hb-wide"><input id="account-terms" name="terms" type="checkbox" required>
          <label for="account-terms">I accept the <button type="button" class="hb-text-action" data-terms>enquiry terms</button>.</label></div>`;
    } else {
      inputs = `${field("email", "Email address", { type: "email", autocomplete: "username", value: email, wide: true })}
        ${field("password", "Password", { type: "password", autocomplete: "current-password", wide: true })}`;
    }

    HB.app.innerHTML = `<section class="hb-auth-wrap ${canRegister ? "hb-register" : ""}">
      <aside class="hb-auth-photo" aria-label="Featured venue">
        <img src="assets/images/${isAdmin ? "venue-2" : "venue-1"}.jpg" alt="${isAdmin ? "The Ivory Pavilion" : "Cauvery Grand Mahal"} marriage hall">
        <div class="hb-photo-caption"><span>${isAdmin ? "Central Administration" : "Tamil Nadu Venues"}</span>
          <p>${isAdmin ? "HallBook Directory Desk" : "Cauvery Grand Mahal"}</p></div>
      </aside>
      <div class="hb-auth-body">
        <nav class="hb-role-switch" aria-label="Account type">
          <a href="${link((canRegister ? "register" : "login") + (isAdmin ? "" : nextQuery))}" ${isAdmin ? "" : 'aria-current="page"'}>Customer</a>
          <a href="${link("admin/login" + (isAdmin ? nextQuery : ""))}" ${isAdmin ? 'aria-current="page"' : ""}>Administrator</a>
        </nav>
        <h1>${title}</h1>
        <p class="hb-auth-lede">${isAdmin
          ? "Sign in as the HallBook administrator to publish halls, manage enquiries, and update availability calendars."
          : "Sign in to submit marriage hall enquiries and track administrator updates."}</p>
        <form class="hb-account-form" id="hb-auth-form">
          <div class="hb-form-grid">${inputs}</div>${errorArea}
          <button class="btn btn-primary hb-submit" type="submit">${canRegister ? "Create account" : "Log in"}</button>
        </form>
        ${isAdmin
          ? `<p class="hb-account-link">Want to list your marriage hall? <a href="${link("contact?type=list-hall")}">Submit a hall listing request</a></p>`
          : `<p class="hb-account-link">${canRegister ? "Already have an account?" : "New to HallBook?"}
              <a href="${link((canRegister ? "login" : "register") + nextQuery)}">${canRegister ? "Log in" : "Create customer account"}</a></p>`}
        ${isLocalDemo && !canRegister ? `<div class="hb-demo-box">
          <div class="hb-demo-heading"><strong>Demo access</strong><button data-fill-demo type="button" class="hb-text-action">Fill login</button></div>
          <p>Email &nbsp;<code>${demoEmail}</code></p>
          <p>Password &nbsp;<code>${demoPassword}</code></p></div>` : ""}
        ${isLocalDemo ? '<p class="hb-demo-note">Connected to the local Flask + SQLite backend. Demo credentials are for local academic demonstration only.</p>' : ""}
      </div>
    </section>`;

    const form = HB.app.querySelector("#hb-auth-form");
    HB.app.querySelectorAll("[data-toggle-password]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.togglePassword);
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        button.textContent = show ? "Hide" : "Show";
        button.setAttribute("aria-pressed", String(show));
        button.setAttribute("aria-label", `${button.textContent} ${input.labels[0].textContent.toLowerCase()}`);
      });
    });

    HB.app.querySelector("[data-fill-demo]")?.addEventListener("click", () => {
      form.elements.email.value = demoEmail;
      form.elements.password.value = demoPassword;
      form.querySelector('[type="submit"]').focus();
    });

    HB.app.querySelector("[data-terms]")?.addEventListener("click", () => {
      HB.modal("Enquiry terms", `<div class="hb-terms-content">
        <p>Submitting an enquiry on HallBook shares your event details with the HallBook administrator and does not automatically reserve a marriage hall.</p>
        <p>Final availability, rental terms, and booking confirmation must be arranged directly with the respective hall owner. HallBook does not collect online payments.</p>
      </div>`);
    });

    bindForm(form, async (data) => {
      if (canRegister) {
        if (data.password !== data.confirmPassword) {
          form.elements.confirmPassword.setCustomValidity("Enter the same password in both fields.");
          form.elements.confirmPassword.reportValidity();
          return;
        }
        data.terms = form.elements.terms?.checked || false;
        await HBApi.registerUser(data);
        HB.toast("Customer account created. Log in to continue.", "success");
        const afterRegistration = new URLSearchParams({ email: data.email });
        if (next) afterRegistration.set("next", next);
        HB.go(`login?${afterRegistration}`);
      } else {
        await (isAdmin ? HBApi.loginAdmin(data) : HBApi.loginUser(data));
        HB.go(redirectAfterLogin(role, next));
      }
    }, canRegister ? "Creating account…" : "Logging in…");

    form.elements.password.addEventListener("input", () => form.elements.confirmPassword?.setCustomValidity(""));
  }

  HB.routes.login = (params) => authView("user", false, params);
  HB.routes.register = (params) => authView("user", true, params);
  HB.routes["admin/login"] = (params) => authView("admin", false, params);
})();
