const transactions = new Map();

const PROVIDERS = [
  { id: 'mvola',    label: 'MVola',        color: '#00a859',  prefix: ['034', '038'] },
  { id: 'airtel',   label: 'Airtel Money',  color: '#e30613',  prefix: ['032', '033'] },
  { id: 'orange',   label: 'Orange Money',  color: '#ff7900',  prefix: ['032', '033'] },
];

function detectProvider(phone) {
  const clean = phone.replace(/[^0-9]/g, '');
  for (const p of PROVIDERS) {
    if (p.prefix.some(pr => clean.startsWith(pr))) return p.id;
  }
  return 'mvola';
}

function generateRef() {
  return 'MT' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function simulateProcessing(ref) {
  const tx = transactions.get(ref);
  if (!tx) return;

  // Étape 1 : envoi requête API (1-2s)
  setTimeout(() => {
    const t = transactions.get(ref);
    if (!t) return;
    t.step = 'api_sent';
    t.message = 'Requête envoyée à ' + t.provider.toUpperCase();
    t.updatedAt = new Date().toISOString();

    // Étape 2 : confirmation SMS (3-4s)
    setTimeout(() => {
      const t2 = transactions.get(ref);
      if (!t2) return;
      t2.step = 'sms_sent';
      t2.otp = generateOtp();
      t2.message = 'Code de confirmation envoyé au ' + t2.payerPhone;
      t2.updatedAt = new Date().toISOString();

      // Étape 3 : finalisation (5-6s)
      setTimeout(() => {
        const t3 = transactions.get(ref);
        if (!t3) return;
        t3.step = 'completed';
        t3.status = 'success';
        t3.mock = true;
        t3.message = 'Paiement ' + t3.amount.toLocaleString('fr-FR') + ' Ar réussi';
        t3.fees = Math.round(t3.amount * 0.01);
        t3.verifiedAt = new Date().toISOString();
        t3.updatedAt = new Date().toISOString();
      }, 2000);
    }, 2500);
  }, 1500);
}

exports.providers = (req, res) => {
  res.json({ providers: PROVIDERS });
};

exports.initiate = async (req, res) => {
  try {
    const { amount, phone, payerPhone, provider, propertyId, propertyTitle, description } = req.body;

    if (!amount || amount <= 0) return res.status(400).json({ error: 'Montant invalide' });
    if (!phone) return res.status(400).json({ error: 'Numéro du propriétaire requis' });
    if (!payerPhone) return res.status(400).json({ error: 'Votre numéro Mobile Money requis' });

    const cleanPayer = payerPhone.replace(/[^0-9]/g, '');
    const detectedProvider = provider || detectProvider(cleanPayer);
    const ref = generateRef();

    const tx = {
      ref,
      amount: Number(amount),
      phone,
      payerPhone: cleanPayer,
      provider: detectedProvider,
      providerLabel: PROVIDERS.find(p => p.id === detectedProvider)?.label || detectedProvider,
      propertyId: propertyId || null,
      propertyTitle: propertyTitle || '',
      description: description || 'Paiement MANOA TRANO',
      status: 'pending',
      step: 'initiated',
      message: 'Paiement initié',
      fees: 0,
      mock: false,
      otp: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    transactions.set(ref, tx);

    if (process.env.PAYMENT_MODE === 'sandbox' || process.env.NODE_ENV === 'development') {
      simulateProcessing(ref);
      return res.json({
        success: true,
        ref,
        status: 'pending',
        message: 'Paiement en cours de traitement...',
        mock: true,
        provider: detectedProvider,
        amount: Number(amount),
      });
    }

    // Mode réel — intégration PayBriq / Efaina
    res.json({
      success: true,
      ref,
      status: tx.status,
      message: 'Paiement initié',
      provider: detectedProvider,
      amount: Number(amount),
    });
  } catch (err) {
    console.error('PAYMENT ERROR:', err);
    res.status(500).json({ error: 'Erreur lors du paiement' });
  }
};

exports.status = (req, res) => {
  const { ref } = req.body;
  if (!ref) return res.status(400).json({ error: 'Référence requise' });
  const tx = transactions.get(ref);
  if (!tx) return res.status(404).json({ error: 'Transaction introuvable' });
  res.json({
    ref: tx.ref,
    status: tx.status,
    step: tx.step,
    message: tx.message || '',
    amount: tx.amount,
    fees: tx.fees || 0,
    provider: tx.provider,
    providerLabel: tx.providerLabel,
    payerPhone: tx.payerPhone,
    mock: tx.mock || false,
    otp: tx.otp || null,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  });
};

exports.confirm = (req, res) => {
  const { ref, otp } = req.body;
  if (!ref) return res.status(400).json({ error: 'Référence requise' });
  if (!otp) return res.status(400).json({ error: 'Code de confirmation requis' });
  const tx = transactions.get(ref);
  if (!tx) return res.status(404).json({ error: 'Transaction introuvable' });

  if (tx.otp && tx.otp !== otp) {
    return res.status(400).json({ error: 'Code de confirmation incorrect' });
  }

  // Accélérer la finalisation si OTP confirmé
  if (tx.step === 'sms_sent') {
    tx.step = 'completed';
    tx.status = 'success';
    tx.mock = true;
    tx.message = 'Paiement ' + tx.amount.toLocaleString('fr-FR') + ' Ar réussi';
    tx.fees = Math.round(tx.amount * 0.01);
    tx.verifiedAt = new Date().toISOString();
    tx.updatedAt = new Date().toISOString();
  }

  res.json({
    ref: tx.ref,
    status: tx.status,
    step: tx.step,
    message: tx.message,
    amount: tx.amount,
    fees: tx.fees,
    provider: tx.provider,
    providerLabel: tx.providerLabel,
    mock: tx.mock,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  });
};

// Récupérer les transactions d'un téléphone
exports.history = (req, res) => {
  const { phone } = req.query;
  if (!phone) return res.status(400).json({ error: 'Numéro de téléphone requis' });
  const clean = phone.replace(/[^0-9]/g, '');
  const list = [];
  for (const tx of transactions.values()) {
    if (tx.payerPhone === clean || tx.phone === clean) {
      list.push({
        ref: tx.ref,
        amount: tx.amount,
        status: tx.status,
        provider: tx.provider,
        providerLabel: tx.providerLabel,
        propertyTitle: tx.propertyTitle,
        createdAt: tx.createdAt,
      });
    }
  }
  res.json({ transactions: list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) });
};
