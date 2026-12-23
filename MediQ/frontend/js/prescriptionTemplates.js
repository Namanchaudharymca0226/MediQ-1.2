/**
 * Specialty-aware prescription templates keyed by doctor department.
 * Loaded by doctor-dashboard.html (never stored in localStorage).
 */
(function (global) {
  const PRESCRIPTION_TEMPLATES = {
    'General Medicine': {
      diagnosisChips: [
        'Viral Pharyngitis',
        'Hypertension',
        'Gastroenteritis',
        'Type 2 Diabetes',
        'Allergic Rhinitis',
        'Acute Viral Fever',
        'Lumbar Strain',
        'Urinary Tract Infection'
      ],
      quickMedicines: [
        { name: 'Paracetamol', dosage: '650mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
        { name: 'Augmentin', dosage: '625mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
        { name: 'Pan', dosage: '40mg', frequency: '1-0-0', duration: '5 days', instructions: 'Before food' },
        { name: 'Cetirizine', dosage: '10mg', frequency: '0-0-1', duration: '5 days', instructions: 'At bedtime' },
        { name: 'Azithromycin', dosage: '500mg', frequency: '1-0-0', duration: '3 days', instructions: 'After food' },
        { name: 'ORS sachet', dosage: '1 sachet', frequency: 'as needed', duration: '3 days', instructions: 'Dissolve in 1L water' },
        { name: 'Metformin', dosage: '500mg', frequency: '1-0-1', duration: '30 days', instructions: 'With food' },
        { name: 'Amlodipine', dosage: '5mg', frequency: '1-0-0', duration: '30 days', instructions: 'Morning' }
      ],
      investigations: [
        'Complete Blood Count (CBC)',
        'Fasting Blood Sugar',
        'HbA1c',
        'Lipid Panel',
        'Liver Function Test (LFT)',
        'Kidney Function Test (KFT)',
        'Urine Routine',
        'Chest X-Ray PA View'
      ],
      defaultAdvice: 'Hydrate adequately (>2.5L/day), rest for 3 days, avoid oily and spicy food. Return to emergency if breathlessness, high fever above 103°F, or persistent vomiting develops.',
      defaultFollowUp: 'After 5 days',
      extraFields: []
    },

    'Cardiology': {
      diagnosisChips: [
        'Hypertension',
        'Coronary Artery Disease',
        'Atrial Fibrillation',
        'Heart Failure',
        'Dyslipidemia',
        'Chest Pain (Evaluation)',
        'Post-Angioplasty Follow-up',
        'Palpitations'
      ],
      quickMedicines: [
        { name: 'Amlodipine', dosage: '5mg', frequency: '1-0-0', duration: '30 days', instructions: 'Morning' },
        { name: 'Telmisartan', dosage: '40mg', frequency: '1-0-0', duration: '30 days', instructions: 'Morning' },
        { name: 'Atorvastatin', dosage: '20mg', frequency: '0-0-1', duration: '30 days', instructions: 'At bedtime' },
        { name: 'Rosuvastatin', dosage: '10mg', frequency: '0-0-1', duration: '30 days', instructions: 'At bedtime' },
        { name: 'Aspirin', dosage: '75mg', frequency: '0-1-0', duration: '30 days', instructions: 'After food' },
        { name: 'Clopidogrel', dosage: '75mg', frequency: '1-0-0', duration: '30 days', instructions: 'After food' },
        { name: 'Metoprolol', dosage: '25mg', frequency: '1-0-1', duration: '30 days', instructions: 'After food' },
        { name: 'Ecosprin', dosage: '75mg', frequency: '0-1-0', duration: '30 days', instructions: 'After food' }
      ],
      investigations: [
        '12-Lead ECG',
        'Echocardiography (2D Echo)',
        'Lipid Panel',
        'Troponin I',
        'Serum Electrolytes',
        'Kidney Function Test (KFT)',
        'Complete Blood Count (CBC)',
        'Chest X-Ray PA View',
        'Holter Monitoring (24 hr)'
      ],
      defaultAdvice: 'Low salt diet (<5g/day), 30 minutes of brisk walking daily, avoid smoking and alcohol. Monitor BP daily and maintain a log. Seek emergency care immediately for chest pain, breathlessness, or fainting.',
      defaultFollowUp: 'After 15 days',
      extraFields: [
        { key: 'bpReading', label: 'BP Reading (mmHg)', type: 'text' },
        { key: 'pulse', label: 'Pulse (bpm)', type: 'number' }
      ]
    },

    'Orthopaedics': {
      diagnosisChips: [
        'Lumbar Strain',
        'Cervical Spondylosis',
        'Knee Osteoarthritis',
        'Frozen Shoulder',
        'Plantar Fasciitis',
        'Post-Fracture Follow-up',
        'Sciatica',
        'Rotator Cuff Tendinitis'
      ],
      quickMedicines: [
        { name: 'Aceclofenac', dosage: '100mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
        { name: 'Diclofenac + Paracetamol', dosage: '50mg/325mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
        { name: 'Thiocolchicoside', dosage: '4mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
        { name: 'Pantoprazole', dosage: '40mg', frequency: '1-0-0', duration: '5 days', instructions: 'Before food, take with NSAID' },
        { name: 'Chlorzoxazone', dosage: '500mg', frequency: '0-0-1', duration: '5 days', instructions: 'At bedtime' },
        { name: 'Etoricoxib', dosage: '90mg', frequency: '1-0-0', duration: '5 days', instructions: 'After food' },
        { name: 'Calcium + Vitamin D3', dosage: '500mg/250IU', frequency: '0-1-0', duration: '30 days', instructions: 'After food' },
        { name: 'Vitamin D3', dosage: '60000 IU', frequency: 'once a week', duration: '8 weeks', instructions: 'After food' }
      ],
      investigations: [
        'X-Ray Lumbar Spine AP/Lateral',
        'X-Ray Knee AP/Lateral',
        'X-Ray Cervical Spine',
        'Serum Vitamin D (25-OH)',
        'Serum Calcium',
        'Serum Uric Acid',
        'Complete Blood Count (CBC)',
        'ESR / CRP',
        'MRI Spine (if neurological signs)'
      ],
      defaultAdvice: 'Physiotherapy exercises twice daily, hot fomentation for 15 minutes, avoid heavy lifting and prolonged bending or sitting. Use a lumbar or cervical support if advised. Return if there is numbness, weakness, or loss of bladder/bowel control.',
      defaultFollowUp: 'After 7 days',
      extraFields: [
        { key: 'affectedSite', label: 'Affected Site', type: 'text' },
        { key: 'sideOfBody', label: 'Side (Left / Right / Both)', type: 'text' }
      ]
    },

    'Pediatrics': {
      diagnosisChips: [
        'Acute Viral Fever',
        'Upper Respiratory Infection',
        'Acute Gastroenteritis',
        'Otitis Media',
        'Bronchiolitis',
        'Pneumonia',
        'Dengue Screening',
        'Routine Child Checkup'
      ],
      quickMedicines: [
        { name: 'Paracetamol Syrup', dosage: 'weight-based', frequency: '4 times a day if needed', duration: '3 days', instructions: 'After food' },
        { name: 'Ibuprofen Suspension', dosage: 'weight-based', frequency: '3 times a day if needed', duration: '3 days', instructions: 'After food' },
        { name: 'Amoxicillin Syrup', dosage: 'weight-based', frequency: '2 times a day', duration: '5 days', instructions: 'After food' },
        { name: 'Ambroxol Syrup', dosage: 'weight-based', frequency: '2 times a day', duration: '5 days', instructions: 'After food' },
        { name: 'Levocetirizine Syrup', dosage: 'weight-based', frequency: 'once at night', duration: '5 days', instructions: 'At bedtime' },
        { name: 'Zinc', dosage: '20mg', frequency: 'once a day', duration: '14 days', instructions: 'After food' },
        { name: 'ORS sachet', dosage: '1 sachet', frequency: 'as needed', duration: '3 days', instructions: 'Dissolve in water' }
      ],
      investigations: [
        'Complete Blood Count (CBC)',
        'C-Reactive Protein (CRP)',
        'Urine Routine',
        'Stool Routine',
        'Chest X-Ray PA View',
        'NS1 / Dengue Screening',
        'Malaria Antigen',
        'Blood Culture'
      ],
      defaultAdvice: 'Give plenty of fluids and ORS, normal diet as tolerated, adequate rest. Use lukewarm sponging for fever. Return immediately for fast breathing, drowsiness, refusal to feed, or fever lasting more than 3 days.',
      defaultFollowUp: 'After 3 days',
      extraFields: [
        { key: 'weightKg', label: 'Child Weight (kg) - required for dosing', type: 'number', required: true },
        { key: 'age', label: 'Age (years/months)', type: 'text' }
      ]
    },

    'Dermatology': {
      diagnosisChips: [
        'Acne Vulgaris',
        'Atopic Dermatitis',
        'Psoriasis',
        'Fungal Infection (Tinea)',
        'Urticaria',
        'Seborrheic Dermatitis',
        'Vitiligo',
        'Alopecia'
      ],
      quickMedicines: [
        { name: 'Clindamycin 1% Gel', dosage: 'topical', frequency: 'once daily at night', duration: '8 weeks', instructions: 'Apply to affected area' },
        { name: 'Adapalene 0.1% Gel', dosage: 'topical', frequency: 'once daily at night', duration: '8 weeks', instructions: 'Apply thin layer' },
        { name: 'Benzoyl Peroxide 2.5% Gel', dosage: 'topical', frequency: 'once daily in morning', duration: '8 weeks', instructions: 'Apply thin layer' },
        { name: 'Clotrimazole 1% Cream', dosage: 'topical', frequency: 'twice daily', duration: '14 days', instructions: 'Apply to affected area' },
        { name: 'Terbinafine 1% Cream', dosage: 'topical', frequency: 'twice daily', duration: '14 days', instructions: 'Apply to affected area' },
        { name: 'Mometasone 0.1% Cream', dosage: 'topical', frequency: 'once daily', duration: '7 days', instructions: 'Do not use on face beyond 7 days' },
        { name: 'Levocetirizine', dosage: '5mg', frequency: '0-0-1', duration: '10 days', instructions: 'At bedtime' },
        { name: 'Doxycycline', dosage: '100mg', frequency: '1-0-0', duration: '15 days', instructions: 'After food, avoid lying down' }
      ],
      investigations: [
        'KOH Mount / Skin Scraping',
        'Fasting Blood Sugar',
        'Thyroid Profile',
        'Complete Blood Count (CBC)',
        'Serum Vitamin D',
        'Patch Test',
        'Serum IgE'
      ],
      defaultAdvice: 'Use a non-comedogenic moisturizer and sunscreen SPF 30+ daily. Avoid picking or squeezing lesions. Do not stop topical steroids suddenly. Keep affected area clean and dry. Review if no improvement in 4 weeks.',
      defaultFollowUp: 'After 15 days',
      extraFields: [
        { key: 'bodySite', label: 'Body Site', type: 'text' },
        { key: 'severity', label: 'Severity (Mild / Moderate / Severe)', type: 'select', options: ['Mild', 'Moderate', 'Severe'] }
      ]
    },

    'Neurology': {
      diagnosisChips: [
        'Migraine',
        'Tension Headache',
        'Vertigo (BPPV)',
        'Epilepsy (Follow-up)',
        'Peripheral Neuropathy',
        'Sciatica',
        'Insomnia',
        'Transient Ischemic Attack'
      ],
      quickMedicines: [
        { name: 'Sumatriptan', dosage: '50mg', frequency: 'as needed during attack', duration: 'max 2 per week', instructions: 'Before food' },
        { name: 'Domperidone', dosage: '10mg', frequency: '1-0-1', duration: '5 days', instructions: 'Before food' },
        { name: 'Flunarizine', dosage: '5mg', frequency: '0-0-1', duration: '60 days', instructions: 'At bedtime' },
        { name: 'Levetiracetam', dosage: '500mg', frequency: '1-0-1', duration: '30 days', instructions: 'After food, do not stop abruptly' },
        { name: 'Pregabalin', dosage: '75mg', frequency: '0-0-1', duration: '30 days', instructions: 'At bedtime' },
        { name: 'Methylcobalamin', dosage: '1500mcg', frequency: '1-0-0', duration: '60 days', instructions: 'After food' },
        { name: 'Betahistine', dosage: '16mg', frequency: '1-0-1', duration: '30 days', instructions: 'After food' },
        { name: 'Amitriptyline', dosage: '10mg', frequency: '0-0-1', duration: '30 days', instructions: 'At bedtime' }
      ],
      investigations: [
        'MRI Brain',
        'CT Head',
        'EEG',
        'Nerve Conduction Study / EMG',
        'Serum Vitamin B12',
        'Serum Electrolytes',
        'Complete Blood Count (CBC)',
        'Thyroid Profile',
        'Fasting Blood Sugar'
      ],
      defaultAdvice: 'Maintain regular sleep schedule, limit screen time before bed, keep a headache or symptom diary, stay hydrated, and avoid known triggers. If epilepsy is diagnosed, avoid driving until cleared. Seek emergency care for sudden weakness, slurred speech, or a seizure lasting more than 5 minutes.',
      defaultFollowUp: 'After 15 days',
      extraFields: [
        { key: 'symptomDuration', label: 'Symptom Duration', type: 'text' },
        { key: 'gcs', label: 'GCS (if applicable)', type: 'text' }
      ]
    }
  };

  // Generic fallback when a doctor's department has no custom template
  const GENERIC_PRESCRIPTION_TEMPLATE = {
    diagnosisChips: ['Viral Pharyngitis', 'Hypertension', 'Gastroenteritis', 'Acute Viral Fever', 'Routine Follow-up'],
    quickMedicines: [
      { name: 'Paracetamol', dosage: '650mg', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
      { name: 'Pantoprazole', dosage: '40mg', frequency: '1-0-0', duration: '5 days', instructions: 'Before food' },
      { name: 'Cetirizine', dosage: '10mg', frequency: '0-0-1', duration: '5 days', instructions: 'At bedtime' }
    ],
    investigations: ['Complete Blood Count (CBC)', 'Fasting Blood Sugar', 'Lipid Panel', 'Chest X-Ray PA View'],
    defaultAdvice: 'Hydrate adequately, rest well, and follow up if symptoms persist.',
    defaultFollowUp: 'After 5 days',
    extraFields: []
  };

  function getPrescriptionTemplate(department) {
    const dept = String(department || '').trim();
    if (Object.prototype.hasOwnProperty.call(PRESCRIPTION_TEMPLATES, dept)) {
      return PRESCRIPTION_TEMPLATES[dept];
    }
    console.warn(`[MediQ] No prescription template found for department "${dept}". Falling back to generic template.`);
    return GENERIC_PRESCRIPTION_TEMPLATE;
  }

  global.PRESCRIPTION_TEMPLATES = PRESCRIPTION_TEMPLATES;
  global.GENERIC_PRESCRIPTION_TEMPLATE = GENERIC_PRESCRIPTION_TEMPLATE;
  global.mqGetPrescriptionTemplate = getPrescriptionTemplate;
})(window);
