const { UserDAO, NotificationDAO } = require("../models");
const { generateToken } = require("../utils/jwt");
const otpStore = new Map();
const OTP_TTL = 10 * 60 * 1000;

exports.sendOtp = async (req, res) => {
  try {
    const { email, name } = req.body;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    otpStore.set(email, {
      code,
      expiresAt: Date.now() + OTP_TTL,
      name: name || "",
    });
    const { sendOtpEmail } = require("../services/mailer");
    let emailSent = false;
    try {
      await sendOtpEmail(email, name, code);
      emailSent = true;
    } catch (err) {
      console.error("SMTP send error:", err.message);
    }
    res.json({ message: "Code OTP " + (emailSent ? "envoyé" : "généré"), emailSent, code });
  } catch (err) {
    console.error("OTP error:", err.message);
    res.json({ message: "Code OTP généré", emailSent: false, code: "" });
  }
};

exports.verifyOtp = async (req, res) => {
  try {
    const { email, code } = req.body;
    const entry = otpStore.get(email);
    if (!entry) return res.status(400).json({ error: "Aucun code envoyé" });
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(email);
      return res.status(400).json({ error: "Code expiré" });
    }
    if (entry.code !== code)
      return res.status(400).json({ error: "Code incorrect" });
    entry.verified = true;
    entry.expiresAt = Date.now() + 60000;

    const user = await UserDAO.findByEmail(email);
    if (user) {
      return res.json({
        message: "Connexion OTP réussie",
        verified: true,
        token: generateToken(user),
        user: UserDAO.formatUser(user),
      });
    }

    res.json({ message: "Code vérifié", verified: true });
  } catch (err) {
    console.error("VERIFY OTP ERROR:", err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.register = async (req, res) => {
  try {
    const { name, email, password, phone, userType, otp_code, languages, tags } = req.body;
    const entry = otpStore.get(email);
    if (!entry) return res.status(400).json({ error: "Aucun code OTP envoyé" });
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(email);
      return res.status(400).json({ error: "Code OTP expiré" });
    }
    if (otp_code && entry.code !== otp_code)
      return res.status(400).json({ error: "Code OTP incorrect" });
    otpStore.delete(email);
    const exists = await UserDAO.emailExists(email);
    if (exists)
      return res
        .status(400)
        .json({ error: "Email déjà utilisé", field: "email" });
    const user = await UserDAO.createUser({
      name,
      email,
      password,
      phone,
      userType,
      languages: languages || [],
      tags: tags || [],
    });
    await NotificationDAO.createForUser(
      user.id,
      "Bienvenue sur MANOA TRANO ! Votre compte a été créé.",
      "success",
    );
    res.status(201).json({
      message: "Compte créé",
      token: generateToken(user),
      user: UserDAO.formatUser(user),
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await UserDAO.findByEmail(email);
    if (!user)
      return res.status(401).json({ error: "Email ou mot de passe incorrect" });
    const valid = await UserDAO.verifyPassword(password, user.password_hash);
    if (!valid)
      return res.status(401).json({ error: "Email ou mot de passe incorrect" });
    res.json({
      message: "Connexion réussie",
      token: generateToken(user),
      user: UserDAO.formatUser(user),
    });
  } catch (err) {
    console.error("LOGIN ERROR:", err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await UserDAO.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });
    res.json({ user: UserDAO.formatUser(user) });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.updateMe = async (req, res) => {
  try {
    const { name, phone, role, languages, tags } = req.body;
    if (!name && phone === undefined && !role && !languages && !tags) {
      return res.status(400).json({ error: "Aucune donnée" });
    }
    const user = await UserDAO.updateProfile(req.user.id, {
      name,
      phone,
      role,
      languages,
      tags,
    });
    res.json({ message: "Profil mis à jour", user: UserDAO.formatUser(user) });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.updateAvatar = async (req, res) => {
  try {
    const { avatar } = req.body;
    if (!avatar) return res.status(400).json({ error: "Aucune image" });
    const { saveBase64Image } = require('../utils/imageStorage');
    const avatarUrl = saveBase64Image(avatar, 'avatar', req);
    if (!avatarUrl) return res.status(400).json({ error: "Format d'image invalide" });
    await UserDAO.updateProfile(req.user.id, { avatar_url: avatarUrl });
    res.json({ message: "Avatar mis à jour", avatar_url: avatarUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};
