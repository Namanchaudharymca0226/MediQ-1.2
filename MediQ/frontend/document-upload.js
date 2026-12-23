(function () {
  const maxFileSize = 5 * 1024 * 1024;
  const allowedTypes = new Map([
    ['.pdf', 'application/pdf'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png']
  ]);
  let documents = [];
  let activeUser = null;
  let hasLoadedDocuments = false;
  let elements = null;
  let boundForm = null;
  let loadVersion = 0;
  let profileUnsubscribe = null;

  function showMessage(message, isError = false) {
    elements.message.textContent = message;
    elements.message.classList.toggle('document-upload-error', isError);
    elements.message.hidden = !message;
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Date not available'
      : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderDocuments() {
    const { list, empty, status } = elements;
    list.replaceChildren();
    empty.hidden = documents.length > 0 || !hasLoadedDocuments;
    status.textContent = documents.length ? `${documents.length} of 5 documents uploaded.` : '';
    documents.forEach(uploadedFile => {
      const item = document.createElement('li');
      item.className = 'patient-document-item';
      const details = document.createElement('div');
      details.className = 'patient-document-details';
      const name = document.createElement('a');
      name.href = '#';
      name.target = '_blank';
      name.rel = 'noopener noreferrer';
      name.className = 'patient-document-open';
      name.textContent = uploadedFile.fileName;
      name.addEventListener('click', event => {
        event.preventDefault();
        openDocument(uploadedFile);
      });
      const meta = document.createElement('span');
      meta.textContent = `${uploadedFile.label} · ${formatDate(uploadedFile.uploadedAt)}`;
      details.append(name, meta);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-outline btn-sm patient-document-delete';
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete ${uploadedFile.fileName}`);
      remove.addEventListener('click', () => deleteDocument(uploadedFile));
      item.append(details, remove);
      list.append(item);
    });
  }

  async function openDocument(uploadedFile) {
    if (!activeUser) {
      showMessage('Please sign in or sign up to view your documents.');
      return;
    }
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      showMessage('Please allow new tabs to open your document.', true);
      return;
    }
    tab.opener = null;
    try {
      const blob = await window.MediQFirebase.getDocumentBlob(uploadedFile.storagePath);
      const url = URL.createObjectURL(blob);
      tab.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      tab.close();
      showMessage(error.message || 'We could not open this document.', true);
    }
  }

  async function deleteDocument(uploadedFile) {
    if (!activeUser) {
      showMessage('Please sign in or sign up to manage your documents.');
      return;
    }
    if (!window.confirm(`Delete "${uploadedFile.fileName}"?`)) return;
    const deletingUser = activeUser;
    try {
      await window.MediQFirebase.deleteDocument(uploadedFile.id);
      if (activeUser?.uid !== deletingUser.uid) return;
      documents = documents.filter(item => item.id !== uploadedFile.id);
      renderDocuments();
      showMessage('');
    } catch (error) {
      if (activeUser?.uid === deletingUser.uid) {
        showMessage(error.message || 'We could not delete this document.', true);
      }
    }
  }

  async function uploadSelectedDocument(event) {
    event.preventDefault();
    const { fileInput, labelInput, submit, progress, progressBar } = elements;
    if (!activeUser) {
      showMessage('Please sign in or sign up to upload documents.');
      return;
    }
    const file = fileInput.files?.[0];
    if (!file) {
      showMessage('Choose a file to upload.', true);
      return;
    }
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (allowedTypes.get(extension) !== file.type) {
      showMessage('Only matching PDF, JPG, or PNG files are accepted.', true);
      return;
    }
    if (file.size > maxFileSize) {
      showMessage('Each file must be 5 MB or smaller.', true);
      return;
    }
    if (documents.length >= 5) {
      showMessage('You can upload up to 5 documents.', true);
      return;
    }

    const uploadingUser = activeUser;
    submit.disabled = true;
    elements.fileInput.disabled = true;
    labelInput.disabled = true;
    progress.hidden = false;
    progressBar.style.width = '0%';
    showMessage('Uploading your document…');
    try {
      const response = await window.MediQFirebase.uploadDocument(file, labelInput.value, value => {
        progressBar.style.width = `${value}%`;
        progress.setAttribute('aria-valuenow', String(value));
      });
      if (activeUser?.uid !== uploadingUser.uid) return;
      documents = response.medicalProfile?.documents || [...documents, response.document];
      renderDocuments();
      fileInput.value = '';
      showMessage('Your document has been uploaded.');
    } catch (error) {
      if (activeUser?.uid === uploadingUser.uid) {
        showMessage(error.message || 'We could not upload your document. Please try again.', true);
      }
    } finally {
      if (activeUser?.uid === uploadingUser.uid) {
        submit.disabled = false;
        fileInput.disabled = false;
        labelInput.disabled = false;
        progress.hidden = true;
      }
    }
  }

  function init(user) {
    const form = document.getElementById('document-upload-form');
    if (!form) return;
    if (!elements) {
      const progress = document.getElementById('document-upload-progress');
      elements = {
        form,
        fileInput: document.getElementById('patient-document-file'),
        labelInput: document.getElementById('patient-document-label'),
        list: document.getElementById('patient-documents-list'),
        empty: document.getElementById('patient-documents-empty'),
        status: document.getElementById('patient-documents-status'),
        message: document.getElementById('document-upload-message'),
        progress,
        progressBar: progress.querySelector('span'),
        submit: form.querySelector('button[type="submit"]')
      };
    }
    if (boundForm !== form) {
      form.addEventListener('submit', uploadSelectedDocument);
      boundForm = form;
    }

    profileUnsubscribe?.();
    profileUnsubscribe = null;
    activeUser = user || null;
    const currentLoad = ++loadVersion;
    documents = [];
    hasLoadedDocuments = false;
    elements.progress.hidden = true;
    elements.progressBar.style.width = '0%';
    renderDocuments();
    if (!activeUser) {
      form.querySelectorAll('input, select, button').forEach(element => { element.disabled = true; });
      showMessage('Please sign in or sign up to view and upload your documents.');
      return;
    }

    form.querySelectorAll('input, select, button').forEach(element => { element.disabled = false; });
    showMessage('Loading your documents…');
    const subscribedUser = activeUser;
    try {
      profileUnsubscribe = window.MediQFirebase.subscribeToMyMedicalProfile(
        subscribedUser,
        profile => {
          if (currentLoad !== loadVersion || activeUser?.uid !== subscribedUser.uid) return;
          const firstSnapshot = !hasLoadedDocuments;
          documents = Array.isArray(profile?.documents) ? profile.documents : [];
          hasLoadedDocuments = true;
          renderDocuments();
          if (firstSnapshot) showMessage('');
        },
        error => {
          if (currentLoad === loadVersion && activeUser?.uid === subscribedUser.uid) {
            documents = [];
            hasLoadedDocuments = false;
            renderDocuments();
            showMessage(error.message || 'We could not load your documents.', true);
          }
        }
      );
    } catch (error) {
      if (currentLoad === loadVersion && activeUser?.uid === subscribedUser.uid) {
        showMessage(error.message || 'We could not load your documents.', true);
      }
    }
  }

  window.MediQDocumentUpload = { init };
})();
