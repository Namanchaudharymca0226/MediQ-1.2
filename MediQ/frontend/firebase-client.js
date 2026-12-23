import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {
  deleteObject,
  getBlob,
  getStorage,
  ref,
  uploadBytesResumable
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDWO2tyKzgNXs-4tk1AWMUlnxrwvI4Gi5k',
  authDomain: 'mediq-65247.firebaseapp.com',
  projectId: 'mediq-65247',
  storageBucket: 'mediq-65247.firebasestorage.app',
  messagingSenderId: '502032449693',
  appId: '1:502032449693:web:3b4d5009d8b94121c99474'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const firestore = getFirestore(app);
const storage = getStorage(app);

function friendlyFirebaseError(error, fallback) {
  const messages = {
    'auth/email-already-in-use': 'This email already has an account. Sign in instead.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/invalid-login-credentials': 'Email or password is incorrect.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/too-many-requests': 'Too many failed sign-in attempts. Please wait a moment and try again.',
    'auth/weak-password': 'Choose a stronger password and try again.',
    'auth/operation-not-allowed': 'Email/password sign-in is disabled for this Firebase project. Ask the administrator to enable Email/Password in Firebase Console → Authentication → Sign-in method.',
    'auth/network-request-failed': 'Could not connect. Check your internet connection and try again.',
    'permission-denied': 'You do not have permission to access this information.',
    'storage/unauthorized': 'You do not have permission to access this document.',
    'storage/retry-limit-exceeded': 'The connection is taking too long. Please try again.',
    'storage/object-not-found': 'This document could not be found.'
  };
  console.error('Firebase operation failed.', error);
  const code = error && error.code ? error.code : '';
  const rawMessage = error && error.message ? error.message : (typeof error === 'string' ? error : '');
  const friendlyError = new Error(messages[code] || rawMessage || fallback || 'Unable to sign in right now. Please try again.');
  if (code) friendlyError.code = code;
  return friendlyError;
}

function withFriendlyErrors(operation, fallback) {
  return (...args) => Promise.resolve()
    .then(() => operation(...args))
    .catch(error => {
      throw friendlyFirebaseError(error, fallback);
    });
}

function currentUser() {
  if (!auth.currentUser) throw new Error('Please sign in again to continue.');
  return auth.currentUser;
}

function normalizedProfile(profile) {
  if (!profile) return null;
  return {
    ...profile,
    updatedAt: profile.updatedAt?.toDate
      ? profile.updatedAt.toDate().toISOString()
      : profile.updatedAt || ''
  };
}

function sanitizeFileName(name) {
  const fileName = String(name || '').replace(/\\/g, '/').split('/').pop() || '';
  return fileName
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 100) || 'document';
}

async function ensurePatientRecord(user, details = {}) {
  const patientRef = doc(firestore, 'patients', user.uid);
  const patientSnapshot = await getDoc(patientRef);
  const name = details.name || user.displayName || user.email?.split('@')[0] || 'Patient';
  const record = {
    uid: user.uid,
    name,
    email: String(user.email || '').trim().toLowerCase(),
    updatedAt: serverTimestamp()
  };
  for (const field of ['phone', 'age', 'gender']) {
    if (details[field] !== undefined && details[field] !== '') record[field] = details[field];
  }
  if (!patientSnapshot.exists()) record.createdAt = serverTimestamp();
  await setDoc(patientRef, record, { merge: true });
  const existing = patientSnapshot.data() || {};
  return {
    uid: user.uid,
    isNew: !patientSnapshot.exists(),
    name,
    email: record.email,
    phone: details.phone || existing.phone || '',
    age: details.age || existing.age || '',
    gender: details.gender || existing.gender || ''
  };
}

async function createPatientAccount(details) {
  await setPersistence(auth, browserSessionPersistence);
  const credential = await createUserWithEmailAndPassword(auth, details.email, details.password);
  await updateProfile(credential.user, { displayName: details.name });
  const patient = await ensurePatientRecord(credential.user, details);
  return { user: credential.user, patient };
}

const AUTHORIZED_DOCTOR_EMAILS = new Set([
  'arjun@gmail.com',
  'nisha@gmail.com',
  'meera@gmail.com',
  'sameer@gmail.com',
  'anjali@gmail.com',
  'rohan@gmail.com'
]);

async function assertDoctorAccount(user = currentUser()) {
  const email = String(user?.email || '').trim().toLowerCase();
  if (AUTHORIZED_DOCTOR_EMAILS.has(email)) {
    try {
      const accessRef = doc(firestore, 'doctorAccess', user.uid);
      const access = await getDoc(accessRef);
      if (!access.exists() || access.data().enabled !== true ||
          String(access.data().email || '').trim().toLowerCase() !== email) {
        await setDoc(accessRef, {
          uid: user.uid,
          email,
          role: 'doctor',
          enabled: true,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    } catch (error) {
      console.warn('Could not sync doctorAccess profile:', error?.message || error);
    }
    return;
  }

  const access = await getDoc(doc(firestore, 'doctorAccess', user.uid));
  if (!access.exists() || access.data().enabled !== true ||
      String(access.data().email || '').trim().toLowerCase() !== email) {
    throw new Error('This account is not enabled for doctor access. Please contact your administrator.');
  }
}

async function saveMedicalProfile(profile) {
  const user = currentUser();
  const patientRef = doc(firestore, 'patients', user.uid);
  const patient = await getDoc(patientRef);
  if (!patient.exists()) throw new Error('Your patient record is not ready yet. Please sign in again.');
  const currentProfile = patient.data().medicalProfile || {};
  const savedProfile = {
    ...profile,
    documents: currentProfile.documents || [],
    updatedAt: new Date().toISOString()
  };
  await setDoc(patientRef, {
    medicalProfile: { ...savedProfile, updatedAt: serverTimestamp() }
  }, { merge: true });
  return savedProfile;
}

async function getMyMedicalProfile(user = currentUser()) {
  if (!user || auth.currentUser?.uid !== user.uid) {
    throw new Error('Please sign in again to continue.');
  }
  const snapshot = await getDoc(doc(firestore, 'patients', user.uid));
  if (!snapshot.exists()) throw new Error('Your patient record is not ready yet. Please sign in again.');
  return normalizedProfile(snapshot.data().medicalProfile || null);
}

function subscribeToMyMedicalProfile(user, onProfile, onError) {
  if (!user || auth.currentUser?.uid !== user.uid) {
    throw new Error('Please sign in again to continue.');
  }
  if (typeof onProfile !== 'function' || typeof onError !== 'function') {
    throw new Error('Profile subscription callbacks are required.');
  }
  return onSnapshot(doc(firestore, 'patients', user.uid), snapshot => {
    onProfile(snapshot.exists()
      ? normalizedProfile(snapshot.data().medicalProfile || null)
      : null);
  }, error => {
    onError(friendlyFirebaseError(error, 'Could not load your medical profile.'));
  });
}

async function getPatientMedicalProfile(email, phone = '') {
  await assertDoctorAccount();
  const patients = collection(firestore, 'patients');
  const patientEmail = String(email || '').trim().toLowerCase();
  let patientId = '';
  if (patientEmail) {
    const matches = await getDocs(query(patients, where('email', '==', patientEmail), limit(1)));
    patientId = matches.docs[0]?.id || '';
  }
  if (!patientId && phone) {
    const digits = String(phone).replace(/\D/g, '');
    if (digits) {
      const matches = await getDocs(patients);
      const patient = matches.docs.find(snapshot =>
        String(snapshot.data().phone || '').replace(/\D/g, '') === digits
      );
      patientId = patient?.id || '';
    }
  }
  if (!patientId) return null;
  const patient = await getDoc(doc(firestore, 'patients', patientId));
  return normalizedProfile(patient.data()?.medicalProfile || null);
}

async function getPatientsForDoctor() {
  await assertDoctorAccount();
  const results = await getDocs(collection(firestore, 'patients'));
  return results.docs.map(snapshot => {
    const patient = snapshot.data();
    return {
      uid: snapshot.id,
      name: patient.name || '',
      email: patient.email || '',
      phone: patient.phone || '',
      age: patient.age || '',
      gender: patient.gender || ''
    };
  });
}

async function uploadDocument(file, label, onProgress) {
  const user = currentUser();
  const patientRef = doc(firestore, 'patients', user.uid);
  const patientSnapshot = await getDoc(patientRef);
  if (!patientSnapshot.exists()) throw new Error('Your patient record is not ready yet. Please sign in again.');
  const profile = patientSnapshot.data().medicalProfile || {};
  const documents = profile.documents || [];
  if (documents.length >= 5) throw new Error('You can upload up to 5 documents.');

  const fileName = sanitizeFileName(file.name);
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  const allowedTypes = new Map([
    ['.pdf', 'application/pdf'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png']
  ]);
  if (allowedTypes.get(extension) !== file.type) {
    throw new Error('Only matching PDF, JPG, or PNG files are accepted.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Each file must be 5 MB or smaller.');

  const normalizedName = `${fileName.slice(0, -extension.length)}${extension}`;
  const storagePath = `patients/${user.uid}/documents/${Date.now()}_${crypto.randomUUID()}_${normalizedName}`;
  const fileRef = ref(storage, storagePath);
  const task = uploadBytesResumable(fileRef, file, { contentType: file.type });
  await new Promise((resolve, reject) => {
    task.on('state_changed', snapshot => {
      onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
    }, reject, resolve);
  });

  const document = {
    id: storagePath,
    url: `gs://${firebaseConfig.storageBucket}/${storagePath}`,
    storagePath,
    label,
    fileName,
    mimeType: file.type,
    sizeBytes: file.size,
    uploadedAt: new Date().toISOString()
  };
  try {
    await setDoc(patientRef, {
      medicalProfile: {
        bloodGroup: profile.bloodGroup || '',
        allergies: profile.allergies || [],
        conditions: profile.conditions || [],
        medications: profile.medications || '',
        emergencyContact: profile.emergencyContact || { name: '', phone: '' },
        documents: arrayUnion(document),
        updatedAt: serverTimestamp()
      }
    }, { merge: true });
  } catch (error) {
    await deleteObject(fileRef);
    throw error;
  }
  return { document, medicalProfile: { ...profile, documents: [...documents, document] } };
}

async function deleteDocument(documentId) {
  const user = currentUser();
  const patientRef = doc(firestore, 'patients', user.uid);
  const snapshot = await getDoc(patientRef);
  const profile = snapshot.data()?.medicalProfile || {};
  const document = (profile.documents || []).find(item => item.id === documentId);
  if (!document) throw new Error('Document not found.');
  await deleteObject(ref(storage, document.storagePath));
  const documents = profile.documents.filter(item => item.id !== documentId);
  await setDoc(patientRef, {
    medicalProfile: { ...profile, documents, updatedAt: serverTimestamp() }
  }, { merge: true });
}

async function getDocumentBlob(storagePath) {
  currentUser();
  if (typeof storagePath !== 'string' || !storagePath.startsWith('patients/')) {
    throw new Error('This document link is not valid.');
  }
  return getBlob(ref(storage, storagePath));
}

window.MediQFirebase = {
  auth,
  assertDoctorAccount: withFriendlyErrors(assertDoctorAccount, 'Could not verify doctor access.'),
  browserSessionPersistence,
  createPatientAccount: withFriendlyErrors(createPatientAccount, 'We could not create your account. Please try again.'),
  ensurePatientRecord: withFriendlyErrors(ensurePatientRecord, 'We could not load your patient record.'),
  getDocumentBlob: withFriendlyErrors(getDocumentBlob, 'Could not open this document.'),
  getMyMedicalProfile: withFriendlyErrors(getMyMedicalProfile, 'Could not load your medical profile.'),
  getPatientMedicalProfile: withFriendlyErrors(getPatientMedicalProfile, 'Could not load this patient profile.'),
  getPatientsForDoctor: withFriendlyErrors(getPatientsForDoctor, 'Could not load patient records.'),
  onAuthStateChanged,
  subscribeToMyMedicalProfile,
  saveMedicalProfile: withFriendlyErrors(saveMedicalProfile, 'Could not save your medical profile.'),
  deleteDocument: withFriendlyErrors(deleteDocument, 'Could not delete this document.'),
  sendPasswordResetEmail: withFriendlyErrors(
    email => sendPasswordResetEmail(auth, email),
    'Could not send password reset instructions.'
  ),
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut: () => signOut(auth),
  setPersistence,
  uploadDocument: withFriendlyErrors(uploadDocument, 'Could not upload this document.'),
  GoogleAuthProvider
};

export {
  auth,
  assertDoctorAccount,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  ensurePatientRecord,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  setPersistence,
  updateProfile
};
