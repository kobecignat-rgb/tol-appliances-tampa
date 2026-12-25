// TOL Appliances — small site behaviors: issue picker, popup modal, form feedback, lead delivery.

// Paste the Google Apps Script "Web app" URL here after you deploy it (see README.md).
// Until a real URL is pasted in, the site just shows the success message locally.
var LEAD_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyK3E6_Ctc0zP3LK2tQbCz5CwJKd8Q44Sx053WpY1WBrAyTyKd68djg00Mh8rf0g8wv/exec';

// ---- Click-id / UTM capture --------------------------------------------
// Stored for 90 days in localStorage so they survive a visit to another page
// or a later return visit, and are sent along with every lead.
var ATTR_KEY = 'tol_attribution';
var ATTR_DAYS = 90;

function captureAttribution() {
  try {
    var params = new URLSearchParams(window.location.search);
    var keys = ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
    var incoming = {};
    var hasAny = false;
    keys.forEach(function (k) {
      var v = params.get(k);
      if (v) { incoming[k] = v; hasAny = true; }
    });
    if (hasAny) {
      incoming.landing_page = window.location.href;
      incoming._saved = Date.now();
      localStorage.setItem(ATTR_KEY, JSON.stringify(incoming));
    }
  } catch (err) {
    // localStorage can be unavailable (private mode, etc.) — never block the page for this.
  }
}

function getAttribution() {
  var out = { gclid: '', gbraid: '', wbraid: '', utm_source: '', utm_medium: '', utm_campaign: '', utm_term: '', utm_content: '', landing_page: '' };
  try {
    var raw = localStorage.getItem(ATTR_KEY);
    if (!raw) return out;
    var saved = JSON.parse(raw);
    var age = Date.now() - (saved._saved || 0);
    if (age > ATTR_DAYS * 24 * 60 * 60 * 1000) {
      localStorage.removeItem(ATTR_KEY);
      return out;
    }
    Object.keys(out).forEach(function (k) {
      if (saved[k]) out[k] = saved[k];
    });
  } catch (err) {
    // Ignore — leads still go through with blank attribution fields.
  }
  return out;
}

function sendLead(payload) {
  var withAttribution = Object.assign({}, getAttribution(), payload);
  if (!LEAD_ENDPOINT || LEAD_ENDPOINT.indexOf('PASTE_') !== -1) return;
  try {
    fetch(LEAD_ENDPOINT, {
      method: 'POST',
      mode: 'no-cors', // Apps Script web apps don't return CORS headers; no-cors lets the POST go through
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // keeps this a "simple request" (no CORS preflight)
      body: JSON.stringify(withAttribution)
    });
  } catch (err) {
    // Network hiccups shouldn't block the on-page success message.
  }
}

// ---- GA4 / Google Ads lead event ---------------------------------------
// Fires only after a form has passed its own field validation and the
// on-page success message is shown — never on a failed/invalid submit.
function pushLeadEvent(formName, phoneRaw, email) {
  window.dataLayer = window.dataLayer || [];
  var digits = (phoneRaw || '').replace(/\D/g, '');
  // Normalize to exactly 10 US digits before adding the +1 country code,
  // so a number already typed with a leading 1 (11 digits) doesn't end up
  // doubled as +11XXXXXXXXXX.
  if (digits.length === 11 && digits.charAt(0) === '1') {
    digits = digits.slice(1);
  }
  var userData = { phone_number: digits.length === 10 ? '+1' + digits : '' };
  if (email) userData.email = email;
  window.dataLayer.push({
    event: 'generate_lead',
    form_name: formName,
    user_data: userData
  });
}

document.addEventListener('DOMContentLoaded', function () {

  captureAttribution();

  // Mobile nav toggle — header nav collapses into a menu below 980px
  var navToggle = document.getElementById('navToggle');
  var navMain = document.querySelector('nav.main');
  if (navToggle && navMain) {
    navToggle.addEventListener('click', function () {
      var open = navMain.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Booking quiz: click an issue, click urgency, type a phone number — three quick steps
  var step1 = document.getElementById('bookStep1');
  var step2 = document.getElementById('bookStep2');
  var step3 = document.getElementById('bookStep3');
  var bookDone = document.getElementById('bookDone');
  var quickForm = document.getElementById('bookQuickForm');
  var backBtn1 = document.getElementById('bookBack1');
  var backBtn2 = document.getElementById('bookBack2');
  var chosenIssue = '';
  var chosenUrgency = '';

  document.querySelectorAll('#bookStep1 .pick-grid button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#bookStep1 .pick-grid button').forEach(function (b) { b.classList.remove('sel'); });
      btn.classList.add('sel');
      chosenIssue = btn.getAttribute('data-issue') || btn.textContent.trim();
      if (step1 && step2) {
        step1.style.display = 'none';
        step2.style.display = 'block';
      }
    });
  });

  document.querySelectorAll('#bookStep2 .pick-grid button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#bookStep2 .pick-grid button').forEach(function (b) { b.classList.remove('sel'); });
      btn.classList.add('sel');
      chosenUrgency = btn.getAttribute('data-urgency') || btn.textContent.trim();
      if (step2 && step3) {
        step2.style.display = 'none';
        step3.style.display = 'block';
        var phoneInput = quickForm && quickForm.querySelector('input[name="phone"]');
        if (phoneInput) phoneInput.focus();
      }
    });
  });

  if (backBtn1 && step1 && step2) {
    backBtn1.addEventListener('click', function () {
      step2.style.display = 'none';
      step1.style.display = 'block';
    });
  }
  if (backBtn2 && step2 && step3) {
    backBtn2.addEventListener('click', function () {
      step3.style.display = 'none';
      step2.style.display = 'block';
    });
  }

  if (quickForm && step3 && bookDone) {
    quickForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!quickForm.checkValidity()) { quickForm.reportValidity(); return; }
      var phoneInput = quickForm.querySelector('input[name="phone"]');
      var phoneVal = phoneInput ? phoneInput.value : '';
      sendLead({
        source: 'Hero quiz',
        issue: chosenIssue,
        urgency: chosenUrgency,
        phone: phoneVal
      });
      step3.style.display = 'none';
      bookDone.style.display = 'block';
      pushLeadEvent('hero_quiz', phoneVal, '');
    });
  }

  // Request forms (index.html + contacts.html) — collect fields, send the lead, show success
  document.querySelectorAll('form.visit').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var field = function (name) {
        var el = form.querySelector('[name="' + name + '"]');
        return el ? el.value : '';
      };
      var phoneVal = field('phone');
      var emailVal = field('email');
      sendLead({
        source: 'Request form',
        name: field('name'),
        phone: phoneVal,
        email: emailVal,
        address: field('address'),
        appliance: field('appliance'),
        notes: field('notes')
      });
      var success = form.parentElement.querySelector('.form-success');
      form.style.display = 'none';
      if (success) success.style.display = 'block';
      pushLeadEvent('request_form', phoneVal, emailVal);
    });
  });

  // Popup modal — shows once per session after a short delay, closes on overlay/button/Escape
  var modal = document.getElementById('promoModal');
  if (modal) {
    var shown = false;
    function openModal() {
      if (shown) return;
      shown = true;
      modal.classList.add('open');
    }
    function closeModal() {
      modal.classList.remove('open');
    }
    setTimeout(openModal, 12000);
    modal.addEventListener('click', function (e) {
      if (e.target === modal || e.target.closest('[data-close-modal]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
  }
});
