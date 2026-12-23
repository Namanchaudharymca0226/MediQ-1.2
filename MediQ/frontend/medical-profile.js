(function () {
  const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];
  const conditions = ['Diabetes', 'Blood Pressure', 'Asthma', 'Thyroid', 'None'];
  let modal;
  let form;
  let allergyInput;
  let allergyTags;
  let selectedAllergies = [];
  let noneSelected = false;
  let currentMode = 'dashboard';
  let onSaved = () => {};
  let onSkip = () => {};
  let onComplete = () => { window.location.href = 'dashboard.html'; };
  let dashboardUser = null;
  let dashboardControlsBound = false;
  let dashboardProfileUnsubscribe = null;

  function createModal() {
    const root = document.getElementById('medical-profile-modal-root');
    if (!root || modal) return;
    root.innerHTML = `
      <div class="modal-overlay medical-profile-overlay" id="medical-profile-modal" aria-hidden="true">
        <section class="modal-card medical-profile-modal" role="dialog" aria-modal="true" aria-labelledby="medical-profile-title" tabindex="-1">
          <header class="medical-profile-header">
            <div>
              <span class="medical-profile-eyebrow">Patient details</span>
              <h2 id="medical-profile-title">Complete Your Medical Profile (Optional)</h2>
              <p>Takes less than 1 minute. You can update this anytime.</p>
            </div>
            <button type="button" class="patient-history-close" data-profile-close aria-label="Close medical profile" hidden>×</button>
          </header>
          <form id="medical-profile-form" class="medical-profile-form">
            <div class="modal-body medical-profile-content">
              <div class="medical-profile-message" id="medical-profile-message" role="alert" hidden></div>
              <div class="field">
                <label for="medical-blood-group">Blood group</label>
                <select id="medical-blood-group" name="bloodGroup">
                  <option value="">Select (optional)</option>
                  ${bloodGroups.map(group => `<option value="${group}">${group}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="medical-allergy-input">Known allergies</label>
                <div class="medical-allergy-entry">
                  <input id="medical-allergy-input" type="text" maxlength="80" placeholder="Type an allergy and press Enter">
                  <button type="button" class="btn btn-outline btn-sm" id="medical-allergy-none">None</button>
                </div>
                <div class="medical-allergy-tags" id="medical-allergy-tags" aria-live="polite"></div>
                <small class="medical-profile-hint">Add each allergy separately. Choose None if you have no known allergies.</small>
              </div>
              <fieldset class="field medical-condition-fieldset">
                <legend>Existing conditions</legend>
                <div class="medical-condition-options">
                  ${conditions.map(condition => `
                    <label class="medical-condition-option">
                      <input type="checkbox" name="conditions" value="${condition}">
                      <span>${condition}</span>
                    </label>`).join('')}
                </div>
              </fieldset>
              <div class="field">
                <label for="medical-medications">Current medications</label>
                <textarea id="medical-medications" name="medications" maxlength="300" rows="3" placeholder="Optional (up to 300 characters)"></textarea>
                <small class="medical-profile-hint"><span id="medical-medications-count">0</span>/300 characters</small>
              </div>
              <fieldset class="field medical-contact-fieldset">
                <legend>Emergency contact (optional)</legend>
                <div class="form-grid">
                  <div class="field">
                    <label for="medical-contact-name">Name</label>
                    <input id="medical-contact-name" name="contactName" type="text" maxlength="80" autocomplete="name">
                  </div>
                  <div class="field">
                    <label for="medical-contact-phone">Phone</label>
                    <input id="medical-contact-phone" name="contactPhone" type="tel" inputmode="numeric" maxlength="10" placeholder="10 digits">
                  </div>
                </div>
              </fieldset>
            </div>
            <div class="medical-profile-actions">
              <button type="button" class="btn btn-outline" id="medical-profile-skip">Skip for now</button>
              <button type="submit" class="btn btn-primary" id="medical-profile-save">Save profile</button>
            </div>
          </form>
        </section>
      </div>`;
    modal = root.querySelector('#medical-profile-modal');
    form = root.querySelector('#medical-profile-form');
    allergyInput = root.querySelector('#medical-allergy-input');
    allergyTags = root.querySelector('#medical-allergy-tags');

    allergyInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      addAllergy(allergyInput.value);
      allergyInput.value = '';
    });
    root.querySelector('#medical-allergy-none').addEventListener('click', event => {
      noneSelected = !noneSelected;
      if (noneSelected) selectedAllergies = [];
      event.currentTarget.setAttribute('aria-pressed', String(noneSelected));
      renderAllergies();
    });
    allergyTags.addEventListener('click', event => {
      const removeButton = event.target.closest('[data-remove-allergy]');
      if (!removeButton) return;
      selectedAllergies.splice(Number(removeButton.dataset.removeAllergy), 1);
      renderAllergies();
    });
    form.querySelectorAll('input[name="conditions"]').forEach(input => {
      input.addEventListener('change', () => {
        const checkboxes = [...form.querySelectorAll('input[name="conditions"]')];
        if (input.value === 'None' && input.checked) {
          checkboxes.filter(item => item !== input).forEach(item => { item.checked = false; });
        } else if (input.checked) {
          const none = checkboxes.find(item => item.value === 'None');
          if (none) none.checked = false;
        }
      });
    });
    form.elements.medications.addEventListener('input', event => {
      root.querySelector('#medical-medications-count').textContent = event.target.value.length;
    });
    root.querySelector('#medical-profile-skip').addEventListener('click', () => onSkip());
    root.querySelectorAll('[data-profile-close]').forEach(button => {
      button.addEventListener('click', () => close());
    });
    modal.addEventListener('click', event => {
      if (event.target === modal && currentMode !== 'registration') close();
    });
    form.addEventListener('submit', saveProfile);
  }

  function addAllergy(value) {
    const allergy = String(value || '').trim();
    if (!allergy || noneSelected || selectedAllergies.includes(allergy)) return;
    if (allergy.length > 80) {
      showMessage('Each allergy must be 80 characters or fewer.');
      return;
    }
    if (selectedAllergies.length >= 20) {
      showMessage('You can add up to 20 allergies.');
      return;
    }
    selectedAllergies.push(allergy);
    renderAllergies();
  }

  function renderAllergies() {
    allergyTags.replaceChildren();
    modal.querySelector('#medical-allergy-none').setAttribute('aria-pressed', String(noneSelected));
    if (noneSelected) {
      const tag = document.createElement('span');
      tag.className = 'medical-allergy-tag medical-allergy-none';
      tag.textContent = 'None';
      allergyTags.append(tag);
      return;
    }
    selectedAllergies.forEach((allergy, index) => {
      const tag = document.createElement('span');
      tag.className = 'medical-allergy-tag';
      const text = document.createElement('span');
      text.textContent = allergy;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.removeAllergy = String(index);
      remove.setAttribute('aria-label', `Remove ${allergy}`);
      remove.textContent = '×';
      tag.append(text, remove);
      allergyTags.append(tag);
    });
  }

  function showMessage(message, type = 'error') {
    const box = modal.querySelector('#medical-profile-message');
    box.textContent = message;
    box.className = `medical-profile-message ${type}`;
    box.hidden = false;
  }

  function fillForm(profile = {}) {
    form.elements.bloodGroup.value = profile.bloodGroup || '';
    selectedAllergies = Array.isArray(profile.allergies) ? profile.allergies.filter(Boolean) : [];
    noneSelected = false;
    if (selectedAllergies.includes('None')) {
      selectedAllergies = [];
      noneSelected = true;
    }
    renderAllergies();
    const selectedConditions = new Set(Array.isArray(profile.conditions) ? profile.conditions : []);
    form.querySelectorAll('input[name="conditions"]').forEach(input => {
      input.checked = selectedConditions.has(input.value);
    });
    form.elements.medications.value = profile.medications || '';
    form.querySelector('#medical-medications-count').textContent = form.elements.medications.value.length;
    form.elements.contactName.value = profile.emergencyContact?.name || '';
    form.elements.contactPhone.value = profile.emergencyContact?.phone || '';
  }

  function readForm() {
    const phone = form.elements.contactPhone.value.trim();
    if (phone && !/^\d{10}$/.test(phone)) {
      throw new Error('Emergency contact phone must contain 10 digits.');
    }
    return {
      bloodGroup: form.elements.bloodGroup.value,
      allergies: noneSelected ? [] : selectedAllergies,
      conditions: [...form.querySelectorAll('input[name="conditions"]:checked')].map(input => input.value),
      medications: form.elements.medications.value.trim(),
      emergencyContact: {
        name: form.elements.contactName.value.trim(),
        phone
      }
    };
  }

  async function saveProfile(event) {
    event.preventDefault();
    const saveButton = form.querySelector('#medical-profile-save');
    const skipButton = form.querySelector('#medical-profile-skip');
    let profile;
    try {
      profile = readForm();
    } catch (error) {
      showMessage(error.message);
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';
    skipButton.disabled = true;
    try {
      const saved = await window.MediQFirebase.saveMedicalProfile(profile);
      showMessage('Your medical profile has been saved.', 'success');
      onSaved(saved);
      if (currentMode === 'registration') {
        onComplete(saved);
      } else {
        window.setTimeout(close, 500);
      }
    } catch (error) {
      showMessage(error.message || 'We could not save your profile. Please try again.');
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = currentMode === 'registration' ? 'Save profile' : 'Save Changes';
      skipButton.disabled = false;
    }
  }

  async function open(options = {}) {
    createModal();
    if (!modal) return;
    currentMode = options.mode || 'dashboard';
    onSaved = options.onSaved || (() => {});
    onSkip = options.onSkip || (() => {});
    onComplete = options.onComplete || (() => { window.location.href = 'dashboard.html'; });
    modal.querySelector('#medical-profile-title').textContent = currentMode === 'registration'
      ? 'Complete Your Medical Profile (Optional)'
      : 'Edit Your Medical Profile';
    modal.querySelector('#medical-profile-skip').hidden = currentMode !== 'registration';
    modal.querySelector('[data-profile-close]').hidden = currentMode === 'registration';
    modal.querySelector('#medical-profile-save').textContent = currentMode === 'registration' ? 'Save profile' : 'Save Changes';
    modal.querySelector('#medical-profile-message').hidden = true;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('medical-profile-modal-open');
    modal.querySelector('.modal-card').focus();

    if (currentMode === 'registration') {
      fillForm();
      return;
    }

    form.querySelectorAll('input, select, textarea, button').forEach(element => { element.disabled = true; });
    showMessage('Loading your medical profile…', 'info');
    let profileLoaded = false;
    try {
      fillForm(await window.MediQFirebase.getMyMedicalProfile(options.user || dashboardUser) || {});
      modal.querySelector('#medical-profile-message').hidden = true;
      profileLoaded = true;
    } catch (error) {
      showMessage(error.message || 'We could not load your profile. Please try again.');
    } finally {
      if (profileLoaded) {
        form.querySelectorAll('input, select, textarea, button').forEach(element => { element.disabled = false; });
      }
    }
  }

  function close() {
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('medical-profile-modal-open');
  }

  function renderDashboardProfile(profile) {
    const container = document.getElementById('medical-profile-summary');
    if (!container) return;
    container.replaceChildren();
    const prompt = document.getElementById('medical-profile-completion-prompt');
    const contact = profile?.emergencyContact || {};
    const hasProfileDetails = Boolean(
      profile?.bloodGroup ||
      profile?.allergies?.length ||
      profile?.conditions?.length ||
      profile?.medications?.trim() ||
      contact.name ||
      contact.phone
    );
    if (prompt) prompt.hidden = hasProfileDetails;
    container.hidden = !hasProfileDetails;
    if (!hasProfileDetails) {
      return;
    }
    const items = [
      ['Blood group', profile.bloodGroup || 'Not added'],
      ['Known allergies', profile.allergies?.length ? profile.allergies.join(', ') : 'None reported'],
      ['Existing conditions', profile.conditions?.length ? profile.conditions.join(', ') : 'Not added'],
      ['Current medications', profile.medications || 'Not added'],
      ['Emergency contact', [profile.emergencyContact?.name, profile.emergencyContact?.phone].filter(Boolean).join(' · ') || 'Not added']
    ];
    items.forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'medical-profile-summary-row';
      const heading = document.createElement('span');
      heading.textContent = label;
      const detail = document.createElement('strong');
      detail.textContent = value;
      row.append(heading, detail);
      container.append(row);
    });
  }

  function initDashboard(user) {
    const container = document.getElementById('medical-profile-summary');
    if (!container) return;
    createModal();
    if (!dashboardControlsBound) {
      const openProfile = () => {
        if (dashboardUser) open({ user: dashboardUser, onSaved: renderDashboardProfile });
      };
      document.getElementById('medical-profile-edit')?.addEventListener('click', openProfile);
      document.getElementById('medical-profile-complete')?.addEventListener('click', openProfile);
      dashboardControlsBound = true;
    }

    dashboardUser = user || null;
    dashboardProfileUnsubscribe?.();
    dashboardProfileUnsubscribe = null;
    const editButton = document.getElementById('medical-profile-edit');
    const completeButton = document.getElementById('medical-profile-complete');
    if (!dashboardUser) {
      document.getElementById('medical-profile-completion-prompt').hidden = true;
      container.hidden = false;
      container.textContent = 'Please sign in or sign up to view your medical profile.';
      if (editButton) editButton.disabled = true;
      if (completeButton) completeButton.disabled = true;
      return;
    }

    if (editButton) editButton.disabled = false;
    if (completeButton) completeButton.disabled = false;
    container.hidden = false;
    container.textContent = 'Loading your medical profile…';
    document.getElementById('medical-profile-completion-prompt').hidden = true;
    const subscribedUser = dashboardUser;
    try {
      dashboardProfileUnsubscribe = window.MediQFirebase.subscribeToMyMedicalProfile(
        subscribedUser,
        profile => {
          if (dashboardUser?.uid === subscribedUser.uid) renderDashboardProfile(profile);
        },
        error => {
          if (dashboardUser?.uid === subscribedUser.uid) {
            container.textContent = error.message || 'We could not load your medical profile.';
          }
        }
      );
    } catch (error) {
      container.textContent = error.message || 'We could not load your medical profile.';
    }
  }

  window.MediQMedicalProfile = { open, close, initDashboard };
})();
