const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES, APPROVAL_STATUSES } = require('../utils/constants');

const SCRYPT_PREFIX = 'scrypt$';
const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function hashWithScrypt(plainPassword) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, SCRYPT_OPTS, (err, derived) => {
      if (err) return reject(err);
      return resolve(`${SCRYPT_PREFIX}${salt}$${derived.toString('hex')}`);
    });
  });
}

function verifyWithScrypt(plainPassword, storedHash) {
  return new Promise((resolve) => {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return resolve(false);
    const [, salt, hexKey] = parts;
    const expected = Buffer.from(hexKey, 'hex');
    crypto.scrypt(plainPassword, salt, expected.length, SCRYPT_OPTS, (err, derived) => {
      if (err) return resolve(false);
      if (derived.length !== expected.length) return resolve(false);
      return resolve(crypto.timingSafeEqual(derived, expected));
    });
  });
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, 'Phone number is too long'],
      default: '',
    },
    address: {
      type: String,
      trim: true,
      maxlength: [250, 'Address cannot exceed 250 characters'],
      default: '',
    },
    city: {
      type: String,
      trim: true,
      maxlength: [60, 'City cannot exceed 60 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    passkeyCredentials: [
      {
        credentialID: { type: String, required: true },
        publicKey: { type: String, required: true },
        counter: { type: Number, default: 0 },
        transports: [{ type: String }],
        deviceName: { type: String, trim: true, maxlength: 80, default: 'Passkey' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    currentChallenge: {
      type: String,
      default: null,
      select: false,
    },
    // Service Provider specific profile fields
    providerProfile: {
      businessName: { type: String, trim: true, maxlength: 100, default: '' },
      specialty: { type: String, trim: true, maxlength: 100, default: '' },
      bio: { type: String, trim: true, maxlength: 1000, default: '' },
      experienceYears: { type: Number, min: 0, max: 60, default: 0 },
      approvalStatus: {
        type: String,
        enum: APPROVAL_STATUSES,
        default: 'approved', // Overridden to 'pending' on public provider registration
        index: true,
      },
      rejectionReason: { type: String, trim: true, maxlength: 300, default: '' },
      ratingAvg: { type: Number, min: 0, max: 5, default: 0 },
      ratingCount: { type: Number, min: 0, default: 0 },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  try {
    // Use memory-hard scrypt (N=16384, r=8, p=1) for all new/updated passwords
    if (!this.password.startsWith(SCRYPT_PREFIX)) {
      this.password = await hashWithScrypt(this.password);
    }
    return next();
  } catch (err) {
    return next(err);
  }
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  if (typeof this.password !== 'string') return false;
  if (this.password.startsWith(SCRYPT_PREFIX)) {
    return verifyWithScrypt(candidate, this.password);
  }
  // Transparent verification for legacy bcrypt hashes (upgraded to scrypt on login)
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.needsPasswordRehash = function needsPasswordRehash() {
  return typeof this.password === 'string' && !this.password.startsWith(SCRYPT_PREFIX);
};

userSchema.methods.toJSON = function sanitize() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
